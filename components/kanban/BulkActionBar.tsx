"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/hooks/i18n/useT";
import { Button } from "@/components/ui/button";
import { PontoDaEtiqueta } from "@/components/tags/PontoDaEtiqueta";
import { CAMPO } from "@/components/tela/Campo";
import { EscolhaNaJanela } from "@/components/tela/EscolhaNaJanela";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DotsThree } from "@/lib/ui/icons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useActiveOrg, useUser } from "@/hooks/auth/AuthProvider";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { apiClient } from "@/lib/api/client";
import { ROLE_RANK } from "@/lib/auth/types";
import { useBulkAction } from "@/hooks/kanban/useBulkAction";
import { filtrarEtiquetas } from "@/lib/kanban/filtrar-etiquetas";
import type { Stage } from "@/lib/kanban/types";
import { LoseLeadDialog } from "./LoseLeadDialog";
import { LevarLoteParaOutroFunilDialog } from "./LevarLoteParaOutroFunilDialog";
import { InscreverEmFollowupEmLote } from "./InscreverEmFollowupEmLote";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

interface BulkActionBarProps {
  selectedIds: string[];
  stages: Stage[];
  pipelineId: string;
  /** A soma do que está marcado, já escrita: "R$ 6.840". */
  total?: string;
  /** Modo de escolher vários ligado: a barra aparece mesmo antes do primeiro cartão. */
  emSelecao?: boolean;
  /**
   * Tags dos leads do quadro — sem isto o menu só oferecia "nova tag" (#852).
   *
   * ⚠️ OBRIGATÓRIA, e sem default. Como opcional com `= []`, apagar a linha que
   * a liga em `app/app/pipelines/[id]/_client.tsx` — o ÚNICO ponto de uso do
   * repo — fazia o recurso inteiro sumir do produto em silêncio: sem erro, sem
   * typecheck vermelho, com a lista simplesmente vazia. O default silencioso é
   * a fiação esquecida que ninguém vê.
   */
  tagsExistentes: string[];
  onClear: () => void;
  /** O título do card — o resultado de "levar para outro funil" nomeia quem ficou. */
  tituloDe?: (leadId: string) => string | undefined;
}

type Janela = "mover" | "responsavel" | "etiqueta" | "retomada" | "outro-funil" | "perdidos" | "excluir";

/**
 * O topo do funil enquanto há cartões marcados: quantos são, quanto somam e o que
 * dá para fazer com todos de uma vez.
 */
export function BulkActionBar({
  selectedIds,
  stages,
  pipelineId,
  total,
  emSelecao = false,
  tagsExistentes,
  onClear,
  tituloDe,
}: BulkActionBarProps) {
  const [janela, setJanela] = useState<Janela | null>(null);
  const fechar = () => setJanela(null);
  const t = useT();
  const user = useUser();
  const activeOrg = useActiveOrg();
  const bulk = useBulkAction(pipelineId);
  const confirmDelete = janela === "excluir";
  const [tagInput, setTagInput] = useState("");
  // D10: só olha propostas quando a confirmação de excluir abre, e no máximo
  // 50 negócios (o mesmo teto que a rota em lote já aplica por chamada) — um
  // aviso agregado, sem citar cada número, porque consultar um a um aqui
  // custaria uma chamada por card selecionado.
  const [algumTemProposta, setAlgumTemProposta] = useState(false);
  useEffect(() => {
    if (!confirmDelete || selectedIds.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAlgumTemProposta(false);
      return;
    }
    let cancelado = false;
    Promise.all(
      selectedIds.slice(0, 50).map((id) =>
        apiClient.get<{ data: Array<{ status: string }> }>(`/api/v1/proposals?lead_id=${id}`),
      ),
    )
      .then((respostas) => {
        if (cancelado) return;
        setAlgumTemProposta(
          respostas.some((r) => r.data.some((p) => p.status !== "rascunho" && p.status !== "cancelada")),
        );
      })
      .catch(() => {
        if (!cancelado) setAlgumTemProposta(false);
      });
    return () => {
      cancelado = true;
    };
  }, [confirmDelete, selectedIds]);

  // Reatribuir dono em lote é ≥manager NA ROTA (spec 04 §6.5). Sem este gate a
  // barra oferecia "Atribuir a…" para um `agent`, que clicava e recebia 403 —
  // controle decorativo, o pior tipo: parece que o sistema falhou, quando ele
  // só nunca teve permissão de mostrar aquilo.
  const podeAtribuir = Boolean(
    user.is_platform_admin || (activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager),
  );
  const { data: members } = useAssignableMembers(podeAtribuir);

  // Todo o RESTO da barra é escrita de `agent`+ — a rota em lote só sobe para
  // `manager` no `assign` (`app/api/v1/leads/bulk/route.ts`,
  // `roleDoLote`); para o `viewer` a escrita é recusada por desenho, ele é
  // read-only. Sem este gate o `viewer` via as etapas do "Mover para…",
  // "Tag…", "Marcar como perdido…" e "Excluir": quatro cliques que morriam em
  // 403, e a barra parecendo quebrada para quem só queria olhar (#5232).
  // Some o controle, como já acontece em funil arquivado — desabilitar com dica
  // ainda prometeria uma ação que o servidor recusa.
  const podeEscreverEmLote = Boolean(
    user.is_platform_admin || (activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent),
  );

  const visivel = selectedIds.length > 0 || emSelecao;
  // Esc sai da seleção. Com uma janela aberta, o Esc é dela: limpar a seleção
  // desmontaria a janela no meio do lote, e quem ficou de fora sumiria sem ser lido.
  useEffect(() => {
    if (!visivel || janela !== null) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onClear();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [visivel, onClear, janela]);

  if (!visivel) return null;

  const n = selectedIds.length;
  const titulo =
    n === 0
      ? t("Vários negócios de uma vez")
      : n === 1
        ? t("1 negócio selecionado")
        : t("{n} negócios selecionados").replace("{n}", String(n));
  const comQuantos = (um: string, varios: string) => (n === 1 ? um : varios.replace("{n}", String(n)));
  const etapaDePerda = stages.find((s) => s.is_lost) ?? null;

  const runMove = (stageId: string) => {
    bulk.mutate(
      {
        action: "move",
        lead_ids: selectedIds,
        // Sem `position_in_stage`: um escalar não posiciona N cards sem
        // empatá-los, e empate quebra o `midpoint()` do arrasto seguinte. Quem
        // dá a posição de cada um é `fn_mover_leads_em_lote` (migration 0209).
        params: { stage_id: stageId },
      },
      { onSuccess: () => onClear() },
    );
  };

  const runAssign = (ownerId: string | null) => {
    bulk.mutate(
      {
        action: "assign",
        lead_ids: selectedIds,
        params: { owner_user_id: ownerId },
      },
      {
        onSuccess: (res) => {
          const n = res.data.updated_count;
          toast.success(
            ownerId === null
              ? `${n} ${t(n > 1 ? "ficaram sem responsável." : "ficou sem responsável.")}`
              : `${n} ${t(n > 1 ? "trocaram de responsável." : "trocou de responsável.")}`,
          );
          onClear();
        },
      },
    );
  };

  const runTagAdd = (escolhida?: string) => {
    const tag = (escolhida ?? tagInput).trim();
    if (!tag) return;
    bulk.mutate(
      { action: "tag", lead_ids: selectedIds, params: { add: [tag] } },
      {
        onSuccess: () => {
          setTagInput("");
          onClear();
        },
      },
    );
  };

  const runDelete = () => {
    bulk.mutate(
      { action: "delete", lead_ids: selectedIds, params: {} },
      {
        onSuccess: () => {
          fechar();
          onClear();
        },
      },
    );
  };

  // "Marcar como perdidos" = mover para a etapa de perda com UM motivo, pela mesma rota
  // do lote. Só existe onde o funil tem essa etapa.
  const runLose = async (motivo: string) => {
    if (!etapaDePerda) return;
    const res = await bulk.mutateAsync({
      action: "move",
      lead_ids: selectedIds,
      params: { stage_id: etapaDePerda.id, lost_reason: motivo },
    });
    const n = res.data.updated_count;
    toast.success(`${n} ${t(n > 1 ? "marcados como perdidos." : "marcado como perdido.")}`);
    onClear();
  };

  return (
    <>
      <div data-lote-selecionados={n}>
        <TopoDaTela
          titulo={titulo}
          frase={
            n === 0
              ? t("Marque os cartões e escolha o que fazer.")
              : total
                ? t("{valor} no total.").replace("{valor}", total)
                : undefined
          }
        >
          <Button variant="outline" onClick={onClear}>
            {n === 0 ? t("Cancelar") : t("Limpar")}
          </Button>
          {podeEscreverEmLote && n > 0 && (
            <>
              <Button onClick={() => setJanela("mover")} disabled={bulk.isPending} data-testid="lote-mover">
                {t("Mover")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    data-so-icone=""
                    data-testid="lote-mais-acoes"
                    aria-label={t("Mais ações dos selecionados")}
                    disabled={bulk.isPending}
                    className={BOTAO_MAIS}
                  >
                    <DotsThree size={22} weight="bold" aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>{t("Selecionados")}</DropdownMenuLabel>
                  {/* Trocar responsável e retomada são de manager para cima na rota. */}
                  {podeAtribuir && (
                    <DropdownMenuItem data-testid="lote-responsavel" onClick={() => setJanela("responsavel")}>
                      {t("Trocar responsável")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem data-testid="lote-etiquetar" onClick={() => setJanela("etiqueta")}>
                    {t("Etiquetar")}
                  </DropdownMenuItem>
                  {podeAtribuir && (
                    <DropdownMenuItem data-testid="lote-inscrever-followup" onClick={() => setJanela("retomada")}>
                      {t("Colocar em uma retomada")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem data-testid="lote-outro-funil" onClick={() => setJanela("outro-funil")}>
                    {t("Levar para outro funil")}
                  </DropdownMenuItem>
                  {etapaDePerda && (
                    <DropdownMenuItem data-testid="lote-perdidos" onClick={() => setJanela("perdidos")}>
                      {t("Marcar como perdidos")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    data-testid="lote-excluir"
                    className="text-error-fg focus:text-error-fg"
                    onClick={() => setJanela("excluir")}
                  >
                    {t("Excluir")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </TopoDaTela>
      </div>

      <EscolhaNaJanela
        testId="lote-mover-janela"
        aberto={janela === "mover"}
        aoFechar={fechar}
        ocupado={bulk.isPending}
        titulo={comQuantos(t("Mover 1 negócio"), t("Mover {n} negócios"))}
        frase={n === 1 ? t("Para qual etapa?") : t("Eles vão para a mesma etapa.")}
        opcoes={stages.map((s) => ({
          id: s.id,
          nome: s.name,
          detalhe: s.is_won ? t("Marca como ganho") : s.is_lost ? t("Pede o motivo da perda") : undefined,
        }))}
        // Perder pede motivo: a etapa de perda abre a janela dele em vez de voltar com recusa.
        aoEscolher={(id) => (id === etapaDePerda?.id ? setJanela("perdidos") : runMove(id))}
      />

      <EscolhaNaJanela
        testId="lote-responsavel-janela"
        aberto={janela === "responsavel"}
        aoFechar={fechar}
        ocupado={bulk.isPending}
        titulo={comQuantos(t("Quem cuida deste negócio?"), t("Quem cuida destes {n} negócios?"))}
        opcoes={[
          { id: user.id, nome: t("Eu") },
          ...(members ?? [])
            .filter((m) => m.user_id !== user.id)
            .map((m) => ({ id: m.user_id, nome: rotuloDoMembro(m, t) })),
          { id: "ninguem", nome: t("Ninguém"), detalhe: t("Fica sem responsável") },
        ]}
        aoEscolher={(id) => runAssign(id === "ninguem" ? null : id)}
      />

      <Dialog open={janela === "etiqueta"} onOpenChange={(v) => !v && fechar()}>
        <DialogContent data-testid="lote-etiqueta-janela">
          <DialogHeader>
            <DialogTitle>{t("Etiquetar")}</DialogTitle>
            <DialogDescription>
              {comQuantos(t("A etiqueta entra em 1 negócio."), t("A etiqueta entra em {n} negócios."))}
            </DialogDescription>
          </DialogHeader>
          <input
            className={CAMPO}
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            aria-label={t("Etiqueta")}
            placeholder={t("Escolha uma ou escreva uma nova")}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runTagAdd();
              }
            }}
          />
          <div className="flex flex-wrap gap-2">
            {filtrarEtiquetas(tagsExistentes, tagInput)
              .slice(0, 10)
              .map((tag) => (
                <button
                  key={tag}
                  type="button"
                  disabled={bulk.isPending}
                  onClick={() => runTagAdd(tag)}
                  className="inline-flex min-h-9 items-center gap-2 rounded-[3px_11px_3px_11px] bg-accent-50 px-3.5 font-semibold hover:bg-cta-leve focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11 dark:bg-accent-soft"
                >
                  <PontoDaEtiqueta tag={tag} />
                  {tag}
                </button>
              ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={fechar}>
              {t("Cancelar")}
            </Button>
            <Button onClick={() => runTagAdd()} disabled={!tagInput.trim() || bulk.isPending}>
              {t("Adicionar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {podeAtribuir && (
        <InscreverEmFollowupEmLote
          selectedIds={selectedIds}
          aberto={janela === "retomada"}
          aoMudarAberto={(v) => setJanela(v ? "retomada" : null)}
          onConcluir={onClear}
          tituloDe={tituloDe}
        />
      )}

      <Dialog open={confirmDelete} onOpenChange={(v) => !v && fechar()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{comQuantos(t("Excluir 1 negócio?"), t("Excluir {n} negócios?"))}</DialogTitle>
            <DialogDescription>
              {comQuantos(
                t("Ele sai do funil, e não dá para desfazer."),
                t("Eles saem do funil, e não dá para desfazer."),
              )}
            </DialogDescription>
          </DialogHeader>
          <p>
            {algumTemProposta
              ? t("Os contatos, as conversas e as propostas enviadas continuam.")
              : t("Os contatos e as conversas continuam.")}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={fechar}>
              {t("Cancelar")}
            </Button>
            <Button variant="destructive" onClick={runDelete} disabled={bulk.isPending}>
              {comQuantos(t("Excluir 1 negócio"), t("Excluir {n} negócios"))}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Só monta aberto: fechado, não há por que consultar os destinos. */}
      {janela === "outro-funil" && (
        <LevarLoteParaOutroFunilDialog
          open
          onOpenChange={(v) => !v && fechar()}
          pipelineId={pipelineId}
          leadIds={selectedIds}
          tituloDe={tituloDe}
          onConcluido={onClear}
        />
      )}

      {/* A mesma janela de motivo do cartão: aqui ela entrega o motivo ao `runLose`. */}
      {etapaDePerda && (
        <LoseLeadDialog
          open={janela === "perdidos"}
          onOpenChange={(v) => !v && fechar()}
          pipelineId={pipelineId}
          onConfirm={runLose}
          submitting={bulk.isPending}
        />
      )}
    </>
  );
}

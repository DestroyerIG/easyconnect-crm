"use client";

import { useEffect, useMemo, useState } from "react";

import { CAMPO, Campo, NOME_DO_CAMPO, Segmento } from "@/components/tela/Campo";
import { Liga } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useAssignableAgents } from "@/hooks/kanban/useAssignableAgents";
import { agentOwnerFilter, marcadoresDoFiltro, type LeadFilters } from "@/lib/kanban/filters";
import { marcadoresDoCard } from "@/lib/kanban/marcadores-do-card";
import { SEM_CATEGORIA, categoriaDoMotivo, categoriasDoFunil } from "@/lib/leads/motivos-de-perda-do-funil";
import { rotuloDoMotivoDePerda } from "@/lib/schemas/leads";
import type { Lead } from "@/lib/types/leads";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";
import { cn } from "@/lib/utils";

/** Quantos filtros estão ligados: o número ao lado de "Filtrar". "Todos" não conta. */
export function contarFiltrosAtivos(filters: LeadFilters): number {
  return [
    !!filters.search?.trim(),
    !!filters.owner && filters.owner !== "any",
    !!filters.status && filters.status !== "all",
    !!filters.overdueOnly,
    !!filters.iaOnly,
    !!filters.lostReason,
    !!filters.lostCategory,
    marcadoresDoFiltro(filters.tag).length > 0,
  ].filter(Boolean).length;
}

/** A janela "Filtrar negócios": vale para o quadro, a lista e o calendário. */
export function FiltrarNegocios({
  aberto,
  aoMudarAberto,
  filtros,
  aoMudar,
  leads,
  settings,
}: {
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  filtros: LeadFilters;
  aoMudar: (filtros: LeadFilters) => void;
  leads: Lead[];
  /** O `settings` do funil: é dele que sai a categoria de cada motivo de perda. */
  settings?: Record<string, unknown>;
}) {
  const t = useT();
  const user = useUser();
  const { data: members } = useAssignableMembers(true);
  const { data: agents } = useAssignableAgents(true);
  const [busca, setBusca] = useState(filtros.search ?? "");
  const [buscaDeFora, setBuscaDeFora] = useState(filtros.search ?? "");
  if ((filtros.search ?? "") !== buscaDeFora) {
    setBuscaDeFora(filtros.search ?? "");
    setBusca(filtros.search ?? "");
  }
  useEffect(() => {
    if (busca === (filtros.search ?? "")) return;
    const id = setTimeout(() => aoMudar({ ...filtros, search: busca || undefined }), 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  // Quem oferece lê a mesma regra de quem filtra (`applyFilters`): as etiquetas do
  // negócio, do contato e da conversa.
  const etiquetas = useMemo(() => {
    const todas = new Set<string>();
    for (const l of leads) for (const tag of marcadoresDoCard(l)) todas.add(tag);
    for (const tag of marcadoresDoFiltro(filtros.tag)) todas.add(tag);
    return [...todas].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [leads, filtros.tag]);
  const escolhidas = marcadoresDoFiltro(filtros.tag);

  // Gente e agentes numa lista só, em ordem de nome.
  const responsaveis = useMemo(
    () =>
      [
        ...(members ?? [])
          .filter((m) => m.user_id !== user.id)
          .map((m) => ({ valor: m.user_id, nome: rotuloDoMembro(m, t) })),
        ...(agents ?? []).map((a) => ({ valor: agentOwnerFilter(a.agent_id), nome: `${a.name} (${t("IA")})` })),
      ].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [members, agents, user.id, t],
  );

  // Os motivos são os que existem no quadro; as categorias, as do funil e as em uso.
  const motivos = useMemo(() => {
    const todos = new Set<string>();
    for (const l of leads) if (l.status === "lost" && l.lost_reason) todos.add(l.lost_reason);
    if (filtros.lostReason) todos.add(filtros.lostReason);
    return [...todos].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [leads, filtros.lostReason]);
  const categorias = useMemo(() => {
    const todas = new Set<string>(categoriasDoFunil(settings));
    for (const motivo of motivos) todas.add(categoriaDoMotivo(motivo, settings) ?? SEM_CATEGORIA);
    if (todas.size === 1 && todas.has(SEM_CATEGORIA)) return [];
    return [...todas].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [motivos, settings]);
  const nomeDoMotivo = (motivo: string) => {
    const rotulo = rotuloDoMotivoDePerda(motivo);
    return rotulo === motivo ? motivo : t(rotulo);
  };

  return (
    <Dialog open={aberto} onOpenChange={aoMudarAberto}>
      <DialogContent data-testid="filtrar-negocios">
        <DialogHeader>
          <DialogTitle>{t("Filtrar negócios")}</DialogTitle>
          <DialogDescription>{t("Vale para o quadro e para a lista.")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Campo nome={t("Buscar")} para="filtro-busca">
            <input
              id="filtro-busca"
              type="search"
              className={CAMPO}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={t("Nome, título ou telefone")}
            />
          </Campo>
          <Campo nome={t("Responsável")} para="filtro-responsavel">
            <select
              id="filtro-responsavel"
              className={CAMPO}
              value={filtros.owner ?? "any"}
              onChange={(e) => aoMudar({ ...filtros, owner: e.target.value === "any" ? undefined : e.target.value })}
            >
              <option value="any">{t("Todos")}</option>
              <option value={user.id}>{t("Eu")}</option>
              {responsaveis.map((r) => (
                <option key={r.valor} value={r.valor}>
                  {r.nome}
                </option>
              ))}
              <option value="unassigned">{t("Sem responsável")}</option>
            </select>
          </Campo>
          {etiquetas.length > 0 && (
            <div role="group" aria-labelledby="filtro-etiquetas-do-funil">
              <span id="filtro-etiquetas-do-funil" className={NOME_DO_CAMPO}>
                {t("Etiquetas")}
              </span>
              <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
                {etiquetas.map((tag) => {
                  const ligada = escolhidas.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={ligada}
                      onClick={() => {
                        const tags = ligada ? escolhidas.filter((x) => x !== tag) : [...escolhidas, tag];
                        aoMudar({
                          ...filtros,
                          tag: tags.length > 0 ? tags : undefined,
                          // "Todas elas" ou "qualquer uma" só faz sentido com duas.
                          tagMode: tags.length > 1 ? filtros.tagMode : undefined,
                        });
                      }}
                      className={cn(
                        "min-h-9 rounded-[3px_11px_3px_11px] px-3.5 font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11",
                        ligada ? "bg-cta text-cta-foreground" : "bg-accent-50 hover:bg-cta-leve dark:bg-accent-soft",
                      )}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {escolhidas.length > 1 && (
            <Segmento
              nome={t("Mostrar quem tem")}
              valor={filtros.tagMode === "ou" ? "ou" : "e"}
              aoMudar={(modo) => aoMudar({ ...filtros, tagMode: modo === "ou" ? "ou" : undefined })}
              opcoes={[
                { valor: "e", nome: t("Todas elas") },
                { valor: "ou", nome: t("Qualquer uma") },
              ]}
            />
          )}
          <Segmento
            nome={t("Situação")}
            testId="filtro-situacao"
            valor={filtros.status ?? "all"}
            aoMudar={(status) =>
              aoMudar({
                ...filtros,
                status: status === "all" ? undefined : status,
                // Motivo só existe em negócio perdido.
                ...(status === "open" || status === "won" ? { lostReason: undefined, lostCategory: undefined } : {}),
              })
            }
            opcoes={[
              { valor: "all", nome: t("Todos") },
              { valor: "open", nome: t("Abertos") },
              { valor: "won", nome: t("Ganhos") },
              { valor: "lost", nome: t("Perdidos") },
            ]}
          />
          {motivos.length > 0 && (
            <Campo nome={t("Motivo da perda")} para="filtro-motivo">
              <select
                id="filtro-motivo"
                className={CAMPO}
                value={filtros.lostReason ?? ""}
                onChange={(e) =>
                  aoMudar(
                    e.target.value
                      ? { ...filtros, status: "lost", lostReason: e.target.value }
                      : { ...filtros, lostReason: undefined },
                  )
                }
              >
                <option value="">{t("Todos")}</option>
                {motivos.map((m) => (
                  <option key={m} value={m}>
                    {nomeDoMotivo(m)}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          {categorias.length > 0 && (
            <Campo nome={t("Tipo de motivo")} para="filtro-categoria">
              <select
                id="filtro-categoria"
                className={CAMPO}
                value={filtros.lostCategory ?? ""}
                onChange={(e) =>
                  aoMudar(
                    e.target.value
                      ? { ...filtros, status: "lost", lostCategory: e.target.value }
                      : { ...filtros, lostCategory: undefined },
                  )
                }
              >
                <option value="">{t("Todos")}</option>
                {categorias.map((c) => (
                  <option key={c} value={c}>
                    {c === SEM_CATEGORIA ? t("Sem tipo") : c}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          <Liga
            id="filtro-atrasados"
            nome={t("Só atrasados")}
            marcado={!!filtros.overdueOnly}
            aoMudar={(v) => aoMudar({ ...filtros, overdueOnly: v || undefined })}
          >
            {t("A data prevista para fechar já passou.")}
          </Liga>
          <Liga
            id="filtro-com-ia"
            nome={t("Só com a IA")}
            marcado={!!filtros.iaOnly}
            aoMudar={(v) => aoMudar({ ...filtros, iaOnly: v || undefined })}
          />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setBusca("");
              aoMudar({});
            }}
          >
            {t("Limpar filtros")}
          </Button>
          <Button onClick={() => aoMudarAberto(false)}>{t("Ver negócios")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

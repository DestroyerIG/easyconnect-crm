"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ClassificarComoNaoVenda } from "./ClassificacaoComercial";
import { EditLeadDialog } from "./EditLeadDialog";
import { EscolherResponsavel } from "./EscolherResponsavel";
import { ExcluirNegocio } from "./ExcluirNegocio";
import { InscreverEmFollowupEmLote } from "./InscreverEmFollowupEmLote";
import { LoseLeadDialog } from "./LoseLeadDialog";
import { MoverDeEtapa } from "./MoverDeEtapa";
import { MoveToOtherPipelineDialog } from "./MoveToOtherPipelineDialog";
import { WinLeadDialog } from "./WinLeadDialog";
import { BOTAO_MAIS } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RegistrarVendaDialog } from "@/components/vendas/RegistrarVendaDialog";
import { usePermission } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useAbrirConversa } from "@/hooks/kanban/useAbrirConversa";
import { useRegraDoMotivoDeGanho } from "@/hooks/kanban/useRegraDoMotivoDeGanho";
import { useWinLead } from "@/hooks/kanban/useUpdateLead";
import { ehDesfecho, type EtapaDaBarra } from "@/lib/kanban/barra-de-etapas";
import { ehNaoComercial } from "@/lib/leads/elegibilidade-comercial";
import { MOEDA_PADRAO } from "@/lib/money";
import type { Lead } from "@/lib/types/leads";
import { DotsThree } from "@/lib/ui/icons";

type Janela =
  | "editar"
  | "responsavel"
  | "etapa"
  | "outro-funil"
  | "retomada"
  | "ganho"
  | "perdido"
  | "venda"
  | "nao-venda"
  | "excluir";

/** Os botões do topo da página do negócio: perder, avançar e, no "…", o resto. */
export function AcoesDoNegocio({
  lead,
  pipelineId,
  etapas,
  aoMudarEtapa,
  aoMudar,
  voltarHref,
  podeEditar,
  podeCriarProposta,
}: {
  lead: Lead;
  pipelineId: string;
  etapas: readonly EtapaDaBarra[];
  aoMudarEtapa: (stageId: string) => void;
  /** Algo gravou por fora do cache de consultas: a página relê o negócio. */
  aoMudar: () => void;
  voltarHref: string;
  /** Falso em funil arquivado e no suporte que só lê. */
  podeEditar: boolean;
  podeCriarProposta: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [janela, setJanela] = useState<Janela | null>(null);
  const [motivoExigido, setMotivoExigido] = useState(false);
  const podeMover = usePermission("pipeline.move_card") && podeEditar;
  const podeVender = usePermission("vendas.registrar") && podeEditar;
  const regraDoGanho = useRegraDoMotivoDeGanho(pipelineId);
  const ganhar = useWinLead(pipelineId, {
    onMotivoFaltando: () => {
      setMotivoExigido(true);
      setJanela("ganho");
    },
  });
  const irParaConversa = (id: string) => router.push(`/app/inbox?id=${id}`);
  const { abrir, abrindo } = useAbrirConversa(irParaConversa);
  const fechar = () => setJanela(null);
  const irPara = (id: string) => router.push(`/app/leads/${id}/pagina`);

  const aberto = (lead.status ?? "open") === "open";
  const emAndamento = etapas.filter((e) => !ehDesfecho(e));
  const onde = emAndamento.findIndex((e) => e.id === lead.stage_id);
  const proxima = onde >= 0 ? emAndamento[onde + 1] : undefined;
  const telefone = lead.contact_phone?.trim() ?? "";
  const temConversa = Boolean(lead.conversa) || telefone !== "";

  function marcarGanho() {
    // A pergunta vem antes da escrita quando o funil tem lista ou exige motivo.
    if (regraDoGanho.pergunta) return setJanela("ganho");
    ganhar.mutate({ leadId: lead.id });
  }
  function abrirConversa() {
    if (lead.conversa) irParaConversa(lead.conversa.id);
    else void abrir(lead.contact_id, telefone);
  }

  const item = "min-h-11";
  return (
    <>
      {aberto && podeMover ? (
        <>
          <Button variant="outline" onClick={() => setJanela("perdido")} data-testid="marcar-perdido">
            {t("Marcar como perdido")}
          </Button>
          {proxima ? (
            <Button onClick={() => aoMudarEtapa(proxima.id)} data-testid="mover-para-a-proxima">
              {t("Mover para {etapa}").replace("{etapa}", () => proxima.name)}
            </Button>
          ) : (
            <Button onClick={marcarGanho} disabled={ganhar.isPending} data-testid="marcar-ganho">
              {t("Marcar como ganho")}
            </Button>
          )}
        </>
      ) : temConversa ? (
        <Button variant={aberto ? "outline" : "primary"} onClick={abrirConversa} disabled={abrindo}>
          {abrindo ? t("Abrindo…") : t("Abrir conversa")}
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-so-icone=""
            data-testid="negocio-mais-acoes"
            aria-label={t("Mais ações do negócio")}
            className={BOTAO_MAIS}
          >
            <DotsThree size={22} weight="bold" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[70dvh] overflow-y-auto">
          {(temConversa || lead.contact_id || podeCriarProposta) && (
            <DropdownMenuLabel>{t("Cliente")}</DropdownMenuLabel>
          )}
          {temConversa && (
            <DropdownMenuItem className={item} disabled={abrindo} onSelect={abrirConversa}>
              {t("Abrir conversa")}
            </DropdownMenuItem>
          )}
          {telefone && (
            <DropdownMenuItem className={item} asChild>
              <a href={`tel:${telefone}`}>{t("Ligar")}</a>
            </DropdownMenuItem>
          )}
          {lead.contact_id && (
            <DropdownMenuItem className={item} asChild>
              <Link href={`/app/agenda?contato=${lead.contact_id}`}>{t("Marcar horário")}</Link>
            </DropdownMenuItem>
          )}
          {podeCriarProposta && (
            <DropdownMenuItem className={item} asChild>
              <Link href={`/app/proposals/novo?lead_id=${lead.id}`}>{t("Nova proposta")}</Link>
            </DropdownMenuItem>
          )}
          {podeEditar && podeMover && (
            <>
              <DropdownMenuLabel>{t("Negócio")}</DropdownMenuLabel>
              <DropdownMenuItem className={item} onSelect={() => setJanela("editar")}>
                {t("Editar")}
              </DropdownMenuItem>
              <DropdownMenuItem className={item} onSelect={() => setJanela("responsavel")} data-testid="trocar-responsavel">
                {t("Trocar responsável")}
              </DropdownMenuItem>
              {aberto && etapas.length > 1 && (
                <DropdownMenuItem className={item} onSelect={() => setJanela("etapa")} data-testid="mover-para-outra-etapa">
                  {t("Mover para outra etapa")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem className={item} onSelect={() => setJanela("outro-funil")}>
                {t("Levar para outro funil")}
              </DropdownMenuItem>
              {aberto && (
                <DropdownMenuItem className={item} onSelect={() => setJanela("retomada")}>
                  {t("Colocar em uma retomada")}
                </DropdownMenuItem>
              )}
            </>
          )}
          {((aberto && podeMover) || podeVender) && <DropdownMenuLabel>{t("Resultado")}</DropdownMenuLabel>}
          {aberto && podeMover && (
            <DropdownMenuItem className={item} disabled={ganhar.isPending} onSelect={marcarGanho}>
              {t("Marcar como ganho")}
            </DropdownMenuItem>
          )}
          {podeVender && (
            <DropdownMenuItem className={item} data-testid="card-registrar-venda" onSelect={() => setJanela("venda")}>
              {t("Registrar venda")}
            </DropdownMenuItem>
          )}
          {aberto && podeMover && !ehNaoComercial(lead) && (
            <DropdownMenuItem className={item} data-testid="nao-e-uma-venda" onSelect={() => setJanela("nao-venda")}>
              {t("Não é uma venda")}
            </DropdownMenuItem>
          )}
          {podeMover && (
            <>
              <DropdownMenuLabel>{t("Cuidado")}</DropdownMenuLabel>
              <DropdownMenuItem className={`${item} text-error-fg`} onSelect={() => setJanela("excluir")}>
                {t("Excluir negócio")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {janela === "editar" && <EditLeadDialog open onOpenChange={fechar} lead={lead} pipelineId={pipelineId} />}
      {janela === "responsavel" && <EscolherResponsavel aberto aoFechar={fechar} lead={lead} pipelineId={pipelineId} />}
      {janela === "etapa" && <MoverDeEtapa aberto aoFechar={fechar} lead={lead} etapas={etapas} aoMover={aoMudarEtapa} />}
      {janela === "outro-funil" && (
        <MoveToOtherPipelineDialog open onOpenChange={fechar} leadId={lead.id} pipelineId={pipelineId} aoCriar={irPara} />
      )}
      {janela === "retomada" && (
        <InscreverEmFollowupEmLote
          selectedIds={[lead.id]}
          aberto
          aoMudarAberto={(v) => !v && fechar()}
          onConcluir={aoMudar}
          tituloDe={() => lead.title}
        />
      )}
      {janela === "perdido" && (
        <LoseLeadDialog open onOpenChange={fechar} leadId={lead.id} leadLabel={lead.title} pipelineId={pipelineId} />
      )}
      {janela === "ganho" && (
        <WinLeadDialog
          open
          onOpenChange={fechar}
          leadId={lead.id}
          pipelineId={pipelineId}
          leadLabel={lead.title}
          motivos={regraDoGanho.motivos}
          exigido={regraDoGanho.exigido || motivoExigido}
        />
      )}
      {janela === "venda" && (
        <RegistrarVendaDialog
          open
          onOpenChange={fechar}
          leadId={lead.id}
          titulo={lead.title}
          moeda={(lead.currency ?? MOEDA_PADRAO).toUpperCase()}
        />
      )}
      {janela === "nao-venda" && <ClassificarComoNaoVenda lead={lead} aoFechar={fechar} aoMudar={aoMudar} />}
      {janela === "excluir" && (
        <ExcluirNegocio
          aberto
          aoFechar={fechar}
          lead={lead}
          pipelineId={pipelineId}
          aoExcluir={() => router.push(voltarHref)}
        />
      )}
    </>
  );
}

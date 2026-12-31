"use client";

import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { diaSemHora } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { formatCents, formatCentsSemCentavos } from "@/lib/money";
import type { ProposalStatus } from "@/lib/propostas/tipos";

export interface MensagemDaProposta {
  status: string | null;
  read_at?: string | null;
}

/** O que a situação precisa saber de uma proposta. */
export interface PropostaComSituacao {
  status: ProposalStatus;
  valid_until?: string | null;
  drafted_by_agent_id?: string | null;
  mensagem?: MensagemDaProposta | null;
}

/** A mensagem que levou a proposta foi lida no WhatsApp: é o que o sistema sabe sobre "abriu". */
export function clienteAbriu(p: Pick<PropostaComSituacao, "mensagem">): boolean {
  return p.mensagem?.status === "read";
}

/** Rascunho escrito pela IA, à espera de alguém da equipe. */
export function aguardaRevisao(p: PropostaComSituacao): boolean {
  return p.status === "rascunho" && Boolean(p.drafted_by_agent_id);
}

/** "214" (a contagem recomeça a cada ano: de outro ano, "214 de 2025"), com a versão a partir da segunda. `null` enquanto a proposta não saiu. */
export function numeroDaProposta(
  p: { numero?: number | null; ano?: number | null; versao?: number },
  t: (texto: string) => string,
): string | null {
  if (p.numero === null || p.numero === undefined) return null;
  const numero =
    p.ano && p.ano !== new Date().getFullYear()
      ? t("{n} de {ano}").replace("{n}", String(p.numero)).replace("{ano}", String(p.ano))
      : String(p.numero);
  return p.versao && p.versao > 1 ? t("{n}, versão {v}").replace("{n}", numero).replace("{v}", String(p.versao)) : numero;
}

/** Sem centavos quando o valor é redondo; com eles quando existem, para nunca arredondar um preço. */
export function dinheiro(cents: number, moeda: string): string {
  return cents % 100 === 0 ? formatCentsSemCentavos(cents, moeda) : formatCents(cents, moeda);
}

/** Dias de calendário entre hoje e `aaaa-mm-dd`. Negativo = já passou. */
export function diasAte(dia: string): number {
  const hoje = new Date();
  const zero = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((diaSemHora(dia).getTime() - zero.getTime()) / 86_400_000);
}

export function useRotuloDaSituacao(): (p: PropostaComSituacao) => { tom: TomDoSelo; nome: string } {
  const t = useT();
  return (p) => {
    if (aguardaRevisao(p)) return { tom: "ia", nome: t("Aguardando revisão") };
    switch (p.status) {
      case "enviada":
        return p.valid_until && diasAte(p.valid_until) === 1
          ? { tom: "espera", nome: t("Vence amanhã") }
          : { tom: "equipe", nome: t("Enviada") };
      case "enviando":
        return { tom: "equipe", nome: t("Enviando") };
      case "aceita":
        return { tom: "ok", nome: t("Aceita") };
      case "recusada":
        return { tom: "espera", nome: t("Recusada") };
      case "vencida":
        return { tom: "espera", nome: t("Vencida") };
      case "cancelada":
        return { tom: "neutro", nome: t("Cancelada") };
      case "substituida":
        return { tom: "neutro", nome: t("Substituída") };
      default:
        return { tom: "neutro", nome: t("Rascunho") };
    }
  };
}

export function SituacaoDaProposta({ proposta }: { proposta: PropostaComSituacao }) {
  const { tom, nome } = useRotuloDaSituacao()(proposta);
  return <Selo tom={tom}>{nome}</Selo>;
}

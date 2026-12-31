"use client";

import { Selo } from "@/components/tela/Selo";
import { useT } from "@/hooks/i18n/useT";

import type { Agendamento } from "./tipos";

/** As cores da fita na agenda: ciano = a IA marcou, coral = falta confirmar, azul = a equipe. */
export type TomDoCompromisso = "ia" | "equipe" | "esperando";

export function tomDoCompromisso(a: Pick<Agendamento, "situacao" | "marcadoPelaIa">): TomDoCompromisso {
  if (a.situacao === "pending") return "esperando";
  return a.marcadoPelaIa ? "ia" : "equipe";
}

export const CORES_DO_TOM: Record<TomDoCompromisso, string> = {
  ia: "bg-[#c9f2ff] text-[#063e60] dark:bg-[#123f66] dark:text-[#b9eeff]",
  equipe: "bg-accent-100 text-accent-900 dark:bg-[#24346f] dark:text-[#d5e0ff]",
  esperando: "bg-[#ffe3dc] text-[#7a1c08] dark:bg-[#5a2430] dark:text-[#ffd0c4]",
};

/** O que está escrito no selo: quem marcou, ou o desfecho quando o horário já passou. */
export function textoDoSelo(a: Agendamento): string {
  if (a.situacao === "pending") return "Sem confirmação";
  if (a.situacao === "completed") return "Veio";
  if (a.situacao === "no_show") return "Não veio";
  if (a.situacao === "cancelled") return "Cancelado";
  return a.marcadoPelaIa ? "Marcado pela IA" : "Confirmado";
}

export function SeloDoCompromisso({ agendamento }: { agendamento: Agendamento }) {
  const t = useT();
  const tom = tomDoCompromisso(agendamento);
  return <Selo tom={tom === "esperando" ? "espera" : tom}>{t(textoDoSelo(agendamento))}</Selo>;
}

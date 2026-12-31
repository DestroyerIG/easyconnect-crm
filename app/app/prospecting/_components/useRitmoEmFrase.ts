"use client";

import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";

import { janelaEmTexto, type Campaign } from "./regras";
import type { Prospeccao } from "./useProspeccao";

/** "11h20", ou "9h" na hora cheia. */
const horaFalada = (d: Date) =>
  d.getMinutes() ? `${d.getHours()}h${String(d.getMinutes()).padStart(2, "0")}` : `${d.getHours()}h`;

/** "Sofia aborda até 10 empresas por dia, seg a sex, 9h às 17h. Próxima mensagem às 11h20." */
export function useRitmoEmFrase(p: Pick<Prospeccao, "agents">) {
  const t = useT();
  const dia = useDataEscrita();
  return (c: Campaign): string => {
    if (!c.config?.agent_id) return "";
    const agente = p.agents.find((a) => a.id === c.config?.agent_id)?.name ?? t("A IA");
    const janela = c.config.janela ? `, ${janelaEmTexto(c.config.janela, t)}` : "";
    const ritmo = `${t("{agente} aborda até {n} empresas por dia")
      .replace("{agente}", () => agente)
      .replace("{n}", () => String(c.config!.daily_limit))}${janela}.`;
    const proxima = new Date(c.next_send_at);
    if (c.status !== "running" || !(proxima.getTime() > Date.now())) return ritmo;
    const quando =
      proxima.toDateString() === new Date().toDateString()
        ? t("Próxima mensagem às {hora}.")
        : t("Próxima mensagem em {dia}, às {hora}.");
    return `${ritmo} ${quando.replace("{dia}", () => dia(proxima)).replace("{hora}", () => horaFalada(proxima))}`;
  };
}

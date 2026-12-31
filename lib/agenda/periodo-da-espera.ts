import type { ScheduleWindow } from "@/lib/schemas/routing";

/** O período que a pessoa quer, do jeito que se fala no balcão. */
export type PeriodoDaEspera = "qualquer" | "manha" | "tarde" | "noite";

const FAIXA: Record<Exclude<PeriodoDaEspera, "qualquer">, { start: string; end: string }> = {
  manha: { start: "00:00", end: "12:00" },
  tarde: { start: "12:00", end: "18:00" },
  noite: { start: "18:00", end: "24:00" },
};

/** As janelas do período, todos os dias. Sem janela nenhuma vale qualquer hora. */
export function janelasDoPeriodo(periodo: PeriodoDaEspera): ScheduleWindow[] {
  if (periodo === "qualquer") return [];
  return [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, ...FAIXA[periodo] }));
}

/** O caminho de volta. `null` = janelas sob medida, que não são um período inteiro. */
export function periodoDasJanelas(janelas: readonly ScheduleWindow[]): PeriodoDaEspera | null {
  if (janelas.length === 0) return "qualquer";
  const chave = (js: readonly ScheduleWindow[]) => js.map((j) => `${j.dow} ${j.start} ${j.end}`).sort().join("|");
  const achado = (["manha", "tarde", "noite"] as const).find((p) => chave(janelasDoPeriodo(p)) === chave(janelas));
  return achado ?? null;
}

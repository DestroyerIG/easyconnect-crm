import { describe, expect, it } from "vitest";

import { cabeNaJanela, janelasDaEsperaSchema } from "./lista-de-espera";
import { janelasDoPeriodo, periodoDasJanelas } from "./periodo-da-espera";

describe("período da lista de espera", () => {
  it("todo período passa pela régua de escrita e volta com o mesmo nome", () => {
    for (const p of ["qualquer", "manha", "tarde", "noite"] as const) {
      const janelas = janelasDoPeriodo(p);
      expect(janelasDaEsperaSchema.safeParse(janelas).success, p).toBe(true);
      expect(periodoDasJanelas(janelas)).toBe(p);
    }
  });

  it("quem pediu de manhã cabe às 9h e não às 14h", () => {
    const fuso = "America/Sao_Paulo";
    const manha = janelasDoPeriodo("manha");
    expect(cabeNaJanela(manha, new Date("2026-12-29T12:00:00Z"), 60, fuso)).toBe(true);
    expect(cabeNaJanela(manha, new Date("2026-12-29T17:00:00Z"), 60, fuso)).toBe(false);
  });

  it("janela sob medida não vira período", () => {
    expect(periodoDasJanelas([{ dow: 6, start: "09:00", end: "12:00" }])).toBeNull();
  });
});

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Fita, TOM_DA_FITA } from "@/components/marca/Fita";
import { derivarMarca, razaoDeContraste } from "@/lib/branding/contraste";
import { REGUA_DO_PRODUTO } from "@/lib/branding/regua-do-produto";
import { rampaDeSemente } from "@/lib/branding/rampa";

afterEach(cleanup);

/** Cores de empresa difíceis: claras demais, escuras demais e o azul do produto. */
const SEMENTES = ["#f5c518", "#0f172a", "#dc2626", "#22c55e", "#7c3aed", "#14b8a6", "#0b34e0"];

describe("a fita", () => {
  it("desenha um pedaço por situação, na proporção pedida, e descreve o conjunto", () => {
    render(
      <Fita
        descricao="IA 2, equipe 1"
        pedacos={[
          { cor: "ia", peso: 2, texto: "IA 2" },
          { cor: "vazio", peso: 0 },
          { cor: "equipe", peso: 1 },
        ]}
      />,
    );
    const pedacos = Array.from(screen.getByRole("img", { name: "IA 2, equipe 1" }).children) as HTMLElement[];
    expect(pedacos.map((p) => [p.dataset.cor, p.style.flexGrow])).toEqual([
      ["ia", "2"],
      ["equipe", "1"],
    ]);
  });

  it("o texto escuro da equipe sobre o azul lê bem com qualquer cor de empresa", () => {
    expect(TOM_DA_FITA.equipe).toContain("text-[#0a1648]");
    for (const semente of SEMENTES) {
      const rampa = rampaDeSemente(semente);
      for (const grau of [2, 3]) {
        expect(razaoDeContraste("#0a1648", rampa[grau]!), `${semente} ${grau}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("a barra do topo e a tela Hoje aguentam texto branco com qualquer cor de empresa", () => {
    for (const semente of SEMENTES) {
      const rampa = rampaDeSemente(semente);
      // accent-800, 900 e 950: o fundo do menu e do cabeçalho do celular.
      for (const grau of [8, 9, 10]) {
        expect(razaoDeContraste("#ffffff", rampa[grau]!), `${semente} ${grau}`).toBeGreaterThanOrEqual(4.5);
      }
      // O ponto mais claro da faixa da tela Hoje: `accent` no claro (no escuro é o 800, acima).
      const { accent } = derivarMarca(semente, REGUA_DO_PRODUTO).claro;
      expect(razaoDeContraste("#ffffff", accent), `${semente} accent`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

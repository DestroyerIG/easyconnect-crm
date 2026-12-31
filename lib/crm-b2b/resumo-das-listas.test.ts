import { describe, expect, it } from "vitest";

import { contatosPorEmpresa, papelNaCompra, situacaoDaEmpresa } from "@/lib/crm-b2b/resumo-das-listas";

describe("papel na compra", () => {
  it("quem decide vence o papel antigo, e ninguém informado não vira 'só usa'", () => {
    expect(papelNaCompra({ is_decision_maker: true, buying_role: "influencia" })).toBe("decide");
    expect(papelNaCompra({ is_decision_maker: false, buying_role: "influencia" })).toBe("influencia");
    expect(papelNaCompra({ is_decision_maker: false, buying_role: "usa" })).toBe("usa");
    expect(papelNaCompra({ is_decision_maker: false, buying_role: null })).toBeNull();
  });
});

describe("situação da empresa", () => {
  it("quem já comprou é cliente mesmo com negócio aberto; a IA só conta com negócio aberto", () => {
    expect(situacaoDaEmpresa({ ganhou: true, aberto: true, comIa: true })).toBe("cliente");
    expect(situacaoDaEmpresa({ ganhou: false, aberto: true, comIa: true })).toBe("ia");
    expect(situacaoDaEmpresa({ ganhou: false, aberto: true, comIa: false })).toBe("negociando");
    expect(situacaoDaEmpresa({ ganhou: false, aberto: false, comIa: true })).toBe("sem_negocio");
  });
});

describe("contatos de cada empresa", () => {
  it("junta o ligado direto e o de quem trabalha nela, sem repetir nem vazar para outra", () => {
    const mapa = contatosPorEmpresa(
      ["e1", "e2"],
      [
        { company_id: "e1", person_id: "p1" },
        { company_id: "e2", person_id: "p2" },
      ],
      [
        { id: "c1", company_id: "e1", person_id: "p1" },
        { id: "c2", company_id: null, person_id: "p2" },
        { id: "c3", company_id: "e9", person_id: null },
      ],
    );
    expect([...mapa.get("e1")!]).toEqual(["c1"]);
    expect([...mapa.get("e2")!]).toEqual(["c2"]);
    expect(mapa.has("e9")).toBe(false);
  });
});

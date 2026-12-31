import { describe, expect, it } from "vitest";

import { montarFita } from "./fita-do-dia";

const inicio = "2026-12-29T03:00:00.000Z";
const fim = "2026-12-30T03:00:00.000Z";
const hora = (h: number, via = "ai") => ({
  sent_at: new Date(Date.parse(inicio) + h * 3_600_000 + 60_000).toISOString(),
  sent_via: via,
});

describe("montarFita", () => {
  const fita = montarFita({
    inicio,
    fim,
    agora: new Date(Date.parse(inicio) + 12 * 3_600_000),
    respostas: [hora(1), hora(2), hora(9, "crm"), hora(9, "user"), hora(9), hora(10, "system")],
    esperas: [hora(11).sent_at, "2026-12-20T10:00:00.000Z"],
  });

  it("dá a hora a quem mais respondeu, junta horas iguais e fecha as horas do dia", () => {
    expect(fita.pedacos).toEqual([
      { quem: "parado", horas: 1, quantidade: 0 },
      { quem: "ia", horas: 2, quantidade: 2 },
      { quem: "parado", horas: 6, quantidade: 0 },
      { quem: "equipe", horas: 1, quantidade: 2 },
      { quem: "parado", horas: 1, quantidade: 0 },
      { quem: "esperando", horas: 1, quantidade: 1 },
      { quem: "parado", horas: 1, quantidade: 0 },
      { quem: "a_seguir", horas: 11, quantidade: 0 },
    ]);
    expect(fita.pedacos.reduce((s, p) => s + p.horas, 0)).toBe(24);
  });

  it("conta as respostas de cada lado e ignora mensagem do sistema", () => {
    expect([fita.respostasDaIa, fita.respostasDaEquipe]).toEqual([3, 2]);
    expect(fita.agora).toBe(0.5);
  });

  it("dia de 23 horas tem 23 horas", () => {
    const curto = montarFita({
      inicio,
      fim: "2026-12-30T02:00:00.000Z",
      agora: new Date(inicio),
      respostas: [],
      esperas: [],
    });
    expect(curto.horas).toBe(23);
  });
});

import { describe, expect, it } from "vitest";

import { fitaDaRelacao, resumirCompras, type ConversaDaRelacao } from "@/lib/contacts/relacao-do-contato";

const compra = (dia: string | null, value_cents: number | null = 10_000, currency: string | null = "BRL") => ({
  value_cents,
  currency,
  closed_at: dia && `${dia}T12:00:00.000Z`,
});

describe("resumirCompras", () => {
  it("soma por moeda, sem misturar, e acha a última pela data", () => {
    const r = resumirCompras([compra("2026-03-01", 300), compra("2026-01-01", 200, "USD"), compra("2026-02-01", 100)]);
    expect(r.quantidade).toBe(3);
    expect(r.totais).toEqual([{ cents: 400, currency: "BRL" }, { cents: 200, currency: "USD" }]);
    expect(r.ultima).toEqual({ quando: "2026-03-01T12:00:00.000Z", cents: 300, currency: "BRL" });
  });

  it("de quanto em quanto tempo volta: só com três dias de compra", () => {
    expect(resumirCompras([compra("2026-01-01"), compra("2026-01-31")]).intervalo_dias).toBeNull();
    // Duas compras no mesmo dia são uma visita só.
    expect(resumirCompras([compra("2026-01-01"), compra("2026-01-01"), compra("2026-01-31")]).intervalo_dias).toBeNull();
    expect(resumirCompras([compra("2026-01-01"), compra("2026-01-31"), compra("2026-03-02")]).intervalo_dias).toBe(30);
  });

  it("compra sem data conta no total e não vira a última", () => {
    const r = resumirCompras([compra(null)]);
    expect(r).toMatchObject({ quantidade: 1, ultima: null, intervalo_dias: null });
  });

  it("sem compra não há total", () => {
    expect(resumirCompras([])).toEqual({ quantidade: 0, totais: [], ultima: null, intervalo_dias: null });
  });
});

describe("fitaDaRelacao", () => {
  const conversa = (extra: Partial<ConversaDaRelacao>): ConversaDaRelacao =>
    ({
      status: "open",
      assigned_at: null,
      awaiting_since: null,
      last_inbound_at: null,
      last_handoff_at: null,
      service_started_at: null,
      service_closed_at: null,
      created_at: "2026-01-01T10:00:00.000Z",
      comando_da_conversa: "automatico",
      ...extra,
    }) as ConversaDaRelacao;
  const agora = new Date("2026-03-01T10:00:00.000Z");

  it("junta as conversas da mais antiga para a mais nova", () => {
    const fita = fitaDaRelacao(
      [
        conversa({ created_at: "2026-02-01T10:00:00.000Z", assigned_at: "2026-02-01T10:00:00.000Z", comando_da_conversa: "humano" }),
        conversa({}),
      ],
      agora,
    );
    expect(fita[0]?.quem).toBe("ia");
    expect(fita.at(-1)?.quem).toBe("equipe");
  });

  it("conversa sem situação conhecida não inventa pedaço", () => {
    expect(fitaDaRelacao([conversa({ comando_da_conversa: null })], agora)).toEqual([]);
  });
});

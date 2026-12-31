import { describe, expect, it } from "vitest";

import { rotuloDaOrigem } from "@/lib/contacts/rotulo-da-origem";
import { quemCuidou, situacaoDoContato } from "@/lib/contacts/situacao-do-contato";
import { somarCompras } from "@/lib/contacts/resumo-da-lista";
import type { Contact } from "@/lib/types/contacts";

const t = (s: string) => s;
type Atendimento = NonNullable<NonNullable<Contact["resumo"]>["atendimento"]>;
const contato = (extra: Partial<Contact>, atendimento: Partial<Atendimento> | null = null, compras: { cents: number; currency: string }[] = []) =>
  ({
    is_anonymized: false,
    is_blocked: false,
    is_personal: false,
    first_service_at: null,
    resumo: {
      atendimento: atendimento && { quem: "automatico", encerrada: false, user_id: null, nome: null, fita: [], ...atendimento },
      compras,
    },
    ...extra,
  }) as unknown as Contact;
const situacao = (c: Contact, clientePelaAgenda = false) =>
  situacaoDoContato(c, { eu: "u-1", clientePelaAgenda, t }).texto;

describe("situacaoDoContato: a mais urgente vence", () => {
  it("bloqueio e apagamento vêm antes de qualquer conversa", () => {
    expect(situacao(contato({ is_blocked: true }, { quem: "aguardando" }))).toBe("Bloqueado");
    expect(situacao(contato({ is_anonymized: true, is_blocked: true }))).toBe("Dados apagados");
  });

  it("diz com quem está a conversa", () => {
    expect(situacao(contato({}, { quem: "aguardando" }))).toBe("Espera você");
    expect(situacao(contato({}, { quem: "automatico" }))).toBe("Com a IA");
    expect(situacao(contato({}, { quem: "humano", user_id: "u-1", nome: "Eu" }))).toBe("Com você");
    expect(situacao(contato({}, { quem: "humano", user_id: "u-2", nome: "Helena Duarte" }))).toBe("Com Helena");
  });

  it("conversa encerrada: cliente se já comprou, ou pela agenda quando a regra está ligada", () => {
    const encerrada = { encerrada: true };
    expect(situacao(contato({}, encerrada, [{ cents: 1, currency: "BRL" }]))).toBe("Cliente");
    const atendido = contato({ first_service_at: "2026-01-01" }, encerrada);
    expect(situacao(atendido)).toBe("Conversa encerrada");
    expect(situacao(atendido, true)).toBe("Cliente");
    expect(situacao(contato({}))).toBe("Sem conversa");
  });

  it("a fita tem versão em palavras", () => {
    const c = contato({}, { fita: [{ cor: "equipe", peso: 1 }, { cor: "ia", peso: 1 }] });
    expect(quemCuidou(c, t)).toBe("IA, Equipe");
  });
});

it("somarCompras separa por contato e por moeda", () => {
  const somas = somarCompras([
    { contact_id: "a", value_cents: 100, currency: "BRL" },
    { contact_id: "a", value_cents: null, currency: null },
    { contact_id: "a", value_cents: 5, currency: "USD" },
    { contact_id: "b", value_cents: 7, currency: "BRL" },
  ]);
  expect(somas.get("a")).toEqual([{ cents: 100, currency: "BRL" }, { cents: 5, currency: "USD" }]);
  expect(somas.get("b")).toEqual([{ cents: 7, currency: "BRL" }]);
});

it("rotuloDaOrigem fala a língua da tela, e origem desconhecida aparece como veio", () => {
  expect(rotuloDaOrigem("manual", t)).toBe("Cadastro manual");
  expect(rotuloDaOrigem("google_ads", t)).toBe("Anúncio do Google");
  expect(rotuloDaOrigem("parceiro-x", t)).toBe("parceiro-x");
});

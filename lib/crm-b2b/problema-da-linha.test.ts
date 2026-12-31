import { describe, expect, it } from "vitest";

import { classificarLinhas } from "@/lib/crm-b2b/import-previa";
import { problemaDaLinha } from "@/lib/crm-b2b/problema-da-linha";
import type { MappingField } from "@/lib/crm-b2b/spreadsheet";

const t = (s: string) => s;
const VAZIA: Record<MappingField, string> = {
  company_name: "", legal_name: "", trade_name: "", cnpj: "", person_name: "", job_title: "", phone: "", email: "",
};
const NADA = { contatosPorCelular: new Map(), contatosPorEmail: new Map(), empresasPorCnpj: new Map() };

/** A frase vem do classificador de verdade: mudar o texto lá sem mudar aqui reprova. */
function problemas(linhas: Partial<Record<MappingField, string>>[], existentes = NADA) {
  const mapeadas = linhas.map((l, i) => ({ rowNumber: i + 2, mapped: { ...VAZIA, ...l } }));
  return classificarLinhas(mapeadas, existentes).map((c, i) =>
    problemaDaLinha(
      {
        id: String(i),
        row_number: c.rowNumber,
        status: c.motivo ? "failed" : "success",
        error: c.motivo,
        normalized_data: mapeadas[i]!.mapped,
      },
      t,
    ),
  );
}

describe("problema da linha", () => {
  it("cada recusa do classificador vira um problema com nome próprio, nunca o genérico", () => {
    const p = problemas([
      { person_name: "Ana", phone: "(83) 90000-0301", email: "ana@x.com" },
      { person_name: "Ana", phone: "(83) 90000-0301", email: "ana@x.com" },
      { person_name: "Bia", phone: "(83) 90000-0301" },
      { person_name: "Caio", phone: "123" },
      { person_name: "Davi" },
      { person_name: "Eva", phone: "(83) 90000-0305", cnpj: "11" },
      {},
      { person_name: "Gil", phone: "(83) 90000-0307", email: "gil@x.com" },
      { person_name: "Misto", phone: "(83) 90000-0301", email: "gil@x.com" },
    ]);
    expect(p.map((x) => x.nome)).toEqual([
      "Entrou",
      "Linha repetida",
      "Mesmo contato da linha 2",
      "Telefone inválido",
      "Sem telefone",
      "CNPJ inválido",
      "Linha em branco",
      "Entrou",
      "Mistura duas pessoas",
    ]);
    expect(p[3]).toMatchObject({ tom: "espera", valor: "123", comoResolver: "Confira o DDD e o número" });
    expect(p[8]!.comoResolver).toBe("Compare com as linhas 2 e 9");
  });

  it("quem já existe não pede nada, e diz quem cuida", () => {
    const linha = { id: "1", row_number: 2, status: "conflict", error: "Já existe um contato com este celular ou e-mail.", normalized_data: { person_name: "Hugo" } };
    expect(problemaDaLinha(linha, t)).toEqual({ nome: "Já existe", tom: "neutro", valor: "Hugo", comoResolver: "Nada a fazer" });
    expect(problemaDaLinha({ ...linha, dono_nome: "Lia" }, t).comoResolver).toBe("Nada a fazer. Quem cuida é Lia.");
  });

  it("falha técnica não vaza para a tela", () => {
    expect(problemaDaLinha({ id: "1", row_number: 2, status: "failed", error: "duplicate key value", normalized_data: {} }, t).nome).toBe("Não consegui gravar");
  });
});

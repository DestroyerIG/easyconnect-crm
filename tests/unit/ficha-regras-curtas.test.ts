import { describe, expect, it } from "vitest";

import { abaDaFicha } from "@/app/app/contacts/[id]/abas";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import { queryDaExportacao } from "@/lib/contacts/exportar";
import { autorizouOfertasEm } from "@/lib/lgpd/autorizacao-de-ofertas";
import { formatSomaDeNegocios } from "@/lib/money";

const semEspacoDuro = (s: string) => s.replace(/\u00a0/g, " ");

describe("regras curtas de Contatos", () => {
  it("a aba vem do endereço, e valor estranho abre o Resumo", () => {
    expect(abaDaFicha("negocios")).toBe("negocios");
    expect(abaDaFicha("xyz")).toBe("resumo");
    expect(abaDaFicha(["dados"])).toBe("resumo");
  });

  it("telefone brasileiro sai com DDD entre parênteses; o de fora fica como é", () => {
    expect(telefoneCurto("+5541998124471")).toBe("(41) 99812-4471");
    expect(telefoneCurto("+351912345678")).toContain("351");
  });

  it("a autorização só vale sem recusa e com data legível", () => {
    expect(autorizouOfertasEm({ marketing: { granted: true, granted_at: "2026-02-01T00:00:00Z" } })).toBe("2026-02-01T00:00:00Z");
    expect(autorizouOfertasEm({ marketing: { granted_at: "2026-02-01T00:00:00Z", declined_at: "2026-03-01T00:00:00Z" } })).toBeNull();
    expect(autorizouOfertasEm({ marketing: { granted_at: "ontem" } })).toBeNull();
    expect(autorizouOfertasEm(null)).toBeNull();
  });

  it("a soma dos negócios fica separada e só mostra centavos quando existem", () => {
    expect(semEspacoDuro(formatSomaDeNegocios([{ cents: 3_148_000, currency: "BRL" }]))).toBe("R$ 31.480");
    expect(semEspacoDuro(formatSomaDeNegocios([{ cents: 100, currency: "BRL" }, { cents: 20_050, currency: "BRL" }]))).toBe("R$ 1 + R$ 200,50");
  });

  it("exportar leva os filtros prontos da lista", () => {
    const q = new URLSearchParams(queryDaExportacao("csv", { clientes: true, bloqueados: true, criado_desde: "2026-12-01", sem_atividade_desde: "2026-10-01" }));
    expect(Object.fromEntries(q)).toMatchObject({ clientes: "true", blocked: "yes", criado_desde: "2026-12-01", sem_atividade_desde: "2026-10-01" });
  });
});

/**
 * PESSOAS: OS CABEÇALHOS DA LISTA SEGUEM O IDIOMA (#4991).
 *
 * Um cabeçalho já esteve escrito direto no JSX, fora do `t()`. O caso monta a tela
 * em espanhol e em português e confere a coluna pelo papel. A lista vem com uma
 * pessoa: vazia, a tela mostra o estado vazio do protótipo no lugar da tabela
 * (fidelidade 22/12/2026), e o que se mede é só o cabeçalho.
 */
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u-1", is_platform_admin: false }, activeOrg: { id: "o-1", role: "agent" } }),
}));

import { PeopleListClient } from "@/app/app/people/_client";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";

function noIdioma(locale: "pt-BR" | "es") {
  return render(createElement(IdiomaProvider, { locale, children: <PeopleListClient /> }));
}

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({
      data: [{ id: "p-1", full_name: "Celina Rangel", email: null, updated_at: "2026-12-20T12:00:00Z" }],
    }) })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Pessoas › cabeçalho das colunas", () => {
  it("em espanhol, a coluna aparece como Teléfonos", async () => {
    noIdioma("es");
    expect(await screen.findByRole("columnheader", { name: "Teléfonos" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Telefones" })).toBeNull();
  });

  it("em português, a coluna continua Telefones", async () => {
    noIdioma("pt-BR");
    expect(await screen.findByRole("columnheader", { name: "Telefones" })).toBeInTheDocument();
  });
});

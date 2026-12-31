import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CompaniesListClient } from "./_client";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u-1", is_platform_admin: false }, activeOrg: { id: "o-1", role: "agent" } }),
}));

afterEach(() => vi.unstubAllGlobals());

describe("lista de empresas", () => {
  it("navega e ordena na API com o total completo", async () => {
    const fetcher = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input), "http://localhost");
      const page = Number(url.searchParams.get("page"));
      return {
        ok: true,
        json: async () => ({
          data: [
            {
              id: String(page),
              trade_name: `Empresa ${page}`,
              legal_name: `Empresa ${page}`,
              updated_at: "2026-12-08T00:00:00Z",
              enrichment_status: "ok",
            },
          ],
          meta: { total: 25 },
        }),
      };
    });
    vi.stubGlobal("fetch", fetcher);
    const user = userEvent.setup();
    render(<CompaniesListClient />);
    expect(await screen.findByRole("link", { name: "Empresa 1" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Próxima página" }));
    expect(await screen.findByRole("link", { name: "Empresa 2" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ordenar" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Razão social, de A a Z" }));
    expect(await screen.findByRole("link", { name: "Empresa 1" })).toBeInTheDocument();
    expect(fetcher).toHaveBeenLastCalledWith(expect.stringContaining("order_by=legal_name"));
  });

  it("o filtro vai para a API e volta para a primeira página", async () => {
    const fetcher = vi.fn(async (_url: string) => ({
      ok: true,
      json: async () => ({
        data: [
          {
            id: "1",
            trade_name: "Escola Girassol",
            enrichment_status: "completed",
            resumo: { situacao: "cliente", decide: ["Marcos", "Ana"], em_aberto: [{ cents: 320000, currency: "BRL" }] },
          },
        ],
        meta: { total: 25 },
      }),
    }));
    vi.stubGlobal("fetch", fetcher);
    const user = userEvent.setup();
    render(<CompaniesListClient />);
    await user.click(await screen.findByRole("button", { name: "Próxima página" }));
    await user.click(screen.getByRole("button", { name: "Clientes" }));
    await waitFor(() => expect(fetcher.mock.lastCall![0]).toContain("situacao=clientes"));
    expect(fetcher.mock.lastCall![0]).toContain("page=1");
    const linha = (await screen.findByRole("link", { name: "Escola Girassol" })).closest("tr")!;
    expect(linha).toHaveTextContent("Marcos e mais 1");
    expect(linha).toHaveTextContent("R$ 3.200");
  });
});

/**
 * O TOPO DO CELULAR (EasyConnect): marca, assistente e sino; embaixo, as telas da
 * área. O título fica na própria tela. Organização, conta, idioma, tema e a busca
 * geral moram em "Mais". O jsdom não faz layout: aqui se prova a REGRA.
 */
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/auth/AuthProvider", () => ({
  useUser: () => ({
    organizations: [
      { organization_id: "a", organization_name: "Studio Mariana Castro" },
      { organization_id: "b", organization_name: "Outra" },
    ],
    is_platform_admin: false,
    support: null,
    full_name: "Mariana Castro",
    email: "mariana@exemplo.com",
    avatar_url: null,
  }),
  useActiveOrg: () => ({ orgId: "a", name: "Studio Mariana Castro" }),
  useAuth: () => ({ signOut: vi.fn() }),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
// EasyConnect: com o jsdom 31.3 o `matchMedia` responde pela largura (1024px é tela
// larga). Estes casos medem o desenho do celular, como no jsdom anterior.
vi.mock("@/lib/ui/tela-larga", async (original) => ({
  ...(await original<object>()),
  useTelaLarga: () => false,
}));
vi.mock("./OrganizationTransitionProvider", () => ({
  useOrganizationTransition: () => ({ begin: vi.fn(), cancel: vi.fn() }),
}));
vi.mock("@/app/actions/shell/setActiveOrg", () => ({ setActiveOrg: vi.fn() }));
const rota = vi.hoisted(() => ({ caminho: "/app/contacts" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => rota.caminho }));
vi.mock("./useAreasDoMenu", () => ({
  useAreasDoMenu: () => {
    const ajustes = rota.caminho.startsWith("/app/settings");
    const vendas = {
      id: "vendas",
      label: "Vendas",
      href: "/app/kanban",
      items: [
        { href: "/app/kanban", label: "Funis", icone: "funil" },
        { href: "/app/contacts", label: "Contatos", icone: "users" },
      ],
    };
    const area = ajustes
      ? { id: "ajustes", label: "Ajustes", href: "/app/settings", items: [{ href: "/app/settings", label: "Geral", icone: "gear" }] }
      : rota.caminho === "/app/mais"
        ? null
        : vendas;
    return { pathname: rota.caminho, grupos: [], areas: [vendas], area, aqui: { area: area?.id ?? null, href: rota.caminho } };
  },
}));
vi.mock("./MarcaDoTopo", () => ({ MarcaDoTopo: () => <span>marca</span> }));
vi.mock("@/hooks/navigation/prefetchPorIntencao", () => ({ usePrefetchPorIntencao: () => () => ({}) }));
vi.mock("@/components/assistente/presenca", () => ({ abrirOVix: vi.fn(), useVixPresente: () => true }));
vi.mock("@/lib/i18n/IdiomaProvider", () => ({
  useIdioma: () => "pt",
  useAplicarIdioma: () => vi.fn(),
}));
vi.mock("@/lib/theme", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));
vi.mock("react-hotkeys-hook", () => ({ useHotkeys: vi.fn() }));
vi.mock("@/components/shell/CommandPalette", () => ({ CommandPalette: () => null }));
// O seletor de idioma é vizinho do tema no menu do usuário; o que este arquivo
// mede é o ESPAÇO que ele ocupa, então ele entra como a marca de 44px que é.
vi.mock("./SeletorDeIdioma", () => ({
  SeletorDeIdioma: () => (
    <button type="button" data-testid="seletor-de-idioma" className="h-11 w-11">
      PT
    </button>
  ),
}));
// O sino e o cartão de proposta leem React Query; o que interessa aqui é a
// largura fixa que eles ocupam no grupo da direita.
vi.mock("./AlertsBell", () => ({
  AlertsBell: () => (
    <a
      href="/app/ai/inbox"
      data-testid="alerts-bell"
      aria-label="Central de avisos"
      className="h-11 w-11"
    >
      sino
    </a>
  ),
}));
vi.mock("./AvisoDePropostaEmDestaque", () => ({ AvisoDePropostaEmDestaque: () => null }));
vi.mock("@/components/modulo/PainelDoModulo", () => ({
  PainelDoModuloProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  BotaoDoPainelDoModulo: () => null,
}));

import { TopBar } from "./TopBar";

function classes(el: Element): string[] {
  return (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

describe("o cabeçalho do celular (mhead do protótipo)", () => {
  it("some de lg (1024px) para cima, o corte do protótipo", () => {
    render(<TopBar />);
    const header = document.querySelector("header[data-casca='topo']") as HTMLElement;
    expect(classes(header)).toContain("lg:hidden");
    expect(classes(header)).not.toContain("md:hidden");
  });

  it("mostra a marca, o assistente e o sino; a conta e a organização ficam em Mais", () => {
    render(<TopBar />);
    const topo = document.querySelector("header[data-casca='topo']") as HTMLElement;
    expect(within(topo).getByRole("link", { name: "Ir para a tela inicial" }).getAttribute("href")).toBe("/app");
    expect(within(topo).getByRole("button", { name: "Perguntar ao Vix" })).toBeTruthy();
    expect(within(topo).getByTestId("alerts-bell")).toBeTruthy();
    expect(screen.queryByTestId("tenant-switcher")).toBeNull();
    expect(screen.queryByRole("button", { name: /Buscar/ })).toBeNull();
  });

  it("não esconde o <h1>: o título fica na tela", () => {
    render(
      <div data-casca="conteudo">
        <TopBar />
        <main>
          <h1>Maria da Silva</h1>
        </main>
      </div>,
    );
    expect(screen.getByRole("heading", { level: 1 }).getAttributeNames()).toEqual([]);
  });

  it("a faixa traz as telas da área e marca a aberta", () => {
    render(<TopBar />);
    const faixa = screen.getByRole("navigation", { name: "Vendas" });
    expect(within(faixa).getAllByRole("link").map((a) => a.textContent)).toEqual(["Funis", "Contatos"]);
    expect(within(faixa).getByRole("link", { name: "Contatos" }).getAttribute("aria-current")).toBe("page");
  });

  it("em Ajustes e em Mais a faixa fica vazia, mas o lugar dos botões da tela continua", () => {
    for (const caminho of ["/app/settings", "/app/mais"]) {
      rota.caminho = caminho;
      const { unmount } = render(<TopBar />);
      const faixa = document.querySelector("[data-casca='faixa-de-telas']") as HTMLElement;
      expect(faixa.hasAttribute("data-vazia"), caminho).toBe(true);
      expect(faixa.querySelector("#acoes-do-topo")).toBeTruthy();
      unmount();
    }
    rota.caminho = "/app/contacts";
  });
});

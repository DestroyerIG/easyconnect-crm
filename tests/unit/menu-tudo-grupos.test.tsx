/**
 * O painel "Tudo" do menu do computador. O que estes testes protegem:
 *
 *  - toda tela alcançável está ali, pelos grupos do catálogo;
 *  - Funis é alcançável sem passar por Configurações;
 *  - agrupar não cria cabeçalho órfão (grupo cujos filhos a permissão filtrou);
 *  - o painel fecha com Esc e devolve o foco a quem o abriu.
 *
 * A regra de quem-vê-o-quê é do registro e está coberta em
 * `navegacao-registry.test.ts`; aqui é a superfície.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import { MenuDoTopo } from "@/components/shell/MenuDoTopo";
import type { ActiveOrg, AuthUser } from "@/lib/auth/types";
import { validarCssPersonalizado } from "@/lib/branding/css-personalizado";
import { NAV_GROUPS } from "@/lib/navigation/catalogo";

const authRef: { user: Pick<AuthUser, "is_platform_admin">; activeOrg: ActiveOrg | null } = {
  user: { is_platform_admin: false },
  activeOrg: null,
};

// O jsdom 31.3 responde `matchMedia` pela largura (1024px casa `min-width: 64rem`),
// e a casca montaria o seletor de organizacao do computador. Estes casos medem
// o menu sem esse seletor, como no jsdom anterior.
vi.mock("@/lib/ui/tela-larga", async (original) => ({
  ...(await original<object>()),
  useTelaLarga: () => false,
}));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => authRef,
  usePermission: () => false,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ prefetch: vi.fn() }),
  usePathname: () => "/app/inbox",
}));
vi.mock("@/components/connections/ConnectionHealthDot", () => ({
  ConnectionHealthDot: () => null,
}));
// Os contadores leem pelo React Query; aqui não há provider, e o NÚMERO não é
// o objeto destes casos (mora em contador-de-casos/contador-da-fila.test.tsx).
// O dublê desenha um marcador vazio: o que se mede aqui é ONDE o Sidebar o põe.
vi.mock("@/components/shell/ContadorDeAlertas", () => ({
  ContadorDeAlertas: ({ compacto }: { compacto: boolean }) => (
    <span data-testid="marcador-alertas" data-compacto={String(compacto)} />
  ),
}));
vi.mock("@/components/shell/ContadorDeCasos", () => ({
  ContadorDeCasos: ({ compacto }: { compacto: boolean }) => (
    <span data-testid="marcador-casos" data-compacto={String(compacto)} />
  ),
}));
vi.mock("@/components/shell/ContadorDaFila", () => ({
  ContadorDaFila: ({ compacto }: { compacto: boolean }) => (
    <span data-testid="marcador-fila" data-compacto={String(compacto)} />
  ),
}));
vi.mock("@/components/shell/ContadorDeTarefas", () => ({
  ContadorDeTarefas: ({ compacto }: { compacto: boolean }) => (
    <span data-testid="marcador-tarefas" data-compacto={String(compacto)} />
  ),
}));
// O item Comentários (PR 5) só entra com conexão direta com a Meta, que consulta a rota: fora do teste.
vi.mock("@/hooks/comentarios/useMostrarItemDosComentarios", () => ({ useMostrarItemDosComentarios: () => false }));
// Busca a versão via react-query; sem QueryClientProvider ele lança, e o
// rodapé de versão não é o que estes testes examinam.
vi.mock("@/components/shell/VersionFooter", () => ({
  VersionFooter: () => null,
}));

/** O menu do computador com o painel "Tudo" aberto; `container` é o painel. */
function renderTudo() {
  const r = render(<MenuDoTopo />);
  fireEvent.click(screen.getByTestId("abrir-tudo"));
  return { ...r, container: screen.getByTestId("menu-tudo") };
}
const noPainel = () => within(screen.getByTestId("menu-tudo"));

function comoPapel(role: ActiveOrg["role"]) {
  authRef.user = { is_platform_admin: false };
  authRef.activeOrg = { orgId: "org-1", name: "Org", role };
}

afterEach(cleanup);

describe("O painel Tudo, agrupado", () => {
  // RODADA DE FIDELIDADE (21/12/2026): o menu é o do protótipo aprovado
  // (`reorg.js`, NAVMAP) — grupos, nomes, ordem e ícones de
  // `lib/navigation/menu-lateral.ts`. Os testes abaixo prendem ESSE menu.
  it("renderiza os grupos do protótipo, na ordem dele", () => {
    comoPapel("admin");
    renderTudo();
    const titulos = noPainel()
      .getAllByRole("heading")
      .map((el) => el.textContent?.trim())
      .filter(Boolean);
    expect(titulos.slice(0, 3)).toEqual(["Atendimento", "Vendas e CRM", "Agentes de IA"]);
    expect(titulos.at(-1)).toBe("Organização");
    expect(titulos.indexOf("Automações")).toBeGreaterThan(titulos.indexOf("Agentes de IA"));
  });

  it("leva às Etapas do funil pelo CRM, e não pelo menu", () => {
    comoPapel("admin");
    renderTudo();
    const hub = noPainel().getByRole("link", { name: /Ver tudo em CRM/ });
    expect(hub).toHaveAttribute("href", "/app/crm");
    expect(noPainel().queryByRole("link", { name: "Etapas do funil" })).toBeNull();
  });

  it("o selo da Fila mora em Conversas, o de Tarefas em Tarefas e o de Alertas em Alertas", () => {
    comoPapel("admin");
    renderTudo();
    const fila = noPainel().getAllByTestId("marcador-fila");
    const tarefas = noPainel().getAllByTestId("marcador-tarefas");
    const alertas = noPainel().getAllByTestId("marcador-alertas");
    expect(fila).toHaveLength(1);
    expect(tarefas).toHaveLength(1);
    expect(alertas).toHaveLength(1);
    expect(fila[0]!.closest("a")).toHaveAttribute("href", "/app/inbox");
    expect(tarefas[0]!.closest("a")).toHaveAttribute("href", "/app/tasks");
    expect(alertas[0]!.closest("a")).toHaveAttribute("href", "/app/ai/inbox");
  });

  it("os nomes são os do protótipo: Conversas, Funis, Setores e distribuição", () => {
    comoPapel("admin");
    renderTudo();
    expect(noPainel().getByRole("link", { name: /Conversas/ })).toHaveAttribute("href", "/app/inbox");
    expect(noPainel().getByRole("link", { name: "Funis" })).toHaveAttribute("href", "/app/kanban");
    expect(noPainel().getByRole("link", { name: /Setores e distribuição/ })).toHaveAttribute(
      "href",
      "/app/settings/atendimento",
    );
  });

  it("Análise tem o hub e a Auditoria, como no protótipo", () => {
    comoPapel("admin");
    renderTudo();
    expect(noPainel().getByRole("link", { name: /Ver tudo em Análise/, hidden: true })).toHaveAttribute(
      "href",
      "/app/analise",
    );
    expect(noPainel().getByRole("link", { name: /Auditoria/, hidden: true })).toHaveAttribute("href", "/app/audit");
  });

  it("Configurações é o primeiro item de Organização", () => {
    comoPapel("admin");
    renderTudo();
    const config = noPainel().getByRole("link", { name: /Configurações/, hidden: true });
    expect(config).toHaveAttribute("href", "/app/settings");
    expect(config.closest(".nav-grupo-organizacao")).not.toBeNull();
  });

  it("não deixa cabeçalho órfão quando a permissão esvazia o grupo", () => {
    comoPapel("agent");
    const { container } = renderTudo();
    for (const grupo of Array.from(container.querySelectorAll(".nav-grupo"))) {
      expect(grupo.querySelectorAll("a").length, grupo.className).toBeGreaterThan(0);
    }
    const titulos = noPainel().getAllByRole("heading").map((el) => el.textContent?.trim());
    expect(titulos).toContain("Atendimento");
  });

  it("oferece o hub dos grupos que têm um", () => {
    comoPapel("admin");
    renderTudo();
    expect(noPainel().getByRole("link", { name: /Ver tudo em IA/, hidden: true })).toHaveAttribute("href", "/app/ai");
  });

  it("nasce fechado, e Esc fecha e devolve o foco ao botão", () => {
    comoPapel("admin");
    render(<MenuDoTopo />);
    const botao = screen.getByTestId("abrir-tudo");
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("menu-tudo")).toBeNull();
    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("menu-tudo")).toBeNull();
    expect(document.activeElement).toBe(botao);
  });

  it("a barra mostra as áreas e só marca a da tela aberta", () => {
    comoPapel("admin");
    render(<MenuDoTopo />);
    const areas = within(screen.getByRole("navigation", { name: "Navegação principal" })).getAllByRole("link");
    expect(areas.map((a) => a.dataset.area)).toEqual(expect.arrayContaining(["hoje", "conversas", "vendas", "agenda", "ia", "ajustes"]));
    expect(areas.filter((a) => a.getAttribute("aria-current")).map((a) => a.dataset.area)).toEqual(["conversas"]);
  });

  it("marca a rota atual com aria-current", () => {
    comoPapel("admin");
    renderTudo();
    expect(noPainel().getByRole("link", { name: /Conversas/ })).toHaveAttribute("aria-current", "page");
    expect(noPainel().getByRole("link", { name: "Funis" })).not.toHaveAttribute("aria-current");
  });

  /**
   * CLASSE POR GRUPO É CONTRATO DO CSS PERSONALIZADO (#4463). O validador de
   * /admin/marca só aceita seletor de classe, e o título do grupo só tinha `id`:
   * não havia como dar cor a uma seção do menu. O que se prende aqui é que cada
   * grupo desenhado (o rodapé inclusive) carrega `nav-grupo` e `nav-grupo-<id>`,
   * aberto e recolhido, e que a classe de QUALQUER grupo do catálogo (inclusive
   * um que nascer depois) passa no validador — um id com ponto ou espaço viraria classe inalcançável.
   */
  it("cada grupo leva uma classe estável que o CSS personalizado alcança", () => {
    comoPapel("admin");
    const { container } = renderTudo();
    const grupos = Array.from(container.querySelectorAll(".nav-grupo"));
    expect(grupos.length).toBeGreaterThanOrEqual(6);
    for (const grupo of grupos) {
      const id = Array.from(grupo.classList).find((c) => c.startsWith("nav-grupo-"))!.slice("nav-grupo-".length);
      expect(grupo.querySelector(`h2#nav-grupo-${id}`)).not.toBeNull();
    }
    expect(container.querySelector(".nav-grupo-organizacao")).not.toBeNull();
    expect(
      container.querySelector(".nav-grupo-crm")?.querySelector('a[href="/app/kanban"]'),
    ).not.toBeNull();
    expect(container.querySelector('.nav-grupo [aria-current="page"]')).not.toBeNull();
    expect(container.querySelector('[aria-current="page"].text-muted-foreground')).toBeNull();

    for (const { id } of NAV_GROUPS) {
      const folha = validarCssPersonalizado(
        `.nav-grupo-${id} .rounded-md:hover { color: var(--color-accent); }`,
      );
      expect(folha.erro, id).toBeNull();
      expect(folha.css).toContain(`:root:root .nav-grupo-${id} .rounded-md:hover`);
    }
  });
});

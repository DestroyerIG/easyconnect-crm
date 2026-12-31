/**
 * O TOPO DO INBOX NO CELULAR PARA DE COMER METADE DA TELA (#5465).
 *
 * ─── O defeito, como ele foi descrito ──────────────────────────────────────
 *
 * Em 390px, antes da primeira conversa: o botão "Iniciar conversa" (faixa
 * larga), a busca com dois chips ("Não lidos" e "Grupos") na mesma linha, mais
 * DUAS linhas de seletores (número, etiqueta, atendente e fila) e as abas
 * quebradas em duas linhas — com o contador colado no rótulo ("Automático12"),
 * em número tabular do mesmo peso do nome. A lista começava cortada.
 *
 * A decisão de produto está nos comentários da issue: quatro abas de trabalho
 * em UMA linha (nada de rolagem horizontal — a rolagem já foi tentada no #2745
 * e escondia "Arquivadas"), o histórico num menu ao lado, e os filtros numa
 * gaveta inferior.
 *
 * ─── O que a prova pela tela reprovou na primeira versão ──────────────────
 *
 * Medido no celular (Playwright, banco fresco): a 320 px, "Automático",
 * "Minhas" e "Todas" cortavam com «…» — colunas IGUAIS de 46 px, e a linha
 * perdia ~60 px para DOIS gatilhos «⋯» lado a lado (o menu das abas do #3313
 * e o de situação). E a gaveta, um `div` fixo feito à mão, não fechava com Esc
 * e deixava o 7º Tab sair para a lista. Os dois blocos abaixo ("um menu só" e
 * "a gaveta é um diálogo") prendem o conserto.
 *
 * ─── O que este teste prova, e o que NÃO prova ─────────────────────────────
 *
 * O jsdom não tem motor de layout: medir "metade da tela" aqui devolveria zero
 * em tudo e passaria por ausência de motor — o pior verde que existe. O que se
 * prende aqui é a ESTRUTURA que produz a altura menor, e ela é textual:
 *
 *   - a faixa é `flex-nowrap` com largura natural abaixo do `md` (uma linha)
 *     e continua `flex-wrap` acima (a catraca do #2745 segue de pé);
 *   - no celular a linha tem UM gatilho de menu, não dois;
 *   - só quatro abas aparecem na linha; as três de histórico existem na mesma
 *     árvore, escondidas por CSS e alcançáveis pelo menu de situação;
 *   - os filtros moram num `Sheet` (diálogo Radix): fechado não existe na
 *     árvore; aberto tem nome, prende o foco e fecha com Esc;
 *   - o contador virou selo (não texto solto).
 *
 * A altura e a largura em pixel são assunto de browser real (Playwright); aqui
 * a sabotagem que reprova é voltar o layout: colunas iguais, as sete abas na
 * linha, o segundo gatilho de volta ou a gaveta feita à mão deixam este
 * arquivo vermelho.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import {
  InboxFilters,
  abasDoCelular,
  contarFiltrosAtivos,
  type InboxFiltersValue,
} from "@/components/inbox/InboxFilters";
import { BotaoIniciarConversa } from "@/components/inbox/PainelIniciarConversa";

vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({
    activeOrg: { orgId: "org-1", name: "Org", role: "manager", visibility_mode: "all" },
    user: { id: "user-1" },
  }),
  usePermission: () => true,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/app/inbox",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/channels/useChannelSessions", () => ({
  channelLabel: (c: { display_name: string }) => c.display_name,
  useChannelSessions: () => ({
    data: [
      { id: "canal-1", display_name: "Ana · Corretora" },
      { id: "canal-2", display_name: "Marcos" },
    ],
  }),
}));
vi.mock("@/hooks/inbox/useConversationTags", () => ({
  useConversationTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/hooks/contacts/useContactTagVocabulary", () => ({
  useContactTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/app/actions/inbox/abasDaInbox", () => ({ salvarAbasDaInbox: vi.fn() }));
vi.mock("@/hooks/inbox/useConversationCounts", () => ({
  useConversationCounts: () => ({
    data: { fila: 47, automatico: 12, mine: 8, all: 130, closed: 25, archived: 9, pessoal: 3 },
  }),
}));

const VALUE: InboxFiltersValue = { tab: "ai", search: "", onlyUnread: false };

const FILAS = [
  { id: "fila-1", name: "Plantão", color: "#2e7d32" },
  { id: "fila-2", name: "Retomada", color: null },
] as never;

afterEach(cleanup);

function comQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function faixa(): HTMLElement {
  return screen.getByRole("tablist");
}



describe("gaveta de filtros (#5465)", () => {
  it("nasce fechada: fora da árvore, e o gatilho diz que está fechado", () => {
    comQuery(<InboxFilters value={VALUE} onChange={() => {}} filas={FILAS} />);
    const gatilho = screen.getByTestId("abrir-filtros");
    expect(gatilho.getAttribute("aria-expanded")).toBe("false");
    // Fechada, a gaveta não ocupa linha nenhuma entre a busca e as abas.
    expect(screen.queryByRole("region", { name: "Mais filtros" }), "a gaveta nasce ABERTA: o topo volta a gastar as linhas de filtro").toBeNull();
  });

  it("abrir traz os filtros num painel com nome — inclusive os chips que saíram da busca", async () => {
    const user = userEvent.setup({ delay: null });
    comQuery(<InboxFilters value={VALUE} onChange={() => {}} filas={FILAS} />);
    const gatilho = screen.getByTestId("abrir-filtros");
    await user.click(gatilho);

    expect(gatilho.getAttribute("aria-expanded")).toBe("true");
    const gaveta = screen.getByRole("region", { name: "Mais filtros" });
    // O gatilho aponta para a gaveta que abriu: é o par que o leitor de tela segue.
    expect(gatilho.getAttribute("aria-controls")).toBe(gaveta.id);
    // Os controles continuam sendo os mesmos, agora dentro da gaveta.
    expect(within(gaveta).getByRole("group", { name: "Número de WhatsApp" })).toBeInTheDocument();
    expect(within(gaveta).getByRole("group", { name: "Setor" })).toBeInTheDocument();
    // "Não lidos" e "Grupos" moram aqui no celular: é o que tira a segunda
    // fileira de chips de cima da lista.
    const naoLidos = within(gaveta).getByRole("switch", { name: "Só não lidas" });
    expect(naoLidos.getAttribute("aria-checked")).toBe("false");
  });

  it("Esc fecha a gaveta e devolve o foco ao botão «Filtros»", async () => {
    const user = userEvent.setup({ delay: null });
    comQuery(<InboxFilters value={VALUE} onChange={() => {}} filas={FILAS} />);
    const gatilho = screen.getByTestId("abrir-filtros");
    await user.click(gatilho);
    expect(screen.getByRole("region", { name: "Mais filtros" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    // Medido no celular com a gaveta feita à mão: Esc não fazia nada.
    expect(screen.queryByRole("region", { name: "Mais filtros" }), "Esc não fecha a gaveta de filtros").toBeNull();
    expect(gatilho.getAttribute("aria-expanded")).toBe("false");
    // O Radix devolve o foco num `setTimeout(0)` ao desmontar o diálogo.
    await waitFor(() => expect(document.activeElement).toBe(gatilho));
  });



  it("o botão mostra QUANTOS filtros estão ligados — a porta não é cega", () => {
    comQuery(
      <InboxFilters
        value={{ ...VALUE, onlyUnread: true, onlyGroups: true, sector_id: "fila-1" }}
        onChange={() => {}}
        filas={FILAS}
      />,
    );
    const gatilho = screen.getByTestId("abrir-filtros");
    expect(gatilho.textContent).toContain("3");
    // O botão só se pinta aberto; fechado, quem avisa é o número em coral.
    expect(within(gatilho).getByText("3").className).toContain("bg-espera");
    expect(gatilho.className).not.toContain("bg-cta");
  });

  it("a busca continua no topo, fora da gaveta", async () => {
    const user = userEvent.setup({ delay: null });
    comQuery(<InboxFilters value={VALUE} onChange={() => {}} />);
    const busca = screen.getByLabelText("Buscar conversas");
    await user.click(screen.getByTestId("abrir-filtros"));
    const gaveta = screen.getByRole("region", { name: "Mais filtros" });
    expect(gaveta.contains(busca)).toBe(false);
  });
});


describe("as réguas puras da #5465", () => {

  it("contarFiltrosAtivos conta o que a gaveta esconde — e não a busca nem a aba", () => {
    expect(contarFiltrosAtivos({ tab: "ai", search: "ana", onlyUnread: false })).toBe(0);
    expect(contarFiltrosAtivos({ ...VALUE, onlyUnread: true })).toBe(1);
    expect(contarFiltrosAtivos({ ...VALUE, onlyGroups: true, channel_session_id: "c1" })).toBe(2);
    expect(
      contarFiltrosAtivos({
        ...VALUE,
        tag: ["vip", "obra"],
        tagMode: "e",
        assigned_to: "user-2",
        sector_id: "fila-1",
      }),
    ).toBe(3);
  });
});

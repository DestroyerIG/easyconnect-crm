/**
 * A SELEÇÃO EM LOTE DA INBOX SÓ APARECE NO MODO SELEÇÃO (#5472, revisto no #5589).
 *
 * O #5497 escondeu a caixa de cada cartão e a linha "Selecionar todas" até o
 * ponteiro passar por cima. O #5472 acrescentou `pointer-coarse:opacity-100`
 * para o tablet, que tem largura de `md` para cima e não tem hover.
 *
 * O #5589 reverteu a porta no celular por decisão de produto: a caixa em todo
 * cartão era um dos pesos que faziam caber quatro conversas por tela. Agora o
 * modo seleção — ligado pelo TOQUE LONGO no cartão — publica
 * `data-selecionando` na lista, e é ele que revela TODAS as caixas. No
 * computador nada mudou: hover e foco continuam mostrando.
 *
 * O jsdom não aplica Tailwind, então o teste lê a classe e o atributo — que é
 * exatamente o que o navegador usa para decidir a opacidade.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { conversaDeExemplo } from "@/components/inbox/__fixtures__/conversa";
import type { ConversationsFilters } from "@/hooks/inbox/useConversationsRealtime";

vi.mock("@/hooks/channels/useChannelSessions", () => ({
  useChannelSessions: () => ({ data: [] }),
}));
vi.mock("@/hooks/ai/useAutomaticoAtivo", () => ({ useAutomaticoAtivo: () => ({ data: false }) }));

const { ConversationList } = await import("@/components/inbox/ConversationList");

const id = conversaDeExemplo.conversation.id;

function montar(selecionados: Set<string>) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConversationList
        listQuery={
          {
            data: { pages: [{ data: [conversaDeExemplo.conversation] }] },
            isPending: false,
            isError: false,
            hasNextPage: false,
            isFetchingNextPage: false,
            fetchNextPage: vi.fn(),
            refetch: vi.fn(),
          } as never
        }
        filters={{} as ConversationsFilters}
        selectedId={null}
        onSelect={() => undefined}
        selecionados={selecionados}
        onAlternarSelecao={() => undefined}
        onSelecionarTodosVisiveis={() => undefined}
      />
    </QueryClientProvider>,
  );
  const caixa = screen.getByTestId(`selecao-em-lote-${id}`);
  const lista = caixa.closest(".group\\/lista") as HTMLElement;
  return { caixa, lista };
}

afterEach(() => cleanup());

describe("seleção em lote da Inbox só no modo seleção (#5472, revisto no #5589)", () => {
  it("sem seleção, a caixa não se revela pelo toque no celular — no tablet sim", () => {
    const { caixa } = montar(new Set());
    const classes = caixa.className.split(/\s+/);
    // A regra do #5472 (`pointer-coarse:opacity-100`) mostrava a caixa em todo
    // cartão de celular e tablet. O #5589 tirou esse peso SÓ do celular.
    expect(classes).not.toContain("pointer-coarse:opacity-100");
    expect(classes).toContain("opacity-0");
    expect(classes).toContain("md:pointer-coarse:opacity-100");
    // O computador não mudou: ponteiro e foco continuam sendo as portas.
    expect(classes).toContain("group-hover/linha:opacity-100");
    expect(classes).toContain("focus-visible:opacity-100");
  });

  it("com uma conversa marcada a lista entra em modo seleção e mostra todas as caixas", () => {
    const { caixa, lista } = montar(new Set([id]));
    expect(lista.hasAttribute("data-selecionando")).toBe(true);
    expect(caixa.className.split(/\s+/)).not.toContain("opacity-0");
    expect(screen.getByTestId("selecionar-todas-visiveis")).toBeInTheDocument();
  });

  it("sem nada marcado a lista não está em modo seleção", () => {
    const { lista } = montar(new Set());
    expect(lista.hasAttribute("data-selecionando")).toBe(false);
  });
});

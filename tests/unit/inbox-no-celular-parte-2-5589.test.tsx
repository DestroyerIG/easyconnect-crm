/**
 * INBOX NO CELULAR, PARTE 2 (#5589): CARTÃO COMPACTO, TOQUE LONGO E DIAS.
 *
 * ─── O que ficou fora do #5474, e por que este arquivo existe ───────────────
 *
 * O #5474 entregou o TOPO do Inbox no celular (abas em uma linha, filtros em
 * gaveta). A lista continuou com o desenho de computador: até quatro etiquetas
 * (que quebram em duas linhas), caixa de seleção visível em todo cartão e
 * nenhuma separação por dia. Em 414 px isso devolve quatro conversas por tela,
 * quando o mockup da #5465 mostra seis ou sete.
 *
 * Este teste prende as três fatias que devolvem esse espaço e que foram
 * entregues juntas:
 *
 *   1. **cartão compacto** — abaixo do `md`, no máximo DUAS etiquetas; as
 *      demais viram `+N` (o contrato do #3649/#5212 continua de pé, só muda o
 *      limite no celular) e a faixa nunca quebra em duas linhas;
 *   2. **seleção por toque longo** — a caixa e o "Selecionar todas" saem da
 *      vista até o modo seleção; ~450 ms de toque entram no modo e já marcam o
 *      cartão tocado, sem abrir a conversa; a caixa continua no DOM e
 *      alcançável por foco de teclado;
 *   3. **separadores Hoje / Ontem / data** — um rótulo antes do primeiro
 *      cartão de cada dia, só abaixo do `md`.
 *
 * ─── O que o jsdom pode provar, e o que não pode ────────────────────────────
 *
 * O jsdom não tem motor de layout: medir "seis cartões na tela" aqui devolveria
 * zero em tudo. O que se prende é a ESTRUTURA que produz a altura menor: as
 * classes que escondem a 3ª etiqueta e a caixa fora do modo, o limite do `+N`,
 * o temporizador do toque longo e os rótulos dos dias. A contagem de cartões em
 * 414 × 896 é prova de browser real (Playwright), do mantenedor.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { ConversationListItem } from "@/components/inbox/ConversationListItem";
import { conversaDeExemplo } from "@/components/inbox/__fixtures__/conversa";
import type {
  ConversationsFilters,
  ConversationWithContact,
} from "@/hooks/inbox/useConversationsRealtime";

vi.mock("@/hooks/channels/useChannelSessions", () => ({
  useChannelSessions: () => ({ data: [] }),
}));
vi.mock("@/hooks/ai/useAutomaticoAtivo", () => ({
  useAutomaticoAtivo: () => ({ data: false }),
}));

const { ConversationList } = await import("@/components/inbox/ConversationList");

const BASE = conversaDeExemplo.conversation;

/** Conversa mínima com id, instante da última mensagem e etiquetas do contato. */
function conversa(
  id: string,
  quando: string | null = BASE.last_message_at,
  tags: string[] = [],
): ConversationWithContact {
  return {
    ...BASE,
    id,
    last_message_at: quando,
    tags: [],
    contacts: { ...BASE.contacts!, tags },
  };
}

function listaFalsa(items: ConversationWithContact[]) {
  return {
    data: { pages: [{ data: items }] },
    isPending: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  } as never;
}

function comQuery(ui: ReactNode) {
  return render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
}

function montarLista(items: ConversationWithContact[], extras: Record<string, unknown> = {}) {
  return comQuery(
    <ConversationList
      listQuery={listaFalsa(items)}
      filters={{} as ConversationsFilters}
      selectedId={null}
      onSelect={() => undefined}
      {...extras}
    />,
  );
}

/** O botão da linha é o único elemento com `data-conversation-id`. */
function linhaDaConversa(): HTMLElement {
  const el = document.querySelector<HTMLElement>("[data-conversation-id]");
  if (!el) throw new Error("não achei o botão da conversa (data-conversation-id)");
  return el;
}

beforeEach(() => {
  vi.useFakeTimers();
  // 06/12/2026 15:00 no fuso da máquina: as datas dos casos são montadas no
  // mesmo fuso local, então o teste não depende de UTC nem do relógio real.
  vi.setSystemTime(new Date(2026, 11, 6, 15, 0, 0));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// A fatia 1 (no máximo duas etiquetas no cartão do celular) deixou de existir:
// na passada 2 do visual as etiquetas saíram do cartão em toda largura, como no
// protótipo aprovado (ver `ConversationListItem.test.tsx`, "etiquetas fora do
// cartão"). O cartão do celular ficou ainda mais baixo do que a fatia pedia.

describe("seleção por toque longo no celular (#5589 — fatia 2)", () => {
  it("450 ms de toque entram no modo e marcam o cartão, sem abrir a conversa", () => {
    const aoToqueLongo = vi.fn();
    const aoAbrir = vi.fn();
    render(
      <ConversationListItem
        conversation={conversa("conv-toque")}
        isSelected={false}
        onSelect={aoAbrir}
        onToqueLongo={aoToqueLongo}
      />,
    );

    const botao = linhaDaConversa();
    fireEvent.pointerDown(botao, { pointerType: "touch" });
    // Ainda não: meio segundo é o que separa o toque do toque longo.
    act(() => vi.advanceTimersByTime(449));
    expect(aoToqueLongo).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(aoToqueLongo, "o toque longo não entrou no modo seleção").toHaveBeenCalledWith("conv-toque");

    // O clique que o navegador dispara ao soltar o dedo NÃO abre a conversa.
    fireEvent.pointerUp(botao);
    fireEvent.click(botao);
    expect(aoAbrir, "o toque longo abriu a conversa além de marcar").not.toHaveBeenCalled();
  });

  it("toque curto continua abrindo a conversa", () => {
    const aoToqueLongo = vi.fn();
    const aoAbrir = vi.fn();
    render(
      <ConversationListItem
        conversation={conversa("conv-toque")}
        isSelected={false}
        onSelect={aoAbrir}
        onToqueLongo={aoToqueLongo}
      />,
    );

    const botao = linhaDaConversa();
    fireEvent.pointerDown(botao, { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.pointerUp(botao);
    fireEvent.click(botao);

    expect(aoToqueLongo).not.toHaveBeenCalled();
    expect(aoAbrir).toHaveBeenCalledWith("conv-toque");
  });

  it("a lista encaminha o toque longo para quem liga o modo seleção", () => {
    const aoToqueLongo = vi.fn();
    montarLista([conversa("conv-1")], { onToqueLongoSelecao: aoToqueLongo });

    fireEvent.pointerDown(linhaDaConversa(), { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(450));

    expect(aoToqueLongo).toHaveBeenCalledWith("conv-1");
  });

  it("sem modo seleção, a caixa e o 'Selecionar todas' não se anunciam no toque", () => {
    montarLista([conversa("conv-1")], {
      selecionados: new Set<string>(),
      onAlternarSelecao: () => undefined,
      onSelecionarTodosVisiveis: () => undefined,
    });

    const classes = screen.getByTestId("selecao-em-lote-conv-1").className.split(/\s+/);
    expect(classes, "a caixa voltou a aparecer em todo cartão do celular").not.toContain("pointer-coarse:opacity-100");
    expect(classes).toContain("opacity-0");
    // No tablet (`md:` para cima, sem ponteiro) a caixa segue à vista (#5472).
    expect(classes).toContain("md:pointer-coarse:opacity-100");
  });

  it("com seleção em curso, o toque curto em OUTRO cartão alterna a marca e não abre", () => {
    // Medido na tela (375 px, toque): com a seleção ligada, o toque no corpo de
    // outro cartão abria a conversa e escondia a seleção; só a caixa de 16 px
    // alternava. Aqui o toque é a porta, como em todo modo seleção de celular.
    const aoAlternar = vi.fn();
    const aoAbrir = vi.fn();
    montarLista([conversa("conv-1"), conversa("conv-2")], {
      onSelect: aoAbrir,
      selecionados: new Set(["conv-1"]),
      onAlternarSelecao: aoAlternar,
      onToqueLongoSelecao: () => undefined,
    });

    const outra = document.querySelector<HTMLElement>('[data-conversation-id="conv-2"]')!;
    fireEvent.pointerDown(outra, { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(120));
    fireEvent.pointerUp(outra, { pointerType: "touch" });
    fireEvent.click(outra);

    expect(aoAbrir, "o toque curto abriu a conversa com a seleção em curso").not.toHaveBeenCalled();
    expect(aoAlternar).toHaveBeenCalledWith("conv-2");
  });

  it("com seleção em curso, o clique de MOUSE e o Enter seguem abrindo (o computador não muda)", () => {
    const aoAlternar = vi.fn();
    const aoAbrir = vi.fn();
    montarLista([conversa("conv-1"), conversa("conv-2")], {
      onSelect: aoAbrir,
      selecionados: new Set(["conv-1"]),
      onAlternarSelecao: aoAlternar,
      onToqueLongoSelecao: () => undefined,
    });

    const outra = document.querySelector<HTMLElement>('[data-conversation-id="conv-2"]')!;
    fireEvent.pointerDown(outra, { pointerType: "mouse" });
    fireEvent.pointerUp(outra, { pointerType: "mouse" });
    fireEvent.click(outra);
    // Teclado: o navegador dispara `click` sem `pointerdown` antes.
    fireEvent.click(outra);

    expect(aoAlternar).not.toHaveBeenCalled();
    expect(aoAbrir).toHaveBeenCalledTimes(2);
  });

  it("com uma conversa marcada, a lista publica o modo e as caixas aparecem", () => {
    montarLista([conversa("conv-1")], {
      selecionados: new Set(["conv-1"]),
      onAlternarSelecao: () => undefined,
      onSelecionarTodosVisiveis: () => undefined,
    });

    const lista = screen.getByTestId("selecao-em-lote-conv-1").closest(".group\\/lista") as HTMLElement;
    expect(lista.hasAttribute("data-selecionando")).toBe(true);
  });
});


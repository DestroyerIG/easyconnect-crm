import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import type { EnderecoDaResposta } from "@/hooks/inbox/useEnderecoDaResposta";

import { AvisosDaConversa } from "./AvisosDaConversa";

/**
 * O que a pessoa precisa saber ANTES de responder. Dois estados ocupam o lugar
 * do campo (a IA respondendo, o atendimento encerrado); "a resposta sai por" só
 * aparece quando o número não é o da ficha.
 */
const d = vi.hoisted(() => ({
  claim: vi.fn(),
  reabrir: vi.fn(),
  situacao: { encerrada: false, iaConduz: false, podeAssumir: true },
  endereco: undefined as unknown,
}));
vi.mock("@/components/inbox/useSituacaoDaConversa", () => ({ useSituacaoDaConversa: () => d.situacao }));
vi.mock("@/hooks/inbox/useClaimConversation", () => ({ useClaimConversation: () => ({ mutate: d.claim, isPending: false }) }));
vi.mock("@/hooks/inbox/useCloseConversation", () => ({ useReopenConversation: () => ({ mutate: d.reabrir, isPending: false }) }));
vi.mock("@/hooks/inbox/useEnderecoDaResposta", () => ({
  useEnderecoDaResposta: () => ({ data: d.endereco ? { data: d.endereco } : undefined }),
}));
vi.mock("@/components/inbox/FaixaDaCarteira", () => ({ FaixaDaCarteira: () => null }));
vi.mock("@/components/inbox/JanelaSelo", () => ({ JanelaSelo: () => null }));

const conversa = {
  id: "conv-1",
  status: "open",
  service_revision: 3,
  assigned_to_user_id: null,
  last_inbound_at: null,
  is_group: false,
  metadata: {},
  contacts: { id: "c-1", display_name: "Raphael Lima", name: "Raphael Lima", phone_number: "+5511999990001", tags: [] },
  channel_sessions: null,
} as unknown as ConversationWithContact;

const montar = (extra: Partial<React.ComponentProps<typeof AvisosDaConversa>> = {}) =>
  render(
    <AvisosDaConversa conversation={conversa} janelaFechada={false} escrevendo={false} onEscreverNota={() => {}} {...extra} />,
  );

beforeEach(() => {
  d.claim.mockReset();
  d.reabrir.mockReset();
  d.situacao = { encerrada: false, iaConduz: false, podeAssumir: true };
  d.endereco = undefined;
});

describe("AvisosDaConversa — quem está respondendo", () => {
  it("a IA conduz: diz o nome dela, e Assumir assume", async () => {
    d.situacao.iaConduz = true;
    montar({ nomeDaIa: "Clara" });
    const faixa = screen.getByTestId("faixa-de-estado");
    expect(faixa).toHaveTextContent("Clara está respondendo");
    await userEvent.setup().click(within(faixa).getByRole("button", { name: "Assumir" }));
    expect(d.claim).toHaveBeenCalledWith({ conversation_id: "conv-1", expected_assignee: null });
  });

  it("sem IA e sem encerrar: não há faixa, e nada promete a IA", () => {
    montar();
    expect(screen.queryByTestId("faixa-de-estado")).toBeNull();
    expect(document.body).not.toHaveTextContent(/está respondendo/);
  });

  it("quem não pode assumir não recebe o botão", () => {
    d.situacao = { encerrada: false, iaConduz: true, podeAssumir: false };
    montar();
    expect(screen.queryByRole("button", { name: "Assumir" })).toBeNull();
  });

  it("encerrada: Reabrir reabre, e Deixar nota chama o campo", async () => {
    d.situacao.encerrada = true;
    const nota = vi.fn();
    montar({ onEscreverNota: nota });
    const u = userEvent.setup();
    expect(screen.getByTestId("faixa-de-estado")).toHaveTextContent("Se Raphael escrever, a conversa volta sozinha.");
    await u.click(screen.getByRole("button", { name: "Reabrir" }));
    expect(d.reabrir).toHaveBeenCalledWith({ conversation_id: "conv-1", expected_revision: 3 });
    await u.click(screen.getByRole("button", { name: "Deixar nota" }));
    expect(nota).toHaveBeenCalledOnce();
  });

  it("escrevendo a nota: a faixa dá lugar ao campo", () => {
    d.situacao.encerrada = true;
    montar({ escrevendo: true });
    expect(screen.queryByTestId("faixa-de-estado")).toBeNull();
  });
});

describe("AvisosDaConversa — por qual número a resposta sai (Spec 31, B2)", () => {
  const endereco = (phone_number: string | null): EnderecoDaResposta => ({
    phone_number,
    via: "ultima_recebida",
    has_extras: true,
    follows_last_inbound: true,
  });

  it("outro número: diz qual", () => {
    d.endereco = endereco("+5511999990002");
    montar();
    const linha = screen.getByTestId("resposta-sai-por");
    expect(linha).toHaveTextContent("A resposta sai por:");
    expect(linha.textContent!.replace(/\D/g, "")).toContain("999990002");
  });

  it.each([["o mesmo da ficha", "+5511999990001"], ["nenhum", null]])("número %s: nenhuma linha", (_, numero) => {
    d.endereco = endereco(numero);
    montar();
    expect(screen.queryByTestId("resposta-sai-por")).toBeNull();
  });
});

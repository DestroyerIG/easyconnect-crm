/**
 * A BUSCA DA LISTA PRECISA CABER NA COLUNA PADRÃO (#6051).
 *
 * O campo e os chips moram no `InboxFilters`, montado no topo da lista; o
 * arquivo fica ao lado do `ConversationList` e com o nome que casa com o filtro
 * de suíte da issue.
 *
 * ─── O defeito, como ele foi medido ─────────────────────────────────────────
 * A 1280 px, a coluna da lista tem 272 px. O campo de busca dividia a linha
 * com os chips «Não lidos» e «Grupos» e sobrava com ~92 px de largura total:
 * ~38 px úteis sem texto e ~18 px com o X de limpar do #6047 — «ana» cortava.
 *
 * ─── O que este teste prende ────────────────────────────────────────────────
 * O jsdom não mede layout; aqui fica a ESTRUTURA que deixa a busca larga: ela é
 * o único item que cresce, e nada com texto divide a linha com ela.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { InboxFilters, type InboxFiltersValue } from "@/components/inbox/InboxFilters";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/hooks/channels/useChannelSessions", () => ({
  useChannelSessions: () => ({ data: [] }),
  channelLabel: () => "",
}));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  usePermission: () => true,
  useAuth: () => ({
    activeOrg: { orgId: "org-1", role: "admin", visibility_mode: "all" },
  }),
}));
vi.mock("@/hooks/inbox/useConversationTags", () => ({
  useConversationTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/hooks/contacts/useContactTagVocabulary", () => ({
  useContactTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/hooks/inbox/useConversationCounts", () => ({
  useConversationCounts: () => ({ data: undefined }),
}));

const VALUE: InboxFiltersValue = { tab: "all", search: "", onlyUnread: false };

afterEach(cleanup);

function classes(el: Element): string[] {
  return el.className.split(/\s+/).filter(Boolean);
}

describe("busca da lista na coluna padrão (#6051)", () => {
  // Protótipo aprovado: o campo cresce e ao lado dele só há botões de ícone
  // (nova conversa e filtros). Nada com texto divide a linha com a busca.
  it("a busca é o item que cresce, e ao lado dela só há botões de ícone", () => {
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    const involucro = screen.getByLabelText("Buscar conversas").parentElement!;
    const linha = involucro.parentElement!;
    expect(classes(involucro)).toContain("flex-1");
    expect(classes(involucro)).toContain("min-w-0");
    const irmaos = Array.from(linha.children).filter((el) => el !== involucro);
    expect(irmaos).toContain(screen.getByTestId("abrir-filtros"));
    for (const irmao of irmaos) expect(classes(irmao as HTMLElement)).toContain("shrink-0");
    expect(linha.textContent).not.toMatch(/Não lid|Grupos/);
  });

  it("com «ana» escrito o X continua presente e com folga para o texto", () => {
    render(<InboxFilters value={{ ...VALUE, search: "ana" }} onChange={() => {}} />);

    const campo = screen.getByLabelText("Buscar conversas") as HTMLInputElement;
    expect(campo.value).toBe("ana");
    // O X é vizinho do campo, e não uma camada por cima: o texto nunca passa por baixo.
    const limpar = screen.getByRole("button", { name: "Limpar busca" });
    expect(limpar.parentElement).toBe(campo.parentElement);
    expect(classes(limpar)).toContain("shrink-0");
    expect(classes(limpar)).not.toContain("absolute");
  });
});

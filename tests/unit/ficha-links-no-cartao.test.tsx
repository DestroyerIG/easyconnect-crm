/**
 * O CARTÃO "LINKS" DA FICHA: mostra só os tipos que têm valor, e "Adicionar link"
 * abre uma janela com os 9 tipos (nada some). Salvar RELÊ a ficha e toca só o link
 * que mudou: o que outro caminho gravou volta como está no servidor.
 *
 * Sabotagem: gravar a partir do contato da tela em vez do relido derruba o caso "relê".
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LinksDaFicha } from "@/app/app/contacts/[id]/LinksDaFicha";
import type { Contact } from "@/lib/types/contacts";

const deps = vi.hoisted(() => ({ get: vi.fn(), mutateAsync: vi.fn() }));

vi.mock("@/hooks/auth/AuthProvider", () => ({
  useActiveOrg: () => ({ orgId: "org-1", role: "agent", currency: "BRL" }),
  useAuth: () => ({ activeOrg: { orgId: "org-1", role: "agent", currency: "BRL" } }),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiClient: { get: deps.get } }));
vi.mock("@/hooks/contacts/useUpdateContact", () => ({
  useUpdateContact: () => ({ mutateAsync: deps.mutateAsync, isPending: false }),
}));

const NA_TELA = {
  id: "c-1",
  name: "Joana",
  custom_fields: { link_instagram: "https://instagram.com/joana", cor: "azul" },
} as unknown as Contact;

/** O que o servidor tem AGORA: outro caminho gravou o diagnóstico e o site. */
const NO_SERVIDOR = {
  ...NA_TELA,
  custom_fields: {
    link_instagram: "https://instagram.com/joana",
    link_site: "https://joana.exemplo.com",
    diag_resumo: "Gravado por outro caminho",
    cor: "azul",
  },
} as unknown as Contact;

beforeEach(() => {
  vi.clearAllMocks();
  deps.get.mockResolvedValue({ data: NO_SERVIDOR });
  deps.mutateAsync.mockResolvedValue({});
});

describe("cartão Links", () => {
  it("só os tipos com valor aparecem", () => {
    render(<LinksDaFicha contato={NA_TELA} podeEditar />);
    const cartao = screen.getByTestId("links-da-ficha");
    expect(within(cartao).getByRole("link", { name: "Abrir Instagram" })).toBeInTheDocument();
    expect(within(cartao).queryByRole("link", { name: "Abrir Site" })).toBeNull();
    expect(within(cartao).queryByRole("link", { name: "Abrir TikTok" })).toBeNull();
  });

  it("Adicionar link: o modal tem os 9 tipos, relê a ficha e grava só o novo", async () => {
    render(<LinksDaFicha contato={NA_TELA} podeEditar />);
    fireEvent.click(screen.getByTestId("ficha-adicionar-link"));
    const modal = screen.getByRole("dialog");
    const tipo = within(modal).getByLabelText("Tipo") as HTMLSelectElement;
    expect(tipo.options).toHaveLength(9);
    fireEvent.change(tipo, { target: { value: "tiktok" } });
    fireEvent.change(within(modal).getByLabelText("Endereço"), {
      target: { value: "https://tiktok.com/@joana" },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Salvar link" }));

    await waitFor(() => expect(deps.mutateAsync).toHaveBeenCalledTimes(1));
    expect(deps.get).toHaveBeenCalledWith("/api/v1/contacts/c-1");
    const enviado = deps.mutateAsync.mock.calls[0]![0].custom_fields as Record<string, unknown>;
    expect(enviado.link_tiktok).toBe("https://tiktok.com/@joana");
    // O que outro caminho gravou volta como está no servidor.
    expect(enviado.link_site).toBe("https://joana.exemplo.com");
    expect(enviado.diag_resumo).toBe("Gravado por outro caminho");
    expect(enviado.link_instagram).toBe("https://instagram.com/joana");
  });

  it("endereço inválido no modal: não grava e diz por quê", () => {
    render(<LinksDaFicha contato={NA_TELA} podeEditar />);
    fireEvent.click(screen.getByTestId("ficha-adicionar-link"));
    const modal = screen.getByRole("dialog");
    fireEvent.change(within(modal).getByLabelText("Endereço"), { target: { value: "joana" } });
    fireEvent.click(within(modal).getByRole("button", { name: "Salvar link" }));
    expect(within(modal).getByRole("alert")).toHaveTextContent("Endereço inválido.");
    expect(deps.mutateAsync).not.toHaveBeenCalled();
  });

  it("quem só lê não edita nem adiciona link", () => {
    render(<LinksDaFicha contato={NA_TELA} podeEditar={false} />);
    expect(screen.queryByTestId("ficha-adicionar-link")).toBeNull();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("editar e remover um link não toca em outro que a tela não sabe ler", async () => {
    deps.get.mockResolvedValue({
      data: { ...NA_TELA, custom_fields: { link_instagram: "https://instagram.com/joana", link_site: 42 } },
    });
    render(<LinksDaFicha contato={NA_TELA} podeEditar />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Instagram" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remover" }));
    await waitFor(() => expect(deps.mutateAsync).toHaveBeenCalledTimes(1));
    expect(deps.mutateAsync.mock.calls[0]![0].custom_fields).toEqual({ link_site: 42 });
  });

  it("a releitura falhou: nada é gravado", async () => {
    deps.get.mockRejectedValue(new Error("rede"));
    render(<LinksDaFicha contato={NA_TELA} podeEditar />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Instagram" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remover" }));
    await waitFor(() => expect(deps.get).toHaveBeenCalled());
    expect(deps.mutateAsync).not.toHaveBeenCalled();
  });
});

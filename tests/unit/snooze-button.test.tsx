import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi, beforeEach } from "vitest";

const postMock = vi.fn();
const deleteMock = vi.fn();
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    post: (...args: unknown[]) => postMock(...args),
    delete: (...args: unknown[]) => deleteMock(...args),
  },
}));

const showApiErrorMock = vi.fn();
vi.mock("@/components/feedback/ApiErrorToast", () => ({
  showApiError: (...args: unknown[]) => showApiErrorMock(...args),
}));

import { atalhosDeLembrete, DialogoLembrar, ItemLembrar } from "@/components/inbox/SnoozeButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

function wrap(ui: React.ReactNode) {
  return <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;
}
const noMenu = (ui: React.ReactNode) =>
  wrap(
    <DropdownMenu open>
      <DropdownMenuTrigger>abrir</DropdownMenuTrigger>
      <DropdownMenuContent>{ui}</DropdownMenuContent>
    </DropdownMenu>,
  );

beforeEach(() => {
  postMock.mockReset();
  deleteMock.mockReset();
  showApiErrorMock.mockReset();
});

describe("lembrar mais tarde", () => {
  it("o item abre a janela quando não há lembrete", () => {
    const onAbrir = vi.fn();
    render(noMenu(<ItemLembrar conversationId="conv-1" snoozeUntil={null} onAbrir={onAbrir} />));
    fireEvent.click(screen.getByText("Lembrar mais tarde"));
    expect(onAbrir).toHaveBeenCalledOnce();
  });

  it("com lembrete ativo, o item cancela", async () => {
    deleteMock.mockResolvedValue(undefined);
    const futuro = new Date(Date.now() + 3_600_000).toISOString();
    render(noMenu(<ItemLembrar conversationId="conv-1" snoozeUntil={futuro} onAbrir={() => {}} />));
    fireEvent.click(screen.getByText("Cancelar lembrete"));
    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith("/api/v1/conversations/conv-1/snooze"));
  });

  it("amanhã cedo grava as 8h do dia seguinte e fecha", async () => {
    postMock.mockResolvedValue({ data: { snooze_until: "" } });
    const onFechar = vi.fn();
    render(wrap(<DialogoLembrar conversationId="conv-1" onFechar={onFechar} />));
    fireEvent.click(screen.getByRole("button", { name: /Amanhã cedo/ }));
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0] as [string, { until: string }];
    expect(url).toBe("/api/v1/conversations/conv-1/snooze");
    const amanha = new Date();
    amanha.setDate(amanha.getDate() + 1);
    amanha.setHours(8, 0, 0, 0);
    expect(corpo.until).toBe(amanha.toISOString());
  });

  it("data que já passou é recusada com explicação, sem chamar o servidor", () => {
    render(wrap(<DialogoLembrar conversationId="conv-1" onFechar={() => {}} />));
    fireEvent.change(screen.getByLabelText("Outro dia e hora"), { target: { value: "2020-01-01T08:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Lembrar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("ainda não passaram");
    expect(postMock).not.toHaveBeenCalled();
  });

  it("erro do servidor aparece e a janela continua aberta", async () => {
    postMock.mockRejectedValue(new Error("falhou"));
    const onFechar = vi.fn();
    render(wrap(<DialogoLembrar conversationId="conv-1" onFechar={onFechar} />));
    fireEvent.click(screen.getByRole("button", { name: /Daqui a 1 hora/ }));
    await waitFor(() => expect(showApiErrorMock).toHaveBeenCalled());
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("'Hoje à tarde' dá lugar a 'Daqui a 3 horas' quando a tarde já começou", () => {
    const rotulos = (h: number) => atalhosDeLembrete(new Date(2026, 5, 10, h)).map((a) => a.rotulo);
    expect(rotulos(9)).toContain("Hoje à tarde");
    expect(rotulos(15)).toEqual(["Daqui a 1 hora", "Daqui a 3 horas", "Amanhã cedo"]);
  });
});

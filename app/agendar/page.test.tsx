import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/local", () => ({
  default: () => ({ variable: "fonte-da-vitrine", className: "", style: {} }),
}));
vi.mock("@/lib/branding/saida", () => ({
  marcaDaSaida: async () => ({ nome: "EasyConnect CRM" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}));
// Sem requisição não há cabeçalho de idioma para ler: a página sai no padrão, pt-BR.
vi.mock("@/lib/i18n/idiomaAnonimo", () => ({ idiomaDoVisitante: async () => "pt-BR" }));

import AgendarPage, { metadata } from "./page";
import { CartaoDaAgenda } from "@/components/landing/CartaoDaAgenda";

const AGENDA = "https://calendar.google.com/calendar/appointments/schedules/exemplo?gv=true";

async function montar() {
  return render(await AgendarPage());
}

describe("/agendar — reunião com o time EasyConnect sobre os Agentes EasyConnect", () => {
  it("mostra a etiqueta e o título dos Agentes EasyConnect e volta ao site pela landing", async () => {
    await montar();
    expect(screen.getByText("Agentes EasyConnect · Reunião com o time EasyConnect")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Quer agentes de IA feitos para a sua operação?",
    );
    expect(screen.getByRole("link", { name: "Voltar ao site" })).toHaveAttribute("href", "/");
  });

  it("⭐ a reunião é dos Agentes EasyConnect, serviço à parte do plano: a página não fala mais em Equipe Completa nem em assinatura", async () => {
    const { container } = await montar();
    const tudo = `${container.textContent} ${String(metadata.title)} ${String(metadata.description)}`;
    for (const antiga of [/Equipe Completa/, /\d+ agentes/, /único plano/, /assinatura|assinar o plano/, /feita no CRM/, /algo que o CRM ainda não faz/, /além do que o EasyConnect CRM já oferece/, /Atendimento especializado/, /que o CRM não cobre/]) {
      expect(tudo).not.toMatch(antiga);
    }
    expect(String(metadata.title)).toBe("EasyConnect CRM | Agentes EasyConnect: reunião com o time EasyConnect");
    expect(String(metadata.description)).toMatch(/sobre os Agentes EasyConnect: agentes de IA sob medida, contratados à parte do plano\./);
    expect(container.querySelector(".lead")!.textContent).toMatch(
      /serviço sob medida, contratado à parte do plano, e ele começa\s+por esta conversa de 30 minutos: entendemos a sua operação e preparamos a proposta\.\s+Vale para quem já usa o EasyConnect CRM, em qualquer plano, e para quem usa outras\s+ferramentas\./,
    );
    const para = within(screen.getByRole("heading", { level: 2, name: "Esta reunião é para" }).parentElement as HTMLElement);
    expect(para.getAllByRole("listitem")).toHaveLength(4);
    expect(para.getByText("Quem quer os Agentes EasyConnect (serviço sob medida):")).toBeInTheDocument();
    expect(para.getByText("Preparar a proposta:")).toBeInTheDocument();
    // Capacidade, não resultado: nada de prazo nem de promessa de resultado.
    expect(tudo).not.toMatch(/\d+\s?%|em \d+ dias|garanti/i);
  });

  it("assinar um plano não precisa de reunião: nos planos, o cliente configura os seus agentes", async () => {
    await montar();
    const nao = within(screen.getByRole("heading", { level: 2, name: "Não é para" }).parentElement as HTMLElement);
    expect(nao.getByRole("link", { name: "comece o teste grátis de 7 dias" })).toHaveAttribute("href", "/");
    expect(
      nao.getByText(/não precisa de reunião\.\s+Nos planos, você configura os seus agentes\./),
    ).toBeInTheDocument();
    expect(nao.getByText("Assinar um plano:")).toBeInTheDocument();
  });

  it("⭐ sem agenda publicada, a página oferece o e-mail e nenhum horário", async () => {
    const { container } = await montar();
    expect(container.querySelector("iframe, .portao input")).toBeNull();
    expect(screen.getByText("Marque a reunião por e-mail")).toBeInTheDocument();
    expect(container.querySelector(".cartao-agenda a")).toHaveAttribute("href", "mailto:suporte@easyconnectcg.com.br");
  });

  it("sem a confirmação, a agenda do Google não carrega", async () => {
    const { container } = render(<CartaoDaAgenda agenda={AGENDA} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(
      screen.getByText("Marque a confirmação acima para ver os horários disponíveis."),
    ).toBeInTheDocument();
    expect(container.querySelector(".portao .longo")!.textContent).toBe(
      "Confirmo que a reunião é sobre os Agentes EasyConnect (agentes de IA sob medida) e não para suporte ou para conhecer o CRM.",
    );
    expect(container.querySelector(".portao .curto")!.textContent).toBe("Reunião sobre os Agentes EasyConnect, confirmado.");
    expect(screen.getByText("Agendamentos fora desse objetivo podem ser cancelados.")).toBeInTheDocument();
  });

  it("confirmar que a reunião é sobre os Agentes EasyConnect monta a agenda incorporada", async () => {
    const { container } = render(<CartaoDaAgenda agenda={AGENDA} />);
    fireEvent.click(screen.getByRole("checkbox"));
    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe).toHaveAttribute("src", AGENDA);
    expect(iframe).toHaveAttribute("title", "Horários disponíveis para a reunião");
    expect(container.querySelector(".cartao-agenda")).toHaveClass("confirmado");
    expect(container.querySelector("#agenda")).toHaveClass("on");

    // desmarcar esconde a agenda sem desmontar o <iframe>
    fireEvent.click(screen.getByRole("checkbox"));
    expect(container.querySelector("#agenda")).not.toHaveClass("on");
    expect(container.querySelector("iframe")).not.toBeNull();
  });
});

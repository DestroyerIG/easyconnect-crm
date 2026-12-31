/**
 * A FICHA AO LADO DA CONVERSA EM TRÊS PARTES (Negócio, Cliente, A seguir), do
 * protótipo aprovado. O alvo é CASCA e ORDEM, e nenhum bloco se perde:
 *
 *   1. três partes, todas montadas e só uma à vista;
 *   2. todo módulo do catálogo aparece uma vez, a carteira dentro de Contato;
 *   3. mover o negócio usa o caminho de sempre (`/api/v1/leads/bulk`);
 *   4. recolher uma seção esconde só o corpo dela, e a escolha fica lembrada.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { CHAVE_DAS_SECOES_FECHADAS } from "@/components/inbox/SecaoDoPainel";
import { MODULOS_DA_LATERAL } from "@/lib/inbox/modulos-da-lateral";

const ORG = "00000000-0000-4000-8000-0000000005aa";
const CONTATO = "c0000000-0000-4000-8000-000000000001";
const CONVERSA = "cv-1";
const MARIA = "d0000000-0000-4000-8000-00000000000a";

const h = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));

vi.mock("@/components/inbox/TarefasDaDemanda", () => ({ TarefasDaDemanda: () => null }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: { id: "u-eu", support: null, is_platform_admin: false },
    activeOrg: { orgId: ORG, name: "Org", role: "manager", currency: "BRL" },
  }),
  usePermission: () => true,
}));
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    get: (...args: unknown[]) => h.get(...args),
    post: (...args: unknown[]) => h.post(...args),
    patch: (...args: unknown[]) => h.patch(...args),
  },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/inbox",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock("@/hooks/pipelines/useDefaultPipeline", () => ({
  useDefaultPipeline: () => ({ data: null, isError: false, isLoading: false }),
}));
vi.mock("@/hooks/inbox/useConversationTags", () => ({
  useUpdateConversationTags: () => ({ mutate: vi.fn(), isPending: false }),
  useConversationTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/hooks/contacts/useContactTagVocabulary", () => ({ useContactTagVocabulary: () => ({ data: [] }) }));
vi.mock("@/hooks/contacts/useUpdateContact", () => ({ useUpdateContact: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock("@/components/contacts/RoteirosDoContato", () => ({ RoteirosDoContato: () => null }));

// O `Select` do Radix pede estas APIs do navegador, que o jsdom não implementa.
window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
window.HTMLElement.prototype.setPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();

import { CRMSidePanel } from "./CRMSidePanel";

const conversa = {
  id: CONVERSA,
  organization_id: ORG,
  contact_id: CONTATO,
  status: "open",
  tags: [],
  assigned_to_user_id: null,
  bot_silenced_until: null,
  service_revision: 1,
  current_demanda_id: null,
  channel_sessions: null,
  contacts: {
    id: CONTATO,
    display_name: "Fulana de Tal",
    name: null,
    phone_number: "5511999887766",
    tags: [],
    is_anonymized: false,
  },
} as unknown as ConversationWithContact;

/** Um negócio em aberto: sem ele não há cartão em destaque nem "Vendas". */
const NEGOCIO = {
  id: "l-1",
  title: "Empreendimento Aurora",
  status: "open",
  value_cents: 250000,
  currency: "BRL",
  updated_at: "2026-12-01T12:00:00Z",
  pipeline_id: "p-1",
  stage_id: "s-1",
  custom_fields: {},
  field_defs: [],
  funil_nome: "Vendas",
  etapa_nome: "Proposta",
  etapas_do_funil: [
    { id: "s-1", name: "Proposta", is_won: false, is_lost: false },
    { id: "s-2", name: "Fechamento", is_won: false, is_lost: false },
  ],
};

const RESUMO = {
  data: {
    leads: [NEGOCIO],
    orders: [],
    activities: [],
    demandas: [],
    fatos: [],
    historico: [],
    recusa_de_ofertas: null,
  },
};

beforeEach(() => {
  window.localStorage.clear();
  h.get.mockReset();
  h.post.mockReset();
  h.patch.mockReset();
  h.get.mockImplementation(async (url?: string) => {
    const bruto = String(url ?? "");
    if (bruto.includes("/carteira")) {
      return { data: { contact_id: CONTATO, dono_user_id: MARIA, qualificado: true, pode_alterar: true } };
    }
    if (bruto.includes("team/assignable")) {
      return { data: [{ user_id: MARIA, role: "agent", full_name: "Maria Vendas" }] };
    }
    if (bruto.includes("crm-summary")) return RESUMO;
    return { data: [] };
  });
  h.post.mockResolvedValue({ data: { updated_count: 1 } });
});

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CRMSidePanel conversation={conversa} />
    </QueryClientProvider>,
  );
}

const abrirParte = (nome: string) => userEvent.setup().click(screen.getByRole("tab", { name: nome }));

describe("ficha ao lado da conversa — as três partes", () => {
  it("abre em Negócio, com as três montadas e só uma à vista", async () => {
    montar();
    await screen.findByTestId("inbox-negocio-em-destaque");
    expect(screen.getAllByRole("tab").map((a) => a.textContent)).toEqual(["Negócio", "Cliente", "A seguir"]);
    expect(screen.getByRole("tab", { name: "Negócio" })).toHaveAttribute("aria-selected", "true");
    expect(document.querySelectorAll('[role="tabpanel"]')).toHaveLength(3);
    expect(document.querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(1);
  });

  it("as setas do teclado andam entre as partes", async () => {
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("tab", { name: "Negócio" }));
    await u.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Cliente" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Cliente" })).toHaveFocus();
    await u.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "A seguir" })).toHaveAttribute("aria-selected", "true");
  });

  it("nenhum módulo do catálogo se perde: cada um aparece uma vez", async () => {
    montar();
    await screen.findByTestId("inbox-topo-do-contato");
    for (const id of MODULOS_DA_LATERAL) {
      const elementos = Array.from(document.querySelectorAll(`[data-modulo="${id}"]`));
      expect(elementos.length, `o módulo "${id}" sumiu da ficha`).toBe(1);
    }
  });

  it("Cliente: nome, telefone e a carteira dentro de Contato, com o seletor atrás do Trocar", async () => {
    montar();
    await abrirParte("Cliente");
    const topo = await screen.findByTestId("inbox-topo-do-contato");
    expect(within(topo).getByRole("heading", { name: "Fulana de Tal" })).toBeInTheDocument();
    const contato = await screen.findByTestId("inbox-contato");
    expect(within(contato).getByText(phoneForDisplay("5511999887766"))).toBeInTheDocument();
    const carteira = within(contato).getByTestId("inbox-bloco-carteira");
    await waitFor(() => expect(within(carteira).getByTestId("carteira-seletor")).toBeInTheDocument());
    expect(carteira.dataset.trocando).toBe("nao");
    await userEvent.setup().click(within(carteira).getByRole("button", { name: "Trocar" }));
    expect(carteira.dataset.trocando).toBe("sim");
    expect(within(carteira).getByRole("button", { name: "Cancelar" })).toHaveAttribute("aria-expanded", "true");
  });

  it("Negócio: título, etapas e o Mover pelo caminho de sempre", async () => {
    montar();
    const destaque = await screen.findByTestId("inbox-negocio-em-destaque");
    expect(within(destaque).getByText("Empreendimento Aurora")).toBeInTheDocument();
    expect(within(destaque).getByTestId("inbox-barra-de-etapas")).toHaveTextContent("Proposta");

    const u = userEvent.setup();
    await u.click(within(destaque).getByTestId("inbox-mover-negocio"));
    const seletor = await screen.findByTestId("inbox-etapa-do-negocio");
    await u.click(within(seletor).getByRole("combobox", { name: "Mover para" }));
    await u.click(await screen.findByRole("option", { name: "Fechamento" }));
    await waitFor(() =>
      expect(h.post).toHaveBeenCalledWith("/api/v1/leads/bulk", {
        action: "move",
        lead_ids: ["l-1"],
        params: { stage_id: "s-2" },
      }),
    );
  });

  it("recolher uma seção esconde só o corpo dela, sem desmontar, e a escolha fica lembrada", async () => {
    const tela = montar();
    await abrirParte("Cliente");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: "O que a IA já sabe", expanded: true }));
    const recolhido = screen.getByRole("button", { name: "O que a IA já sabe", expanded: false });
    expect(document.getElementById(recolhido.getAttribute("aria-controls")!)!).toHaveAttribute("hidden");
    expect(screen.getByTestId("inbox-memoria")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Etiquetas da conversa", expanded: true })).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(CHAVE_DAS_SECOES_FECHADAS) ?? "[]")).toContain("memoria");

    tela.unmount();
    montar();
    await abrirParte("Cliente");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "O que a IA já sabe", expanded: false })).toBeInTheDocument(),
    );
  });
});

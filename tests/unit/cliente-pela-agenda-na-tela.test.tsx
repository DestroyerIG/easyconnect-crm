/**
 * COM A REGRA DESLIGADA, A TELA NÃO FALA DE CLIENTE.
 *
 * `contacts.first_service_at` só é mantida enquanto a organização tem
 * "Clientes pela agenda" ligada (migration 0262). Desligada, a coluna fica
 * congelada no que era — e um selo "Cliente", uma linha "Cliente desde" ou um
 * botão "Funil de clientes" mostrados a partir dela falariam de uma regra que
 * não roda. Cada consumidor lê a regra por `ActiveOrg.cliente_pela_agenda`, que
 * o layout monta; esta suíte prova os dois estados em cada um.
 */
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ContactDetailClient } from "@/app/app/contacts/[id]/_client";
import { ContactsListClient } from "@/app/app/contacts/_client";
import { ContactsTable } from "@/components/contacts/ContactsTable";
import { FunisClient } from "@/app/app/kanban/_client";
import type { Contact } from "@/lib/types/contacts";

let ligada = false;
const ORG = { orgId: "org-1", name: "Clínica", role: "admin", cliente_pela_agenda: false };
const USER = { id: "u-1", is_platform_admin: false, support: null };

// O "Configurar" da casca lê a sessão; aqui não é o assunto.
vi.mock("@/components/shell/BotaoConfigurarDaArea", () => ({ BotaoConfigurarDaArea: () => null }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useActiveOrg: () => ({ ...ORG, cliente_pela_agenda: ligada }),
  usePermission: () => true,
  useUser: () => USER,
  useAuth: () => ({ user: USER, activeOrg: { ...ORG, cliente_pela_agenda: ligada } }),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/hooks/contacts/useContact", () => ({
  useContact: () => ({ isLoading: false, isError: false, data: { data: CONTATO }, refetch: vi.fn() }),
}));
vi.mock("@/hooks/pipelines/useDefaultPipeline", () => ({ useDefaultPipeline: () => ({ data: null }) }));
vi.mock("@/components/contacts/TimelineView", () => ({ TimelineView: () => null }));
vi.mock("@/components/contacts/EditContactDialog", () => ({ EditContactDialog: () => null }));
vi.mock("@/components/contacts/AnonymizeDialog", () => ({ AnonymizeDialog: () => null }));
vi.mock("@/components/contacts/PropostasDeDado", () => ({ PropostasDeDado: () => null }));
vi.mock("@/components/kanban/ConversaNoDossie", () => ({ ConversaNoDossie: () => null }));
vi.mock("@/components/voice/DialButton", () => ({ DialButton: () => null }));
vi.mock("@/hooks/contacts/useContactList", () => ({
  useContactList: () => ({
    isLoading: false,
    isError: false,
    // Nenhum contato carregado tem etiqueta: a única opção possível é a fixa.
    data: { pages: [{ data: [{ ...CONTATO, tags: [] }] }] },
    hasNextPage: false,
  }),
}));
vi.mock("@/components/contacts/NewContactDialog", () => ({ NewContactDialog: () => null }));
vi.mock("@/components/contacts/ImportContactsDialog", () => ({ ImportContactsDialog: () => null }));
vi.mock("@/hooks/pipelines/usePipelines", () => ({
  useCriarFunil: () => ({ isPending: false, mutate: vi.fn() }),
  useEditarFunil: () => ({ isPending: false, mutate: vi.fn() }),
  useArquivarFunil: () => ({ isPending: false, mutate: vi.fn() }),
  // #4802 (item 3) — `_client` monta `TransferirNegocios`, que lê estes três.
  useNegociosDoFunil: () => ({ negocios: 0, carregando: false, erro: null }),
  useEtapasDoFunil: () => ({ etapas: [], carregando: false }),
  useMoverNegociosDoFunil: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/app/app/kanban/_components/ImportarLeads", () => ({ ImportarLeads: () => null }));

const CONTATO = {
  id: "c-1",
  organization_id: "org-1",
  name: "Joana Prado",
  display_name: "Joana",
  email: null,
  email_normalized: null,
  phone_number: null,
  cpf_available: false,
  birthdate: null,
  is_blocked: false,
  is_personal: false,
  blocked_reason: null,
  is_anonymized: false,
  anonymized_at: null,
  is_merged_into: null,
  merged_at: null,
  consent: {},
  tags: [],
  source: "whatsapp",
  source_metadata: {},
  custom_fields: {},
  created_at: "2026-01-01T10:00:00.000Z",
  updated_at: "2026-01-01T10:00:00.000Z",
  last_activity_at: null,
  first_service_at: "2025-03-12T14:00:00.000Z",
  ai_opt_out: false,
} satisfies Contact;

function comQuery(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  ligada = false;
});

describe("selo 'Cliente' na lista de contatos", () => {
  it("desligada: contato com data congelada NÃO ganha selo", () => {
    render(comQuery(<ContactsTable contacts={[CONTATO]} />));
    expect(screen.queryByText("Cliente")).toBeNull();
  });

  it("ligada: o mesmo contato ganha selo", () => {
    ligada = true;
    render(comQuery(<ContactsTable contacts={[CONTATO]} />));
    expect(screen.getByText("Cliente")).toBeInTheDocument();
  });
});

describe("'Cliente desde' na ficha do contato", () => {

  it("desligada: a frase diz desde quando é contato", () => {
    render(comQuery(<ContactDetailClient contactId="c-1" />));
    // Controle de vacuidade: a ficha renderizou, então a ausência abaixo é de verdade.
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Joana");
    expect(screen.getByTestId("ficha-subtitulo")).toHaveTextContent("Contato desde 1 de janeiro");
    expect(screen.queryByText(/Cliente desde/)).toBeNull();
  });

  it("ligada: a frase traz a data do primeiro atendimento", () => {
    ligada = true;
    render(comQuery(<ContactDetailClient contactId="c-1" />));
    expect(screen.getByTestId("ficha-subtitulo")).toHaveTextContent("Cliente desde 12 de março de 2025");
  });
});

describe("nome do perfil do WhatsApp na ficha do contato", () => {
  it("identifica o campo sem expor o rótulo técnico em inglês", () => {
    render(comQuery(<ContactDetailClient contactId="c-1" abaInicial="dados" />));
    expect(screen.getByText("Nome no WhatsApp")).toBeInTheDocument();
    expect(screen.queryByText("Display name")).toBeNull();
  });
});

describe("etiqueta fixa 'cliente' no filtro de etiquetas", () => {

  const etiquetaDeCliente = async () => {
    await userEvent.click(screen.getByTestId("mais-filtros-de-contatos"));
    return screen.queryByRole("button", { name: "cliente" });
  };

  it("desligada: sem etiquetas carregadas, não há etiqueta para filtrar", async () => {
    render(comQuery(<ContactsListClient />));
    expect(await etiquetaDeCliente()).toBeNull();
  });

  it("ligada: 'cliente' está sempre lá", async () => {
    ligada = true;
    render(comQuery(<ContactsListClient />));
    expect(await etiquetaDeCliente()).not.toBeNull();
  });
});

describe("funil de clientes na tela de Funis", () => {

  const FUNIS = [
    { id: "f1", name: "Entrada", slug: "entrada", description: null, position: 1, is_default: true, is_client_pipeline: false },
    { id: "f2", name: "Clientes", slug: "clientes", description: null, position: 2, is_default: false, is_client_pipeline: true },
  ];

  it("desligada: sem botão, sem selo 'Clientes', e o rodapé aponta onde ligar", async () => {
    render(comQuery(<FunisClient funis={FUNIS} arquivados={[]} podeGerenciar podeImportar />));
    // As ações da linha moram no ⋯ (fidelidade ao protótipo).
    await userEvent.click(screen.getByTestId("acoes-f1"));
    expect(screen.queryByTestId("clientes-f1")).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByTestId("clientes-f2")).toBeNull();
    // "Clientes" é também o NOME do funil f2: o selo é o SEGUNDO texto igual.
    expect(screen.getAllByText("Clientes")).toHaveLength(1);
    expect(screen.getByTestId("funis-rodape-clientes")).toHaveTextContent(
      "Para separar quem já é cliente, ligue “Clientes pela agenda” em Configurações › Tipos de agendamento.",
    );
    expect(screen.getByTestId("funis-rodape-ligar")).toHaveAttribute("href", "/app/settings/tenant/agenda");
  });

  it("ligada: botão em cada funil, selo no marcado, e o rodapé do roteamento", async () => {
    ligada = true;
    render(comQuery(<FunisClient funis={FUNIS} arquivados={[]} podeGerenciar podeImportar />));
    await userEvent.click(screen.getByTestId("acoes-f1"));
    expect(screen.getByTestId("clientes-f1")).toHaveTextContent("Funil de clientes");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByTestId("acoes-f2"));
    expect(screen.getByTestId("clientes-f2")).toHaveTextContent("Deixar de ser funil de clientes");
    await userEvent.keyboard("{Escape}");
    expect(screen.getAllByText("Clientes")).toHaveLength(2);
    expect(screen.getByTestId("funis-rodape-clientes")).toHaveTextContent(
      "Quem já tem atendimento marcado entra pelo funil de clientes.",
    );
  });
});

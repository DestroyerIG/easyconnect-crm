/**
 * A escolha de vários contatos segue o MESMO portão da barra de
 * lote (#2484, F3). Medido na prova pela tela do #2913: o viewer via 25 caixas
 * de linha e o "selecionar todas", marcava, e nenhuma barra aparecia — um
 * controle que não leva a nada.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ContactsListClient } from "@/app/app/contacts/_client";
import type { ContactListFilters } from "@/hooks/contacts/useContactList";
import type { Contact } from "@/lib/types/contacts";

let podeEditar = true;
let clientePelaAgenda = false;
let duasPaginas = false;

vi.mock("@/hooks/auth/AuthProvider", () => ({
  useActiveOrg: () => ({ orgId: "org-1", role: "viewer", cliente_pela_agenda: clientePelaAgenda }),
  useUser: () => ({ id: "u-1" }),
  usePermission: () => podeEditar,
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/components/channels/SeletorDeCanalParaConversa", () => ({
  useConversaNovaComEscolhaDeCanal: () => ({
    iniciarConversa: vi.fn(),
    abrindo: false,
    seletor: null,
  }),
}));
vi.mock("@/components/contacts/EditContactDialog", () => ({ EditContactDialog: () => null }));
vi.mock("@/components/contacts/NewContactDialog", () => ({ NewContactDialog: () => null }));
vi.mock("@/hooks/contacts/useResumoDosContatos", () => ({ useResumoDosContatos: () => ({ data: undefined }) }));
vi.mock("@/hooks/contacts/useContactDuplicates", () => ({
  useContactDuplicates: () => ({ data: undefined }),
}));

const CONTATO = {
  id: "c-1",
  organization_id: "org-1",
  name: "Joana Prado",
  display_name: null,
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
  source: "manual",
  source_metadata: {},
  custom_fields: {},
  created_at: "2026-01-01T10:00:00.000Z",
  updated_at: "2026-01-01T10:00:00.000Z",
  last_activity_at: null,
  first_service_at: null,
  ai_opt_out: false,
} satisfies Contact;

vi.mock("@/hooks/contacts/useContactList", () => ({
  useContactList: ({ tag, tagMode, source }: ContactListFilters) => {
    const selected = typeof tag === "string" ? [tag] : (tag ?? []);
    const contacts = [
      { ...CONTATO, tags: ["blue"] },
      { ...CONTATO, id: "c-2", name: "Rui Lima", source: "whatsapp", tags: ["green"] },
    ].filter((contact) =>
      (!source || contact.source === source) &&
      (tagMode === "ou"
        ? selected.some((name) => contact.tags.includes(name))
        : selected.every((name) => contact.tags.includes(name))),
    );
    return {
      isLoading: false,
      isError: false,
      data: {
        pages: [
          { data: contacts },
          ...(duasPaginas
            ? [{ data: [{ ...CONTATO, id: "c-3", name: "Ana Silva", tags: [] as string[] }] }]
            : []),
        ],
      },
      hasNextPage: false,
    };
  },
}));

function renderLista() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <ContactsListClient />
    </QueryClientProvider>,
  );
}

const caixas = () => screen.queryAllByRole("checkbox", { name: /^Selecionar/ });

beforeEach(() => {
  podeEditar = true;
  clientePelaAgenda = false;
  duasPaginas = false;
});

const escolherVarios = () => userEvent.click(screen.getByRole("button", { name: "Selecionar vários" }));
const marcarTodos = () => userEvent.click(screen.getByRole("button", { name: "Marcar todos desta página" }));
const marcadas = () => caixas().filter((c) => c.getAttribute("aria-checked") === "true");
const abrirFiltros = () => userEvent.click(screen.getByTestId("mais-filtros-de-contatos"));

describe("vários contatos de uma vez", () => {
  it("a lista comum não tem caixas; 'Selecionar vários' traz uma por linha", async () => {
    renderLista();
    expect(caixas()).toHaveLength(0);
    await escolherVarios();
    expect(caixas()).toHaveLength(2);
  });

  it("sem contact.update (viewer), a porta para escolher vários não existe", () => {
    podeEditar = false;
    renderLista();
    expect(screen.getByText("Joana Prado")).toBeInTheDocument();
    expect(screen.queryByTestId("selecionar-varios")).toBeNull();
  });

  it("mantém os contatos marcados ao trocar de página e marca só os visíveis", async () => {
    duasPaginas = true;
    renderLista();
    await escolherVarios();
    await marcarTodos();
    expect(marcadas()).toHaveLength(2);
    expect(screen.getByText("2 selecionados")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    expect(screen.queryByText("Joana Prado")).toBeNull();
    expect(screen.getByText("Ana Silva")).toBeInTheDocument();
    expect(screen.getByText("2 selecionados")).toBeInTheDocument();
    await marcarTodos();
    expect(screen.getByText("3 selecionados")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Página anterior" }));
    expect(marcadas()).toHaveLength(2);
    expect(screen.getByText("3 selecionados")).toBeInTheDocument();
  });

  it("voltar para a lista esquece o que estava marcado", async () => {
    renderLista();
    await escolherVarios();
    await marcarTodos();
    await userEvent.click(screen.getByRole("button", { name: "Contatos" }));
    await escolherVarios();
    expect(marcadas()).toHaveLength(0);
  });
});

it("combina etiquetas que ninguém tem juntas e troca de todas para qualquer uma", async () => {
  renderLista();
  await abrirFiltros();
  await userEvent.click(screen.getByRole("button", { name: "blue" }));
  expect(screen.queryByText("Rui Lima")).toBeNull();
  // Com "blue" ligada a página só traz a Joana; "green" continua na lista de opções.
  await userEvent.click(screen.getByRole("button", { name: "green" }));
  expect(screen.queryByText("Joana Prado")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Qualquer uma" }));
  expect(screen.getByText("Joana Prado")).toBeInTheDocument();
  expect(screen.getByText("Rui Lima")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
  await userEvent.selectOptions(screen.getByLabelText("De onde veio"), "manual");
  expect(screen.queryByText("Rui Lima")).toBeNull();
  expect(screen.queryByRole("button", { name: "green" })).toBeNull();
});

it("a etiqueta automática de cliente só é oferecida com a regra ligada", async () => {
  clientePelaAgenda = true;
  renderLista();
  await abrirFiltros();
  expect(screen.getByRole("button", { name: "cliente" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "blue" }));
  clientePelaAgenda = false;
  await userEvent.click(screen.getByRole("button", { name: "green" }));
  expect(screen.queryByRole("button", { name: "cliente" })).toBeNull();
});

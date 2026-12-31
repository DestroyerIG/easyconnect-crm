import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ContactsTable } from "./ContactsTable";
import { apiClient } from "@/lib/api/client";
import { camposPorEscopoDosFunis } from "@/lib/leads/campos-do-funil";
import type { Contact } from "@/lib/types/contacts";

// Issue #2715 — a linha ganha o atalho de edição: presença e ordem dos ícones,
// e abertura do MESMO diálogo da ficha (EditContactDialog) pré-preenchido.

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  // `orgId` existe para os hooks de leitura da organização (vocabulário e, desde
  // a #4929, as definições de campo do contato) rodarem como na tela.
  useActiveOrg: () => ({
    country: "BR",
    orgId: "00000000-0000-4000-8000-000000000002",
    cliente_pela_agenda: false,
  }),
  useAuth: () => ({ user: { id: "u-1" }, activeOrg: null }),
  useUser: () => ({ id: "u-1" }),
  usePermission: () => true,
}));
vi.mock("@/components/channels/SeletorDeCanalParaConversa", () => ({
  useConversaNovaComEscolhaDeCanal: () => ({
    iniciarConversa: vi.fn(),
    abrindo: false,
    seletor: null,
  }),
}));
vi.mock("@/hooks/contacts/useDeleteContact", () => ({
  useDeleteContact: () => ({ mutateAsync: vi.fn(), isPending: false }),
  mensagemDeBloqueioPorVinculo: vi.fn(() => null),
  destinoDoBloqueio: vi.fn(() => ({ href: "/app/agenda", rotulo: "Abrir Agenda" })),
}));
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    get: vi.fn().mockResolvedValue({ vinculos: 0, agendamentos: 0 }),
    patch: vi.fn().mockResolvedValue({}),
    post: vi.fn().mockResolvedValue({}),
    delete: vi.fn().mockResolvedValue({}),
  },
}));

const contato: Contact = {
  id: "00000000-0000-4000-8000-000000000001",
  organization_id: "00000000-0000-4000-8000-000000000002",
  name: "Web Speed",
  display_name: null,
  email: null,
  email_normalized: null,
  phone_number: "+5519936197571",
  cpf_available: false,
  birthdate: null,
  is_blocked: false,
  blocked_reason: null,
  is_personal: false,
  ai_opt_out: false,
  is_anonymized: false,
  anonymized_at: null,
  is_merged_into: null,
  merged_at: null,
  consent: {},
  tags: ["cliente"],
  source: "manual",
  source_metadata: {},
  custom_fields: {},
  created_at: "2026-10-01T12:00:00.000Z",
  updated_at: "2026-10-01T12:00:00.000Z",
  last_activity_at: "2026-10-10T19:00:00.000Z",
  first_service_at: null,
};

function renderTabela(contacts: Contact[] = [contato]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ContactsTable contacts={contacts} />
    </QueryClientProvider>,
  );
}

/** Fidelidade: Editar/Excluir moram no "⋯" da linha (protótipo). */
async function abrirEditar(user: ReturnType<typeof userEvent.setup>, nome = "Web Speed") {
  await user.click(screen.getByRole("button", { name: `Ações de ${nome}` }));
  await user.click(await screen.findByRole("menuitem", { name: `Editar contato ${nome}` }));
}

function linhaDoContato() {
  const nome = screen.getByText("Web Speed");
  return nome.closest("tr") as HTMLElement;
}

describe("ContactsTable — atalho de edição na linha (issue #2715)", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it("a linha tem o \"⋯\" com Conversa, Editar e Excluir, nomeando o contato", async () => {
    const user = userEvent.setup();
    renderTabela();
    const botoes = within(linhaDoContato()).getAllByRole("button");
    const rotulos = botoes.map((b) => b.getAttribute("aria-label"));
    expect(rotulos).toEqual(["Ações de Web Speed"]);
    await user.click(botoes[0]!);
    const itens = (await screen.findAllByRole("menuitem")).map((b) => b.getAttribute("aria-label"));
    expect(itens).toEqual(["Iniciar conversa com Web Speed", "Editar contato Web Speed", "Excluir contato Web Speed"]);
  });

  it("abre o EditContactDialog pré-preenchido com a linha", async () => {
    const user = userEvent.setup();
    renderTabela();
    await abrirEditar(user);
    // O mesmo diálogo da ficha: título e campo de nome já com o valor da linha.
    expect(await screen.findByRole("dialog", { name: "Editar contato" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Web Speed")).toBeInTheDocument();
  });

  it("fechar zera o state e o lápis reabre de novo", async () => {
    const user = userEvent.setup();
    renderTabela();
    await abrirEditar(user);
    await screen.findByRole("dialog", { name: "Editar contato" });
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Editar contato" })).not.toBeInTheDocument(),
    );
    await abrirEditar(user);
    expect(await screen.findByRole("dialog", { name: "Editar contato" })).toBeInTheDocument();
  });

  it("contato anonimizado não ganha o Editar, como na ficha; a linha comum segue tendo", async () => {
    const user = userEvent.setup();
    const anonimizado: Contact = {
      ...contato,
      id: "00000000-0000-4000-8000-000000000003",
      name: "Cliente Anonimizado #7",
      phone_number: null,
      is_anonymized: true,
      anonymized_at: "2026-10-02T12:00:00.000Z",
    };
    renderTabela([contato, anonimizado]);
    await user.click(screen.getByRole("button", { name: "Ações de Cliente Anonimizado #7" }));
    expect(await screen.findByRole("menuitem", { name: /Excluir contato/ })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Editar contato/ })).toBeNull();
    await user.keyboard("{Escape}");
    await abrirEditar(user);
    expect(await screen.findByRole("dialog", { name: "Editar contato" })).toBeInTheDocument();
  });
});

// Issue #4929 — o lápis da lista abria o MESMO `EditContactDialog` da ficha, mas
// SEM `customFieldDefs`: quem editava pela lista não via os campos personalizados
// do contato, e quem abria a ficha via. A lista não tem funil único, então a
// definição é a união dos campos de escopo `contato` de TODOS os funis — a mesma
// que o PATCH valida —, uma chamada só.
describe("ContactsTable — campos personalizados no lápis (issue #4929)", () => {
  const funilVendas = {
    fields: [
      { key: "codigo_parceiro", label: "Código do parceiro", type: "text", escopo: "contato" },
      { key: "valor_da_venda", label: "Valor da venda", type: "currency" },
    ],
  };
  const funilSuporte = {
    fields: [
      { key: "aniversario", label: "Aniversário do cliente", type: "date", escopo: "contato" },
      { key: "sla_do_chamado", label: "SLA do chamado", type: "number" },
    ],
  };

  // A rota responde o que o SERVIDOR responde: o recorte de escopo e a união por
  // chave rodam pela função de produção, não por uma lista escrita à mão aqui.
  function responderComoOServidor() {
    const definicoes = camposPorEscopoDosFunis([funilVendas, funilSuporte], "contato");
    vi.mocked(apiClient.get).mockImplementation(async (url: string) =>
      url === "/api/v1/contacts/campos-de-contato" ? { data: { definicoes } } : { data: [] },
    );
  }

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it("o campo personalizado do contato APARECE ao abrir pelo lápis, como na ficha", async () => {
    responderComoOServidor();
    const user = userEvent.setup();
    renderTabela();
    await abrirEditar(user);

    expect(await screen.findByText("Código do parceiro")).toBeInTheDocument();
    // Os dois funis entram: o campo que só o segundo declara também aparece.
    expect(screen.getByText("Aniversário do cliente")).toBeInTheDocument();
  });

  it("campo de escopo `negocio` NÃO aparece no diálogo de contato", async () => {
    responderComoOServidor();
    const user = userEvent.setup();
    renderTabela();
    await abrirEditar(user);

    await screen.findByText("Código do parceiro");
    expect(screen.queryByText("Valor da venda")).toBeNull();
    expect(screen.queryByText("SLA do chamado")).toBeNull();
  });

  it("sem definição do contato a seção não nasce — o diálogo abre como antes", async () => {
    // Organização sem campo de contato declarado: a rota responde lista vazia.
    vi.mocked(apiClient.get).mockImplementation(async (url: string) =>
      url === "/api/v1/contacts/campos-de-contato"
        ? { data: { definicoes: [] } }
        : { data: [] },
    );
    const user = userEvent.setup();
    renderTabela();
    await abrirEditar(user);

    expect(await screen.findByRole("dialog", { name: "Editar contato" })).toBeInTheDocument();
    expect(screen.queryByText("Código do parceiro")).toBeNull();
  });
});

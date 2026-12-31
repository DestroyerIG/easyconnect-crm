/**
 * A FICHA MOSTRA OS TELEFONES EXTRAS (Spec 31, B1, item 3; tela de B2, item 7).
 *
 * O cartão "Telefones" da aba Dados lista o principal e cada extra com tipo,
 * WhatsApp, rótulo e, quando veio de uma junção de fichas, a origem. Quem tem
 * papel `agent` ou acima toca no número para editar; quem só lê, não.
 *
 * Mesmo molde de `ficha-mostra-a-origem-da-campanha.test.tsx`: a ficha renderiza
 * com um contato controlado pelo teste, e o controle de vacuidade garante que o
 * título apareceu antes de se afirmar a ausência de qualquer coisa.
 *
 * ─── SABOTAGEM (o que faz este arquivo ficar vermelho) ─────────────────────
 * - Tirar os extras de `TelefonesDaFicha`: o caso
 *   "mostra o extra" cai.
 * - Trocar o rótulo de origem `fusao` por nada: o caso "veio da junção" cai.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ContactDetailClient } from "@/app/app/contacts/[id]/_client";
import type { Contact } from "@/lib/types/contacts";

const ORG = { orgId: "org-1", name: "Loja", role: "admin", cliente_pela_agenda: false };
const USER = { id: "u-1", is_platform_admin: false, support: null };

vi.mock("@/hooks/auth/AuthProvider", () => ({
  useActiveOrg: () => ORG,
  useAuth: () => ({ user: USER, activeOrg: ORG }),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/hooks/contacts/useContact", () => ({
  useContact: () => ({
    isLoading: false,
    isError: false,
    data: { data: contato },
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/pipelines/useDefaultPipeline", () => ({
  useDefaultPipeline: () => ({ data: null }),
}));
vi.mock("@/components/contacts/TimelineView", () => ({ TimelineView: () => null }));
vi.mock("@/components/contacts/EditContactDialog", () => ({ EditContactDialog: () => null }));
vi.mock("@/components/contacts/AnonymizeDialog", () => ({ AnonymizeDialog: () => null }));
vi.mock("@/components/contacts/PropostasDeDado", () => ({ PropostasDeDado: () => null }));
vi.mock("@/components/kanban/ConversaNoDossie", () => ({ ConversaNoDossie: () => null }));
vi.mock("@/components/voice/DialButton", () => ({ DialButton: () => null }));

const BASE = {
  id: "c-1",
  organization_id: "org-1",
  name: "Joana Prado",
  display_name: "Joana",
  email: null,
  email_normalized: null,
  phone_number: "+5511999998888",
  phone_type: "celular",
  phone_whatsapp: "sim",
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
  first_service_at: null,
  ai_opt_out: false,
} satisfies Contact;

let contato: Contact = BASE;

function abrirFicha(extra: Partial<Contact>) {
  contato = { ...BASE, ...extra };
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const comQuery = (ui: ReactNode) => <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
  render(comQuery(<ContactDetailClient contactId="c-1" abaInicial="dados" />));
  // Controle de vacuidade: a ficha renderizou.
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Joana");
}

/** Só os dígitos do texto: o formato de exibição do número não é o que este teste prova. */
function digitosDoTextoDe(elemento: HTMLElement): string {
  return (elemento.textContent ?? "").replace(/\D/g, "");
}

/** O cartão "Telefones" (protótipo `#/contatos/c1`). */
const cartao = () => screen.getByTestId("telefones-da-ficha");

/** Abre a janela do telefone da linha pedida (`principal` ou o id do extra). */
function abrirTelefone(chave: string): HTMLElement {
  fireEvent.click(within(screen.getByTestId(`telefone-${chave}`)).getByRole("button"));
  return screen.getByRole("dialog");
}

describe("a ficha do contato mostra os telefones extras", () => {
  it("com extra: o cartão Telefones lista o principal e o extra, com tipo, WhatsApp, rótulo e origem", () => {
    abrirFicha({
      additional_phones: [
        {
          id: "extra-1",
          phone_number: "+5521977776666",
          type: "celular",
          whatsapp: "nao_sei",
          label: "Trabalho",
          origin: "fusao",
          created_at: "2026-10-02T10:00:00.000Z",
        },
      ],
    });

    const bloco = cartao();
    expect(digitosDoTextoDe(bloco)).toContain("11999998888");
    expect(digitosDoTextoDe(bloco)).toContain("21977776666");
    expect(bloco).toHaveTextContent("Principal");
    expect(bloco).toHaveTextContent("Trabalho");
    expect(bloco).toHaveTextContent("WhatsApp: não sabemos");
    expect(bloco).toHaveTextContent("Veio da junção de fichas");
  });

  it("o rótulo do extra promovido aparece no principal (#4242, item 2)", () => {
    // "Tornar principal" leva o rótulo do extra para a ficha; sem a coluna
    // `phone_label` ele sumia, porque o principal não tinha onde guardá-lo.
    abrirFicha({ phone_label: "Casa", additional_phones: [] });

    // Sabotagem: deixar de renderizar `contato.phone_label` faz este caso cair.
    expect(cartao()).toHaveTextContent("Casa");
  });

  it("sem extra: o número aparece com o tipo, no cartão", () => {
    abrirFicha({ additional_phones: [] });

    expect(digitosDoTextoDe(cartao())).toContain("11999998888");
    expect(cartao()).toHaveTextContent("Celular");
  });
});

describe("a ficha editável por papel (Spec 31, B2, item 7)", () => {
  const extraBase = {
    id: "ex-1",
    phone_number: "+5521977776666",
    type: "celular" as const,
    whatsapp: "nao_sei" as const,
    label: "Trabalho",
    origin: "manual" as const,
    created_at: "2026-10-02T10:00:00.000Z",
  };
  const papelOriginal = ORG.role;

  afterEach(() => {
    ORG.role = papelOriginal;
  });

  it("agent ou acima: o extra pode virar principal e o principal não oferece isso", () => {
    ORG.role = "agent";
    abrirFicha({ additional_phones: [extraBase] });

    expect(within(cartao()).getByRole("button", { name: "Adicionar telefone" })).toBeInTheDocument();
    // Sabotagem: mostrar "Usar como principal" também no principal faz este caso cair.
    const janela = abrirTelefone("principal");
    expect(within(janela).queryByRole("switch")).toBeNull();
    fireEvent.click(within(janela).getByRole("button", { name: "Cancelar" }));
    expect(within(abrirTelefone("ex-1")).getByRole("switch", { name: /Usar como principal/ })).toBeInTheDocument();
  });

  it("remover o principal com extra existente: não oferece remover, e diz por quê", () => {
    ORG.role = "agent";
    abrirFicha({ additional_phones: [extraBase] });

    const janela = abrirTelefone("principal");
    // Sabotagem: oferecer "Remover" no principal faz este caso cair.
    expect(within(janela).queryByRole("button", { name: "Remover" })).toBeNull();
    expect(janela).toHaveTextContent("Para remover este, torne outro número principal antes.");
  });

  it("só leitura (viewer): nenhuma ação de editar aparece", () => {
    ORG.role = "viewer";
    abrirFicha({ additional_phones: [extraBase] });

    const bloco = cartao();
    // Sabotagem: deixar de checar o papel na ficha faz este caso encontrar botões.
    expect(within(bloco).queryAllByRole("button")).toHaveLength(0);
    expect(bloco).toHaveTextContent("Trabalho");
  });
});

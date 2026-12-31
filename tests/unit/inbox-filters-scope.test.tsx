/**
 * G4-02 — Inbox com escopo (acceptance 1 e 4). Prova que a visão 'Todas' é
 * ocultada para `agent` em modo own* e visível para manager/admin/viewer, e que
 * as contagens por visão são renderizadas a partir do hook RLS-scoped
 * (useConversationCounts → /api/v1/conversations/counts, client user-scoped).
 *
 * A garantia REAL de escopo (agent forçando ?filter=all não vaza) é da RLS —
 * provada em tests/invariants/gov-5b-inbox-scope-counts.test.ts (contagem sob a
 * role agent = escopo, não total da org). Aqui é a superfície de UI.
 *
 * O segundo bloco cobre o SELETOR DE NÚMERO, que ganhou comportamento quando o
 * canal excluído sumiu da listagem: o alternador some com o penúltimo número, e
 * some junto com ele o único controle capaz de desfazer um filtro que continua
 * valendo — inbox filtrado, às vezes vazio, sem nada na tela dizendo por quê.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { InboxFilters, situacoesVisiveis, type InboxFiltersValue } from "@/components/inbox/InboxFilters";
import type * as CanaisModule from "@/hooks/channels/useChannelSessions";
import type { ChannelSession } from "@/hooks/channels/useChannelSessions";
import type { ActiveOrg } from "@/lib/auth/types";

const activeOrgRef: { current: ActiveOrg | null } = { current: null };
/** `undefined` = listagem ainda carregando (ou que falhou) — não é "zero canais". */
const canaisRef: { current: ChannelSession[] | undefined } = { current: [] };

vi.mock("@/hooks/auth/AuthProvider", () => ({
  usePermission: () => true,
  useAuth: () => ({ activeOrg: activeOrgRef.current }),
}));
// Só a listagem é dublada: `channelLabel` do módulo real é o que resolve o rótulo
// de cada opção do seletor, e é parte do que está sob teste aqui.
vi.mock("@/hooks/channels/useChannelSessions", async (original) => {
  const real = await original<typeof CanaisModule>();
  return { ...real, useChannelSessions: () => ({ data: canaisRef.current }) };
});
/** `undefined` = vocabulário ainda carregando — não é "zero etiquetas". */
const tagsRef: { current: string[] | undefined } = { current: [] };
/** A OUTRA caixa: marcadores do contato. Separada para os casos da união. */
const tagsDoContatoRef: { current: string[] | undefined } = { current: [] };
vi.mock("@/hooks/inbox/useConversationTags", () => ({
  useConversationTagVocabulary: () => ({ data: tagsRef.current }),
}));
vi.mock("@/hooks/contacts/useContactTagVocabulary", () => ({
  useContactTagVocabulary: () => ({ data: tagsDoContatoRef.current }),
}));
vi.mock("@/hooks/inbox/useConversationCounts", () => ({
  useConversationCounts: () => ({ data: { unassigned: 3, mine: 2, all: 5 } }),
}));

const VALUE: InboxFiltersValue = { tab: "unassigned", search: "", onlyUnread: false };

function setOrg(role: ActiveOrg["role"], visibility_mode: ActiveOrg["visibility_mode"]) {
  activeOrgRef.current = { orgId: "org-1", name: "Org", role, visibility_mode };
}

function canal(over: Partial<ChannelSession> = {}): ChannelSession {
  return {
    id: "canal-1",
    waha_session_name: "org_1111_aaa",
    display_name: "Vendas",
    phone_number: "5511999999999",
    status: "WORKING",
    status_reason: null,
    last_health_check_at: null,
    last_status_change_at: null,
    daily_message_limit: 250,
    is_warmup_complete: null,
    created_at: "2026-08-01T00:00:00Z",
    ...over,
  };
}

const SELETOR = "Número de WhatsApp";

beforeEach(() => {
  setOrg("agent", "own_and_unassigned");
  canaisRef.current = [];
  tagsRef.current = [];
  tagsDoContatoRef.current = [];
});
afterEach(cleanup);

describe("situações do painel, por papel", () => {
  it("atendente não vê a caixa Pessoal; gestor e administrador veem", () => {
    expect(situacoesVisiveis("agent")).not.toContain("pessoal");
    expect(situacoesVisiveis("manager")).toContain("pessoal");
    expect(situacoesVisiveis("admin")).toContain("pessoal");
  });
  it("as abertas, as fechadas e as arquivadas são de todos os papéis", () => {
    for (const papel of ["viewer", "agent", "manager", "admin"] as const)
      expect(situacoesVisiveis(papel)).toEqual(expect.arrayContaining(["all", "closed", "archived"]));
  });
  it("a fita tem os quatro pedaços, com a contagem de cada um", () => {
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    for (const nome of ["Na fila", "IA", "Equipe", "Minhas"])
      expect(screen.getByRole("button", { name: new RegExp(nome + "$") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Na fila$/ })).toHaveTextContent("3");
    expect(screen.getByRole("button", { name: /Minhas$/ })).toHaveTextContent("2");
  });
});

/**
 * Os seletores da lista moram na gaveta "Filtros" (o funil ao lado da busca,
 * desenho aprovado do protótipo): abre-se a gaveta antes de procurá-los.
 */
function abrirGavetaDeFiltros(): void {
  fireEvent.click(screen.getByTestId("abrir-filtros"));
}

describe("InboxFilters — seletor de número e o filtro órfão", () => {
  it("um número só: não há o que alternar, o seletor não aparece", () => {
    setOrg("manager", "all");
    canaisRef.current = [canal()];
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    abrirGavetaDeFiltros();
    expect(screen.queryByRole("group", { name: SELETOR })).not.toBeInTheDocument();
  });

  it("dois números: o seletor aparece com os dois", () => {
    setOrg("manager", "all");
    canaisRef.current = [canal(), canal({ id: "canal-2", display_name: "Suporte" })];
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    abrirGavetaDeFiltros();
    expect(screen.getByRole("group", { name: SELETOR })).toBeInTheDocument();
  });

  /**
   * ⭐ O caso que o canal excluído criou: sobrou UM número, o filtro aponta para
   * o que sumiu. Pela regra dos "2+" o seletor sumiria levando junto o único
   * jeito de voltar para "Todos os números" — e o inbox seguiria filtrado,
   * possivelmente vazio, sem nada na tela explicando.
   */
  it("filtro aponta para número que saiu da lista: o seletor FICA e nomeia o número removido", () => {
    setOrg("manager", "all");
    canaisRef.current = [canal()];
    render(
      <InboxFilters value={{ ...VALUE, channel_session_id: "canal-excluido" }} onChange={() => {}} />,
    );
    abrirGavetaDeFiltros();
    const seletor = screen.getByRole("group", { name: SELETOR });
    expect(seletor).toBeInTheDocument();
    expect(seletor).toHaveTextContent("Número removido");
  });

  /**
   * O MESMO tratamento, agora para a etiqueta.
   *
   * O canal já tinha: filtro apontando para algo fora da lista mantinha o seletor
   * e nomeava o removido. A etiqueta não tinha — o seletor inteiro sumia com o
   * filtro AINDA APLICADO, e a lista ficava num subconjunto, às vezes vazio, sem
   * nada na tela dizendo que havia filtro nem como tirá-lo.
   */
  it("etiqueta fora do vocabulário: o seletor FICA e oferece a etiqueta órfã", () => {
    setOrg("manager", "all");
    tagsRef.current = [];
    render(
      <InboxFilters value={{ ...VALUE, tag: "etiqueta-orfa" }} onChange={() => {}} />,
    );
    abrirGavetaDeFiltros();
    const seletor = screen.getByRole("group", { name: "Etiqueta" });
    expect(seletor).toBeInTheDocument();
    expect(seletor).toHaveTextContent("etiqueta-orfa");
  });

  /**
   * O filtro da lista casa a caixa da CONVERSA ou a do CONTATO; o seletor tem
   * de oferecer as duas. Cada caso abaixo vigia um lado: ler só a conversa
   * esconde o marcador do contato (o relato do #1206), e ler só o contato
   * esconde o que o atendente ou a IA marcou na conversa.
   */
  it("marcador que só existe no CONTATO faz o seletor aparecer", () => {
    setOrg("manager", "all");
    tagsDoContatoRef.current = ["vip"];
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    abrirGavetaDeFiltros();
    expect(screen.getByRole("group", { name: "Etiqueta" })).toBeInTheDocument();
  });

  it("marcador que só existe na CONVERSA faz o seletor aparecer", () => {
    setOrg("manager", "all");
    tagsRef.current = ["reclamacao"];
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    abrirGavetaDeFiltros();
    expect(screen.getByRole("group", { name: "Etiqueta" })).toBeInTheDocument();
  });

  it("CONTROLE: sem vocabulário e SEM filtro, o seletor de tag não aparece", () => {
    // Sem este caso, mostrar o seletor SEMPRE passaria no de cima — e a barra
    // ganharia um controle vazio em toda instalação que nunca usou etiqueta.
    setOrg("manager", "all");
    tagsRef.current = [];
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    abrirGavetaDeFiltros();
    expect(screen.queryByRole("group", { name: "Etiqueta" })).not.toBeInTheDocument();
  });

  it("filtro que casa com a lista: nada de 'Número removido'", () => {
    setOrg("manager", "all");
    canaisRef.current = [canal(), canal({ id: "canal-2", display_name: "Suporte" })];
    render(<InboxFilters value={{ ...VALUE, channel_session_id: "canal-2" }} onChange={() => {}} />);
    abrirGavetaDeFiltros();
    const seletor = screen.getByRole("group", { name: SELETOR });
    expect(seletor).toHaveTextContent("Suporte");
    expect(seletor).not.toHaveTextContent("Número removido");
  });

  /**
   * Listagem que ainda não chegou (ou que falhou) é `undefined`, não lista vazia.
   * Chamar de "removido" um número que talvez esteja lá é a mesma família de
   * mentira que a tela de conexões cometia ao renderizar "primeira instalação"
   * quando a listagem falhava.
   */
  it("listagem ainda carregando: não afirma que o número foi removido", () => {
    setOrg("manager", "all");
    canaisRef.current = undefined;
    render(
      <InboxFilters value={{ ...VALUE, channel_session_id: "canal-1" }} onChange={() => {}} />,
    );
    abrirGavetaDeFiltros();
    expect(screen.queryByText("Número removido")).not.toBeInTheDocument();
  });
});

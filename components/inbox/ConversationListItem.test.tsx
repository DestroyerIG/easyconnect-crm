/**
 * A etiqueta "Grupo" na lista de conversas.
 *
 * `conversations.is_group` já chega no `SELECT_COLS` do handler (schema
 * original) — este teste prende só a LEITURA na tela: quem abre o inbox
 * precisa distinguir uma conversa de grupo de uma individual sem abrir cada
 * uma. Props mínimas copiadas de `ConversationList.tsx`, via
 * `__fixtures__/conversa.ts`.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConversationListItem } from "./ConversationListItem";
import { conversaDeExemplo } from "./__fixtures__/conversa";

describe("ConversationListItem — etiqueta de grupo", () => {
  it("conversa de grupo tem a etiqueta Grupo", () => {
    render(
      <ConversationListItem
        conversation={{ ...conversaDeExemplo.conversation, is_group: true }}
        {...conversaDeExemplo.props}
      />,
    );
    expect(screen.getByText("Grupo")).toBeInTheDocument();
  });

  it("conversa individual não tem", () => {
    render(
      <ConversationListItem
        conversation={{ ...conversaDeExemplo.conversation, is_group: false }}
        {...conversaDeExemplo.props}
      />,
    );
    expect(screen.queryByText("Grupo")).toBeNull();
  });
});

/**
 * A fita de quem cuidou (protótipo aprovado): ciano é a IA, cobalto é a equipe,
 * coral é o cliente esperando. Cor sozinha não se explica, então a situação vai
 * em palavras no `title` e na descrição da fita.
 */
describe("ConversationListItem — fita de quem atende", () => {
  it("a fita diz em palavras quem está no comando", () => {
    render(
      <ConversationListItem
        conversation={{
          ...conversaDeExemplo.conversation,
          assigned_to_user_id: "user-1",
          assigned_to_user_name: "Ana",
          assignee_kind: "user",
        }}
        {...conversaDeExemplo.props}
      />,
    );
    const fita = screen.getByTestId("quem-atende");
    expect(fita).toHaveAttribute("title", "Com Ana");
    expect(fita).toHaveAttribute("data-quem", "humano");
  });

  it("conversa encerrada: a fita diz Encerrada", () => {
    render(
      <ConversationListItem
        conversation={{ ...conversaDeExemplo.conversation, status: "closed" }}
        {...conversaDeExemplo.props}
      />,
    );
    const fita = screen.getByTestId("quem-atende");
    expect(fita).toHaveAttribute("title", "Encerrada");
  });

  // O caminho comum da aba de fechadas: alguém assumiu e fechou. Fechar não solta
  // o dono (`fn_service_status`), e `comandoDaConversa` segue dizendo `humano` de
  // propósito — mas a PALAVRA "Em atendimento" afirmaria um atendimento que acabou.
  it("conversa encerrada COM dono: a fita diz Encerrada, nunca Em atendimento", () => {
    render(
      <ConversationListItem
        conversation={{
          ...conversaDeExemplo.conversation,
          status: "closed",
          assigned_to_user_id: "user-1",
          assigned_to_user_name: "Ana",
          assignee_kind: "user",
        }}
        {...conversaDeExemplo.props}
      />,
    );
    const fita = screen.getByTestId("quem-atende");
    expect(fita).toHaveAttribute("title", "Encerrada, atendida por Ana");
    expect(screen.queryByTitle(/^Com Ana|Em atendimento/)).toBeNull();
  });
});

/**
 * A caixa de seleção do lote (#2484, fatia F1).
 *
 * Duas regras medidas aqui: a caixa SÓ existe quando a seleção está ligada —
 * sem a prop de seleção a lista é exatamente a que era —, e marcar NÃO abre a
 * conversa. O dia que os dois gestos virarem um só, ninguém mais consegue
 * marcar três conversas sem abrir as três.
 */
describe("ConversationListItem — seleção em lote", () => {
  it("sem seleção ligada, não existe caixa nenhuma", () => {
    render(
      <ConversationListItem
        conversation={conversaDeExemplo.conversation}
        {...conversaDeExemplo.props}
      />,
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("com seleção ligada, a caixa alterna o id e NÃO abre a conversa", () => {
    const onSelect = vi.fn();
    const alternar = vi.fn();
    render(
      <ConversationListItem
        conversation={conversaDeExemplo.conversation}
        {...conversaDeExemplo.props}
        onSelect={onSelect}
        onAlternarSelecao={alternar}
      />,
    );
    const caixa = screen.getByRole("checkbox");
    expect(caixa).toHaveAttribute("aria-checked", "false");
    fireEvent.click(caixa);
    expect(alternar).toHaveBeenCalledWith(conversaDeExemplo.conversation.id);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("linha marcada: a caixa aparece checada", () => {
    render(
      <ConversationListItem
        conversation={conversaDeExemplo.conversation}
        {...conversaDeExemplo.props}
        selecionado
        onAlternarSelecao={() => {}}
      />,
    );
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
  });

});

/**
 * AS ETIQUETAS DA LINHA — DUAS FONTES, UM TETO (#3649 → #5212).
 *
 * Até a #5212 a faixa mostrava no máximo DUAS etiquetas, e só as do CONTATO.
 * A conversa também tem etiquetas (`conversations.tags`, que o handler já
 * devolve no `SELECT_COLS`), e elas não apareciam em lugar nenhum da lista:
 * quem marcava a conversa como "urgente" via a marca só depois de abrir.
 * Agora as duas fontes entram juntas — contato primeiro, depois conversa,
 * sem repetir —, e o teto é 4.
 *
 * O `+N` continua sendo a saída para o que não coube, e o `title` lista as
 * que ficaram de fora: é a única forma de ler o resto sem abrir a conversa.
 */
function conversaComEtiquetas(doContato: string[], daConversa: string[] = []) {
  const base = conversaDeExemplo.conversation;
  return {
    ...base,
    tags: daConversa,
    contacts: { ...base.contacts!, tags: doContato },
  };
}

/**
 * AS ETIQUETAS SAÍRAM DO CARTÃO (passada 2 do visual): o protótipo aprovado não
 * as mostra na lista. Elas moram no cabeçalho da conversa (ao lado do nome), no
 * painel do contato e no filtro — este caso reprova se o cartão as trouxer de
 * volta.
 */
describe("ConversationListItem — etiquetas fora do cartão (protótipo)", () => {
  it("nem as do contato nem as da conversa aparecem no cartão", () => {
    render(
      <ConversationListItem
        conversation={conversaComEtiquetas(["vip", "quente"], ["retorno"])}
        {...conversaDeExemplo.props}
      />,
    );
    for (const tag of ["vip", "quente", "retorno"]) {
      expect(screen.queryByText(tag), `a etiqueta "${tag}" voltou ao cartão`).toBeNull();
    }
    expect(screen.queryByTestId("faixa-de-etiquetas")).toBeNull();
  });
});


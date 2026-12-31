"use client";
import { AvisoDoRodape } from "@/components/inbox/AvisoDoRodape";
import { FaixaDaCarteira } from "@/components/inbox/FaixaDaCarteira";
import { JanelaSelo } from "@/components/inbox/JanelaSelo";
import { useSituacaoDaConversa } from "@/components/inbox/useSituacaoDaConversa";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { useClaimConversation } from "@/hooks/inbox/useClaimConversation";
import { useReopenConversation } from "@/hooks/inbox/useCloseConversation";
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { useEnderecoDaResposta } from "@/hooks/inbox/useEnderecoDaResposta";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";

/**
 * O RODAPÉ ANTES DO CAMPO: o que a pessoa precisa saber para responder. A IA
 * respondendo e o atendimento encerrado ocupam o lugar do campo; o resto é uma
 * linha discreta, e só aparece quando muda alguma decisão.
 */
export function AvisosDaConversa({
  conversation,
  nomeDaIa,
  agora,
  janelaFechada,
  escrevendo,
  onEscreverNota,
}: {
  conversation: ConversationWithContact;
  nomeDaIa?: string | null;
  agora?: Date;
  /** Com a janela fechada quem fala é o `JanelaFechadaAviso`. */
  janelaFechada: boolean;
  /** A pessoa pediu para deixar uma nota: o campo volta e o aviso sai. */
  escrevendo: boolean;
  onEscreverNota: () => void;
}) {
  const t = useT();
  const { encerrada, iaConduz, podeAssumir } = useSituacaoDaConversa(conversation);
  const claim = useClaimConversation();
  const reopen = useReopenConversation();
  const endereco = useEnderecoDaResposta(conversation.id, conversation.last_inbound_at ?? null).data?.data ?? null;
  const c = conversation.contacts ?? null;
  const primeiroNome = rotuloParaAEquipe(c, t).split(/\s+/)[0] ?? "";
  // Só vale dizer por onde a resposta sai quando NÃO é o telefone da ficha.
  const outroNumero =
    !conversation.is_group && endereco?.phone_number && endereco.phone_number !== c?.phone_number
      ? endereco.phone_number
      : null;
  const nota = (
    <button
      type="button"
      onClick={onEscreverNota}
      className="min-h-11 px-1 text-sm font-semibold text-cta-forte hover:underline lg:min-h-[34px]"
    >
      {t("Deixar nota")}
    </button>
  );

  return (
    <>
      {conversation.metadata?.origem_da_conversa === "comentario_do_youtube" && (
        <p className="border-t border-border bg-surface px-[22px] pt-2 text-sm text-text-muted max-md:px-3" data-testid="selo-comentario-do-youtube">
          {t("Comentário público do YouTube")}
        </p>
      )}
      {c?.id && <FaixaDaCarteira contactId={c.id} quemAtendeId={conversation.assigned_to_user_id} />}
      {outroNumero && (
        <p className="border-t border-border bg-surface px-[22px] pt-2 text-sm text-text-muted max-md:px-3" data-testid="resposta-sai-por">
          {t("A resposta sai por:")} <b className="font-semibold text-text tabular-nums">{phoneForDisplay(outroNumero)}</b>
        </p>
      )}
      {!janelaFechada && !encerrada && (
        <JanelaSelo
          provider={conversation.channel_sessions?.provider ?? null}
          lastInboundAt={conversation.last_inbound_at}
          agora={agora}
        />
      )}
      {iaConduz && !escrevendo && (
        <AvisoDoRodape
          data-testid="faixa-de-estado"
          data-estado="automatico"
          titulo={nomeDaIa ? `${nomeDaIa} ${t("está respondendo")}` : t("A IA está respondendo")}
          acoes={
            <>
              {nota}
              {podeAssumir && (
                <Button
                  data-testid="faixa-assumir"
                  disabled={claim.isPending}
                  onClick={() =>
                    claim.mutate({ conversation_id: conversation.id, expected_assignee: conversation.assigned_to_user_id })
                  }
                >
                  {t("Assumir")}
                </Button>
              )}
            </>
          }
        >
          {t("Assuma para escrever você. A IA para na hora.")}
        </AvisoDoRodape>
      )}
      {encerrada && !escrevendo && (
        <AvisoDoRodape
          data-testid="faixa-de-estado"
          data-estado="encerrada"
          titulo={conversation.status === "archived" ? t("Conversa arquivada") : t("Atendimento encerrado")}
          acoes={
            <>
              {nota}
              <Button
                data-testid="faixa-reabrir"
                disabled={reopen.isPending}
                onClick={() =>
                  reopen.mutate({ conversation_id: conversation.id, expected_revision: conversation.service_revision })
                }
              >
                {t("Reabrir")}
              </Button>
            </>
          }
        >
          {t("Se {nome} escrever, a conversa volta sozinha.").replace("{nome}", primeiroNome)}
        </AvisoDoRodape>
      )}
    </>
  );
}

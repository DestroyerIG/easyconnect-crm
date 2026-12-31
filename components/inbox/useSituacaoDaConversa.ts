"use client";
import { useAutomaticoAtivo } from "@/hooks/ai/useAutomaticoAtivo";
import { useAuth } from "@/hooks/auth/AuthProvider";
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { STATUS_ENCERRADOS, comandoDaConversa } from "@/lib/inbox/comando-da-conversa";

/**
 * Quem está com a conversa, calculado num lugar só para o topo (`ConversationHeader`,
 * a fita e o botão principal) e para o rodapé (`AvisosDaConversa`). Duas contas
 * separadas acabariam dizendo coisas diferentes na mesma tela.
 */
export function useSituacaoDaConversa(conversation: ConversationWithContact) {
  const { user } = useAuth();
  const automaticoDaOrg = useAutomaticoAtivo();
  const c = conversation.contacts ?? null;
  const fatos = {
    status: conversation.status,
    assigned_to_user_id: conversation.assigned_to_user_id,
    assigned_to_user_name: conversation.assigned_to_user_name ?? null,
    assignee_kind: conversation.assignee_kind ?? null,
    bot_silenced_until: conversation.bot_silenced_until ?? null,
    last_handoff_reason: conversation.last_handoff_reason ?? null,
    // `null` (e não `undefined`) quando o contato não veio: "não sei" não é "não".
    force_human: c?.force_human ?? null,
    is_blocked: c?.is_blocked ?? null,
    is_group: conversation.is_group ?? false,
    automaticoDaOrg: automaticoDaOrg.data,
    automaticoDaConversa: conversation.automatico_da_conversa ?? undefined,
  };
  const situacao = comandoDaConversa(fatos);
  const encerrada = STATUS_ENCERRADOS.has(conversation.status);
  const minha = conversation.assigned_to_user_id != null && conversation.assigned_to_user_id === user.id;
  const quem = situacao.comando.quem;
  return {
    ...situacao,
    fatos,
    encerrada,
    minha,
    /** Sem dono, ou com outra pessoa: quem está na tela pode trazer para si. */
    podeAssumir: !encerrada && !minha,
    iaConduz: !encerrada && quem === "automatico",
    esperandoEquipe: !encerrada && (quem === "aguardando" || quem === "ninguem"),
  };
}

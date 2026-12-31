/**
 * OS QUATRO GRUPOS DA INBOX — os mesmos pedaços da fita que filtra a lista.
 *
 * Quem decide continua sendo `comandoDaConversa` (a régua única de "quem está
 * no comando"); aqui só se traduz a resposta para o lugar da conversa na tela.
 */
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { comandoDaConversa, esperaDaConversa } from "@/lib/inbox/comando-da-conversa";

export const GRUPOS_DA_LISTA = ["unassigned", "ai", "equipe", "mine"] as const;
export type GrupoDaLista = (typeof GRUPOS_DA_LISTA)[number];

export function comandoDaLinha(c: ConversationWithContact, automaticoDaOrg?: boolean) {
  return comandoDaConversa({
    status: c.status,
    assigned_to_user_id: c.assigned_to_user_id,
    assigned_to_user_name: c.assigned_to_user_name ?? null,
    assignee_kind: c.assignee_kind ?? null,
    bot_silenced_until: c.bot_silenced_until ?? null,
    last_handoff_reason: c.last_handoff_reason ?? null,
    force_human: c.contacts?.force_human ?? null,
    is_blocked: c.contacts?.is_blocked ?? null,
    is_group: c.is_group ?? false,
    automaticoDaOrg,
    automaticoDaConversa: c.automatico_da_conversa ?? undefined,
  });
}

export function grupoDaConversa(
  c: ConversationWithContact,
  eu: string | null | undefined,
  automaticoDaOrg?: boolean,
): GrupoDaLista {
  if (c.assigned_to_user_id) return c.assigned_to_user_id === eu ? "mine" : "equipe";
  const { quem } = comandoDaLinha(c, automaticoDaOrg).comando;
  if (quem === "automatico") return "ai";
  return quem === "encerrada" ? "equipe" : "unassigned";
}

/** As conversas na ordem da tela: por grupo, e na fila quem espera há mais tempo primeiro. */
export function agruparConversas(
  lista: readonly ConversationWithContact[],
  eu: string | null | undefined,
  automaticoDaOrg?: boolean,
  ordemDaFila: "espera" | "recentes" = "espera",
): Record<GrupoDaLista, ConversationWithContact[]> {
  const grupos: Record<GrupoDaLista, ConversationWithContact[]> = {
    unassigned: [],
    ai: [],
    equipe: [],
    mine: [],
  };
  for (const c of lista) grupos[grupoDaConversa(c, eu, automaticoDaOrg)].push(c);
  if (ordemDaFila === "espera") {
    const desde = (c: ConversationWithContact) => new Date(esperaDaConversa(c) ?? 0).getTime();
    grupos.unassigned.sort((a, b) => desde(a) - desde(b));
  }
  return grupos;
}

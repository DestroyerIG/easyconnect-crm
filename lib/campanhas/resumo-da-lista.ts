/**
 * O que a lista e o detalhe contam de cada campanha além dela mesma: quanto já
 * saiu, quantos responderam e quanto vendeu.
 *
 * A venda é o negócio GANHO que nasceu marcado com a campanha
 * (`marcaDaOrigem`, em `origem-do-lead.ts`): quem já tinha negócio aberto antes
 * da campanha não entra, e a tela diz "vendas", nunca "retorno".
 *
 * Toda leitura filtra `organization_id`.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Comando } from "@/lib/inbox/comando-da-conversa";
import { STATUS_ENCERRADOS } from "@/lib/inbox/comando-da-conversa";

import { ORIGEM_CAMPANHA } from "./origem-do-lead";

export interface VendasDaCampanha {
  negocios: number;
  /** Uma entrada por moeda. */
  somas: { cents: number; currency: string }[];
}

export interface ResumoDaCampanha {
  /** De 0 a 1, sobre quem podia receber. `null` = o envio ainda não começou. */
  progresso: number | null;
  responderam: number | null;
  vendas: VendasDaCampanha;
}

export interface ConversaDoDestinatario {
  id: string;
  /** O que a pessoa respondeu. `null` = só mandou mídia, ou a mensagem não existe mais. */
  resposta: string | null;
  quem: Comando["quem"] | null;
  encerrada: boolean;
  nome: string | null;
}

/** O PostgREST corta a resposta em 1000 linhas. */
const PAGINA = 1000;
/** Quem ainda não andou a fila, como em `progresso()`: o cancelado saiu dela sem receber. */
const PARADOS = ["pending", "queued", "sending", "cancelled"];

export async function vendasDasCampanhas(
  db: SupabaseClient,
  organizationId: string,
  ids: readonly string[],
): Promise<Map<string, VendasDaCampanha>> {
  const porCampanha = new Map<string, VendasDaCampanha>();
  if (ids.length === 0) return porCampanha;
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await db
      .from("crm_leads")
      .select("id, value_cents, currency, source_metadata")
      .eq("organization_id", organizationId)
      .eq("source", ORIGEM_CAMPANHA)
      .eq("status", "won")
      .in("source_metadata->>campaign_id", [...ids])
      .order("id")
      .range(de, de + PAGINA - 1);
    if (error) throw new Error(error.message);
    const linhas = (data ?? []) as {
      value_cents: number | null;
      currency: string | null;
      source_metadata: { campaign_id?: string } | null;
    }[];
    for (const l of linhas) {
      const id = l.source_metadata?.campaign_id;
      if (!id) continue;
      const v = porCampanha.get(id) ?? { negocios: 0, somas: [] };
      const moeda = l.currency ?? "BRL";
      const daMoeda = v.somas.find((s) => s.currency === moeda);
      if (daMoeda) daMoeda.cents += l.value_cents ?? 0;
      else v.somas.push({ cents: l.value_cents ?? 0, currency: moeda });
      v.negocios += 1;
      porCampanha.set(id, v);
    }
    if (linhas.length < PAGINA) return porCampanha;
  }
}

/** Conta sem trazer linha nenhuma: uma página de campanhas não vira milhares de destinatários. */
async function contar(
  db: SupabaseClient,
  organizationId: string,
  campanhaId: string,
  o_que: "parados" | "responderam",
): Promise<number> {
  const base = db
    .from("campaign_recipients")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("campaign_id", campanhaId);
  const { count, error } = await (o_que === "parados"
    ? base.eq("eligibility_status", "eligible").in("status", PARADOS)
    : base.not("replied_at", "is", null));
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function resumoDasCampanhas(
  db: SupabaseClient,
  organizationId: string,
  campanhas: readonly { id: string; started_at: string | null; snapshot_eligible: number }[],
): Promise<Map<string, ResumoDaCampanha>> {
  const [vendas, contagens] = await Promise.all([
    vendasDasCampanhas(db, organizationId, campanhas.map((c) => c.id)),
    Promise.all(
      campanhas.map(async (c) => {
        if (!c.started_at) return { progresso: null, responderam: null };
        const [parados, responderam] = await Promise.all([
          contar(db, organizationId, c.id, "parados"),
          contar(db, organizationId, c.id, "responderam"),
        ]);
        const progresso =
          c.snapshot_eligible > 0
            ? Math.min(1, Math.max(0, (c.snapshot_eligible - parados) / c.snapshot_eligible))
            : 1;
        return { progresso, responderam };
      }),
    ),
  ]);
  return new Map(
    campanhas.map((c, i) => [c.id, { ...contagens[i]!, vendas: vendas.get(c.id) ?? { negocios: 0, somas: [] } }]),
  );
}

/** O que cada um respondeu e com quem a conversa está agora. */
export async function conversasDosDestinatarios(
  db: SupabaseClient,
  organizationId: string,
  linhas: readonly { conversation_id: string | null; sent_at: string | null }[],
): Promise<Map<string, ConversaDoDestinatario>> {
  const envioPorConversa = new Map(
    linhas.flatMap((l) => (l.conversation_id && l.sent_at ? [[l.conversation_id, l.sent_at] as const] : [])),
  );
  const ids = [...envioPorConversa.keys()];
  if (ids.length === 0) return new Map();
  const [conversas, mensagens] = await Promise.all([
    db
      .from("conversations")
      .select("id, status, assigned_to_user_name, comando_da_conversa")
      .eq("organization_id", organizationId)
      .in("id", ids),
    db
      .from("messages")
      .select("conversation_id, body, sent_at")
      .eq("organization_id", organizationId)
      .eq("direction", "inbound")
      .is("revoked_at", null)
      .in("conversation_id", ids)
      .gte("sent_at", [...envioPorConversa.values()].reduce((a, b) => (Date.parse(a) < Date.parse(b) ? a : b)))
      .order("sent_at", { ascending: true })
      .limit(PAGINA),
  ]);
  if (conversas.error) throw new Error(conversas.error.message);
  if (mensagens.error) throw new Error(mensagens.error.message);

  const resposta = new Map<string, string | null>();
  for (const m of (mensagens.data ?? []) as { conversation_id: string; body: string | null; sent_at: string }[]) {
    if (resposta.has(m.conversation_id)) continue;
    if (Date.parse(m.sent_at) < Date.parse(envioPorConversa.get(m.conversation_id)!)) continue;
    resposta.set(m.conversation_id, m.body?.trim() || null);
  }
  return new Map(
    (
      (conversas.data ?? []) as unknown as {
        id: string;
        status: string;
        assigned_to_user_name: string | null;
        comando_da_conversa: Comando["quem"] | null;
      }[]
    ).map((c) => [
      c.id,
      {
        id: c.id,
        resposta: resposta.get(c.id) ?? null,
        quem: c.comando_da_conversa,
        encerrada: STATUS_ENCERRADOS.has(c.status),
        nome: c.assigned_to_user_name,
      },
    ]),
  );
}

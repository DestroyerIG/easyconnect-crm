/**
 * O que a lista de Contatos conta de cada pessoa além da ficha: com quem está a
 * conversa dela, quem cuidou (a fita) e quanto ela já comprou.
 *
 * Só fatos gravados. A situação é a do banco (`comando_da_conversa`), a mesma da
 * tela Conversas; a compra é o negócio GANHO, a mesma régua de "Últimas compras".
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { CorDaFita } from "@/components/marca/Fita";
import { STATUS_ENCERRADOS, type Comando } from "@/lib/inbox/comando-da-conversa";
import { pedacosDaConversa, type FatosDaFita } from "@/lib/inbox/fita-da-conversa";
import type { Contact } from "@/lib/types/contacts";

export interface ResumoDoContato {
  /** Ausente = nunca conversou (ou a conversa não é visível para quem pede). */
  atendimento: {
    quem: Comando["quem"];
    encerrada: boolean;
    user_id: string | null;
    nome: string | null;
    fita: { cor: CorDaFita; peso: number }[];
  } | null;
  /** Soma dos negócios ganhos, uma entrada por moeda. Vazio = não comprou. */
  compras: { cents: number; currency: string }[];
}

const COLUNAS_DA_CONVERSA =
  "id, status, assigned_to_user_id, assigned_to_user_name, assigned_at, awaiting_since, last_inbound_at, last_handoff_at, service_started_at, service_closed_at, created_at, comando_da_conversa";

type LinhaDaConversa = FatosDaFita & {
  id: string;
  assigned_to_user_id: string | null;
  assigned_to_user_name: string | null;
  comando_da_conversa: Comando["quem"] | null;
};
type LinhaDaCompra = { contact_id: string; value_cents: number | null; currency: string | null };

/** O PostgREST corta a resposta em 1000 linhas: sem ler as próximas, a soma sairia menor. */
const PAGINA = 1000;

async function comprasDosContatos(supabase: SupabaseClient, organizationId: string, ids: string[]) {
  const linhas: LinhaDaCompra[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await supabase
      .from("crm_leads")
      .select("contact_id, value_cents, currency")
      .eq("organization_id", organizationId)
      .eq("status", "won")
      .in("contact_id", ids)
      .order("id")
      .range(de, de + PAGINA - 1);
    if (error) throw new Error(error.message);
    linhas.push(...((data ?? []) as LinhaDaCompra[]));
    if ((data ?? []).length < PAGINA) return linhas;
  }
}

export function somarCompras(linhas: readonly LinhaDaCompra[]): Map<string, ResumoDoContato["compras"]> {
  const porContato = new Map<string, ResumoDoContato["compras"]>();
  for (const { contact_id, value_cents, currency } of linhas) {
    const moeda = currency ?? "BRL";
    const compras = porContato.get(contact_id) ?? [];
    const daMoeda = compras.find((c) => c.currency === moeda);
    if (daMoeda) daMoeda.cents += value_cents ?? 0;
    else compras.push({ cents: value_cents ?? 0, currency: moeda });
    porContato.set(contact_id, compras);
  }
  return porContato;
}

export async function anexarResumo(
  supabase: SupabaseClient,
  organizationId: string,
  contatos: Contact[],
  agora = new Date(),
): Promise<Contact[]> {
  if (contatos.length === 0) return contatos;
  const idsDeConversa = contatos.flatMap((c) => (c.conversa ? [c.conversa.id] : []));
  const [conversas, compras] = await Promise.all([
    idsDeConversa.length === 0
      ? { data: [], error: null }
      : supabase
          .from("conversations")
          .select(COLUNAS_DA_CONVERSA)
          .eq("organization_id", organizationId)
          .in("id", idsDeConversa),
    comprasDosContatos(supabase, organizationId, contatos.map((c) => c.id)),
  ]);
  if (conversas.error) throw new Error(conversas.error.message);

  const porId = new Map((conversas.data as unknown as LinhaDaConversa[]).map((c) => [c.id, c]));
  const somas = somarCompras(compras);

  return contatos.map((contato) => {
    const conversa = contato.conversa ? porId.get(contato.conversa.id) : undefined;
    const quem = conversa?.comando_da_conversa ?? null;
    return {
      ...contato,
      resumo: {
        atendimento:
          conversa && quem
            ? {
                quem,
                encerrada: STATUS_ENCERRADOS.has(conversa.status),
                user_id: conversa.assigned_to_user_id,
                nome: conversa.assigned_to_user_name,
                fita: pedacosDaConversa(conversa, quem, agora).map(({ cor, peso }) => ({ cor, peso })),
              }
            : null,
        compras: somas.get(contato.id) ?? [],
      },
    };
  });
}

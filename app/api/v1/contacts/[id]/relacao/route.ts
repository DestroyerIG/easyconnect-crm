/**
 * GET /api/v1/contacts/[id]/relacao — o que a ficha conta da relação com a pessoa:
 * os negócios (abertos, ganhos e perdidos), as compras e quem cuidou das conversas.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import {
  fitaDaRelacao,
  resumirCompras,
  type ConversaDaRelacao,
  type NegocioDoContato,
  type RelacaoDoContato,
} from "@/lib/contacts/relacao-do-contato";
import { traduzir } from "@/lib/i18n/dicionario";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const NEGOCIOS_NA_TELA = 50;
/** O PostgREST corta a resposta em 1000 linhas: sem ler as próximas, a soma sairia menor. */
const PAGINA = 1000;
const CONVERSAS_NA_FITA = 6;

const COLUNAS_DO_NEGOCIO =
  "id, title, status, value_cents, recurring_value_cents, recurring_period, currency, closed_at, created_at, crm_stages!crm_leads_stage_id_fkey(name)";
const COLUNAS_DA_CONVERSA =
  "status, assigned_at, awaiting_since, last_inbound_at, last_handoff_at, service_started_at, service_closed_at, created_at, comando_da_conversa";

type LinhaDoNegocio = Omit<NegocioDoContato, "etapa" | "quando"> & {
  closed_at: string | null;
  created_at: string;
  crm_stages: { name: string } | null;
};

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "contacts" });
  if (!authz.ok) return authz.response;
  const { id } = await ctx.params;
  const org = authz.org.orgId;
  const supabase = await createClient();

  const contato = await supabase.from("contacts").select("id").eq("organization_id", org).eq("id", id).maybeSingle();
  if (contato.error) return fail("internal_error", contato.error.message, 500, { requestId });
  if (!contato.data) {
    return fail("not_found", traduzir("Contato não encontrado.", authz.user.idioma), 404, { requestId });
  }

  const lerGanhos = async () => {
    const linhas: { value_cents: number | null; currency: string | null; closed_at: string | null }[] = [];
    for (let de = 0; ; de += PAGINA) {
      const { data, error } = await supabase
        .from("crm_leads")
        .select("value_cents, currency, closed_at")
        .eq("organization_id", org)
        .eq("contact_id", id)
        .eq("status", "won")
        .order("id")
        .range(de, de + PAGINA - 1);
      if (error) throw new Error(error.message);
      linhas.push(...(data ?? []));
      if ((data ?? []).length < PAGINA) return linhas;
    }
  };

  try {
    const [negocios, ganhos, conversas] = await Promise.all([
      supabase
        .from("crm_leads")
        .select(COLUNAS_DO_NEGOCIO)
        .eq("organization_id", org)
        .eq("contact_id", id)
        .order("created_at", { ascending: false })
        .limit(NEGOCIOS_NA_TELA),
      lerGanhos(),
      supabase
        .from("conversations")
        .select(COLUNAS_DA_CONVERSA)
        .eq("organization_id", org)
        .eq("contact_id", id)
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(CONVERSAS_NA_FITA),
    ]);
    if (negocios.error) throw new Error(negocios.error.message);
    if (conversas.error) throw new Error(conversas.error.message);

    const relacao: RelacaoDoContato = {
      negocios: (negocios.data as unknown as LinhaDoNegocio[])
        .map(({ closed_at, created_at, crm_stages, ...n }) => ({
          ...n,
          etapa: crm_stages?.name ?? null,
          quando: n.status === "open" ? created_at : (closed_at ?? created_at),
        }))
        .sort((a, b) => b.quando.localeCompare(a.quando)),
      compras: resumirCompras(ganhos),
      fita: fitaDaRelacao(conversas.data as unknown as ConversaDaRelacao[], new Date()),
    };
    return ok(relacao, { requestId });
  } catch (e) {
    return fail("internal_error", (e as Error).message, 500, { requestId });
  }
}

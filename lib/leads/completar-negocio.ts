/**
 * O que a página do negócio mostra e a linha de `crm_leads` não traz: quem cuida
 * (pessoa ou IA) e a próxima ação que a IA propôs. As mesmas réguas do quadro,
 * por um negócio só. Falha de leitura aqui não derruba a página.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { withOwnerUserNames } from "@/lib/kanban/nome-do-dono";
import type { LeadCandidate } from "@/lib/leads/active-lead";
import { roteiaProximasAcoes, type EstadoDoContato } from "@/lib/leads/next-action";
import type { Lead } from "@/lib/types/leads";

export async function completarNegocio(
  supabase: SupabaseClient,
  organizationId: string,
  lead: Lead,
): Promise<Lead> {
  const [comNome, agente, acao] = await Promise.all([
    withOwnerUserNames(organizationId, [lead]).then((l) => l[0] ?? lead),
    donoIa(supabase, organizationId, lead),
    proximaAcao(supabase, organizationId, lead),
  ]);
  return { ...comNome, ...(agente ? { owner_agent: agente } : {}), next_action: acao };
}

async function donoIa(supabase: SupabaseClient, organizationId: string, lead: Lead) {
  if (lead.owner_kind !== "ai" || !lead.owner_agent_id) return null;
  const { data } = await supabase
    .from("ai_agents")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("id", lead.owner_agent_id)
    .maybeSingle();
  return data ? { id: data.id as string, name: data.name as string, version_number: null } : null;
}

async function proximaAcao(supabase: SupabaseClient, organizationId: string, lead: Lead) {
  if (!lead.contact_id || lead.status !== "open") return null;
  const { data: estado } = await supabase
    .from("lead_state")
    .select("contact_id, next_action, next_action_seq, updated_at")
    .eq("organization_id", organizationId)
    .eq("contact_id", lead.contact_id)
    .not("next_action", "is", null)
    .maybeSingle();
  if (!estado) return null;
  // A proposta é do contato: com dois negócios abertos, quem decide de qual ela é
  // é o mesmo roteador do quadro, e o ambíguo não aparece em nenhum.
  const [{ data: candidatos }, { data: padrao }] = await Promise.all([
    supabase
      .from("crm_leads")
      .select("id, organization_id, pipeline_id, status, last_activity_at, created_at, contact_id")
      .eq("organization_id", organizationId)
      .eq("status", "open")
      .eq("contact_id", lead.contact_id),
    supabase
      .from("crm_pipelines")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("is_default", true)
      .limit(1)
      .maybeSingle(),
  ]);
  const { porLead } = roteiaProximasAcoes(
    [estado as EstadoDoContato],
    (candidatos ?? []) as Array<LeadCandidate & { contact_id: string | null }>,
    { defaultPipelineId: (padrao?.id as string | undefined) ?? null },
  );
  return porLead.get(lead.id) ?? null;
}

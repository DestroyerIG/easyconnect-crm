/**
 * GET /api/v1/companies/[id]/negocios — os negócios de quem trabalha na empresa e
 * dos contatos ligados direto a ela, do mais novo para o mais antigo.
 */
import type { NextRequest } from "next/server";

import { requireRole } from "@/lib/auth/require-role";
import { lerContatosDasEmpresas } from "@/lib/crm-b2b/resumo-das-listas";
import { getCompanyHandler } from "@/lib/crm-b2b/companies-handler";
import { ctxFromAuthz, handleRouteError, ok, requestIdOf, seModuloB2bDesligado } from "@/lib/crm-b2b/route-helpers";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const NA_TELA = 50;
/** Os ids vão no endereço da consulta: além disto ele não cabe. */
const CONTATOS = 150;

type Linha = {
  id: string;
  title: string;
  status: string;
  value_cents: number | null;
  currency: string | null;
  closed_at: string | null;
  created_at: string;
  stage_changed_at: string | null;
  crm_stages: { name: string } | null;
};

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const requestId = requestIdOf(req);
  const desligado = await seModuloB2bDesligado(requestId);
  if (desligado) return desligado;
  const authz = await requireRole("viewer", { requestId, resource: "companies" });
  if (!authz.ok) return authz.response;
  const { id } = await params;
  const org = authz.org.orgId;

  try {
    const supabase = await createClient();
    // 404 para empresa de outra organização, com a mesma frase da ficha.
    await getCompanyHandler(supabase, ctxFromAuthz(authz, requestId), id);
    const { porEmpresa } = await lerContatosDasEmpresas(supabase, org, [id]);
    const contatos = [...(porEmpresa.get(id) ?? [])].slice(0, CONTATOS);
    if (contatos.length === 0) return ok([], { requestId });

    const { data, error } = await supabase
      .from("crm_leads")
      .select("id, title, status, value_cents, currency, closed_at, created_at, stage_changed_at, crm_stages!crm_leads_stage_id_fkey(name)")
      .eq("organization_id", org)
      .in("contact_id", contatos)
      .order("created_at", { ascending: false })
      .limit(NA_TELA);
    if (error) throw new Error(error.message);
    return ok(
      (data as unknown as Linha[]).map(({ crm_stages, closed_at, created_at, stage_changed_at, ...n }) => ({
        ...n,
        etapa: crm_stages?.name ?? null,
        quando: n.status === "open" ? (stage_changed_at ?? created_at) : (closed_at ?? created_at),
      })),
      { requestId },
    );
  } catch (e) {
    return handleRouteError(e, requestId);
  }
}

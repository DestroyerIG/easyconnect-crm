/**
 * POST /api/v1/leads/:id/notes
 *
 * O "Anotar" da página do negócio: a nota da equipe, assinada, que entra no histórico.
 * O mesmo escritor da ferramenta `crm_add_lead_note` (`registrarNotaDoNegocio`).
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { traduzir } from "@/lib/i18n/dicionario";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { NOTA_MAX, registrarNotaDoNegocio } from "@/lib/leads/notas-do-negocio";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const Body = z.object({ text: z.string().trim().min(1).max(NOTA_MAX) });
const Chave = z.string().uuid();

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "crm_leads" });
  if (!authz.ok) return authz.response;
  const t = (texto: string) => traduzir(texto, authz.user.idioma);
  const { id } = await ctx.params;

  const corpo = Body.safeParse(await req.json().catch(() => null));
  if (!corpo.success) {
    return fail("validation_failed", t("Escreva a anotação antes de salvar."), 422, {
      requestId,
      details: { issues: corpo.error.issues },
    });
  }
  const chave = Chave.safeParse(req.headers.get("idempotency-key"));

  const supabase = await createClient();
  const organizationId = authz.org.orgId;
  const { data: lead, error } = await supabase
    .from("crm_leads")
    .select("id, contact_id")
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (error || !lead) return fail("not_found", t("Negócio não encontrado."), 404, { requestId });

  const desfecho = await registrarNotaDoNegocio({
    supabase,
    organizationId,
    lead,
    texto: corpo.data.text,
    autor: { tipo: "pessoa", id: authz.user.id, nome: authz.user.full_name?.trim() || t("Equipe") },
    ator: { type: "user", id: authz.user.id, role: authz.org.role },
    chaveDeIdempotencia: chave.success ? chave.data : null,
  });
  if (!desfecho.ok) {
    logger.error("[leads/notes] nota não gravada", { detalhe: desfecho.erro, requestId });
    return fail("internal_error", t("Não consegui salvar a anotação. Tente de novo."), 500, { requestId });
  }

  if (!desfecho.repetida) {
    // A nota fala do cliente: na auditoria vai o tamanho, nunca o texto.
    await audit({
      action: "lead.note_added",
      actorUserId: authz.user.id,
      organizationId,
      resourceType: "crm_leads",
      resourceId: lead.id,
      requestId,
      metadata: { note_id: desfecho.nota.id, text_length: corpo.data.text.length, has_recipient: false },
    });
  }
  return ok({ note: desfecho.nota }, { requestId, status: desfecho.repetida ? 200 : 201 });
}

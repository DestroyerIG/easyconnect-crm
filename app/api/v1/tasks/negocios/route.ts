/**
 * GET /api/v1/tasks/negocios?q= — os negócios que podem receber uma tarefa ou um plano.
 *
 * A busca é a de `buscarNegociosParaProposta`. A rota de propostas não serve
 * aqui porque responde 404 com o módulo de propostas desligado.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { traduzir } from "@/lib/i18n/dicionario";
import { logger } from "@/lib/logger";
import { buscarNegociosParaProposta } from "@/lib/propostas/buscar-negocios";
import { createClient } from "@/lib/supabase/server";
import type { NegocioParaTarefa } from "@/lib/tarefas/tipos";

export const dynamic = "force-dynamic";

const TAMANHO_MAXIMO_DA_BUSCA = 160;
const RESULTADOS = 8;

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "crm_tasks" });
  if (!authz.ok) return authz.response;

  const busca = req.nextUrl.searchParams.get("q")?.trim().slice(0, TAMANHO_MAXIMO_DA_BUSCA) ?? "";
  try {
    // Cliente da SESSÃO: a RLS decide quais negócios esta pessoa enxerga.
    const sessao = await createClient();
    const achados = (await buscarNegociosParaProposta(sessao, authz.org.orgId, busca)).slice(0, RESULTADOS);
    // Passo de plano "para o responsável do negócio" precisa de um: a janela avisa antes do clique.
    const { data: donos, error } = achados.length
      ? await sessao
          .from("crm_leads")
          .select("id, owner_user_id")
          .eq("organization_id", authz.org.orgId)
          .in("id", achados.map((n) => n.id))
      : { data: [], error: null };
    if (error) throw error;
    const comDono = new Set((donos ?? []).filter((d) => d.owner_user_id).map((d) => d.id as string));
    const negocios: NegocioParaTarefa[] = achados.map((n) => ({
      id: n.id,
      title: n.title,
      contact_id: n.contact_id,
      contact: n.contact,
      tem_responsavel: comDono.has(n.id),
    }));
    return ok(negocios, { requestId });
  } catch (erro) {
    logger.error("tasks.negocios: busca falhou", {
      requestId,
      orgId: authz.org.orgId,
      error: (erro as { message?: string }).message ?? "erro desconhecido",
    });
    return fail("internal_error", traduzir("Não foi possível buscar os negócios.", authz.user.idioma), 500, {
      requestId,
    });
  }
}

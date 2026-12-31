import { notFound, redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import type { Role } from "@/lib/auth/types";
import type { Pipeline, Stage } from "@/lib/kanban/types";
import { createClient } from "@/lib/supabase/server";

export interface DadosDoFunil {
  funil: Pipeline;
  etapas: Stage[];
  funis: { id: string; name: string }[];
  role: Role;
}

/**
 * A LEITURA LEVE do funil (#3172): a linha dele, as etapas vivas e os outros funis,
 * sem negócio nenhum. É o que a Lista precisa para abrir num funil que não cabe numa
 * leitura só, e o que o quadro usa para o topo enquanto os negócios chegam.
 *
 * O filtro por organização não é redundante com a RLS, que é piso e não escopo: sem
 * ele o funil de OUTRA organização do mesmo usuário abriria aqui.
 */
export async function carregarFunil(id: string): Promise<DadosDoFunil> {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");

  const supabase = await createClient();
  const { data: funil } = await supabase
    .from("crm_pipelines")
    .select("*")
    .eq("organization_id", activeOrg.orgId)
    .eq("id", id)
    .maybeSingle();
  if (!funil) notFound();

  const { data: etapas } = await supabase
    .from("crm_stages")
    .select("*")
    .eq("organization_id", activeOrg.orgId)
    .eq("pipeline_id", id)
    .eq("is_archived", false)
    .order("position");
  // Os mesmos vivos da tela de Funis: arquivado não recebe negócio, então não é destino.
  const { data: funis } = await supabase
    .from("crm_pipelines")
    .select("id, name")
    .eq("organization_id", activeOrg.orgId)
    .eq("is_archived", false)
    .order("position");
  return {
    funil: funil as Pipeline,
    etapas: (etapas ?? []) as Stage[],
    funis: funis ?? [],
    role: activeOrg.role,
  };
}

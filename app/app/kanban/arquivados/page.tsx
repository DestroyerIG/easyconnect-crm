import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";

import { FunisArquivadosClient, type FunilArquivadoDaLista } from "./_client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Funis arquivados" };

/** Os funis fora de uso (#979). Tirar do arquivo e excluir são de gerente, e a lista também. */
export default async function FunisArquivadosPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) redirect("/app/kanban?lista=1");

  const supabase = await createClient();
  const { data } = await supabase
    .from("crm_pipelines")
    // Arquivado não se edita: a última mudança dele é o próprio arquivamento.
    .select("id, name, updated_at, negocios:crm_leads!crm_leads_pipeline_id_fkey(count)")
    .eq("organization_id", activeOrg.orgId)
    .eq("is_archived", true)
    .order("updated_at", { ascending: false });

  const funis: FunilArquivadoDaLista[] = (
    (data ?? []) as unknown as { id: string; name: string; updated_at: string; negocios: { count: number }[] | null }[]
  ).map((f) => ({ id: f.id, nome: f.name, em: f.updated_at, negocios: f.negocios?.[0]?.count ?? 0 }));
  return <FunisArquivadosClient funis={funis} />;
}

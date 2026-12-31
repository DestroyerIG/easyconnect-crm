import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BlocoDoGuia } from "@/app/app/_components/guia/BlocoDoGuia";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";
import { resumoDosFunis } from "@/lib/kanban/resumo-dos-funis";

import { FunisClient, type FunilDaLista } from "./_client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Funis" };

/**
 * Os funis da empresa, e o lugar onde eles se gerenciam.
 *
 * O filtro por organização não é redundante com a RLS: a policy libera TODAS as
 * organizações do usuário, e sem ele quem participa de duas via as listas misturadas.
 *
 * Ver é de qualquer papel; criar, reordenar e arquivar é de gerente, o mesmo critério
 * de `requireRole("manager")` nas rotas.
 *
 * COM UM FUNIL SÓ, ESTA ROTA ENTREGA O QUADRO (#5769), daqui do servidor, para a lista
 * não piscar antes. A régua é a quantidade de funis não arquivados, e `?lista=1` é a
 * porta de volta: é aqui que se cria o segundo e se chega aos arquivados.
 */
export default async function KanbanPickerPage({
  searchParams,
}: {
  searchParams?: Promise<{ lista?: string }>;
}) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");

  const supabase = await createClient();
  const { data } = await supabase
    .from("crm_pipelines")
    .select("id, name, slug, description, position, is_default, is_client_pipeline, is_archived")
    .eq("organization_id", activeOrg.orgId)
    .order("position");

  const todos = (data ?? []) as Array<FunilDaLista & { is_archived: boolean }>;
  const funis = todos.filter((f) => !f.is_archived);
  const pediuALista = (await searchParams)?.lista === "1";
  const funilUnico = funis.length === 1 ? (funis[0] ?? null) : null;
  if (funilUnico && !pediuALista) redirect(`/app/pipelines/${funilUnico.id}`);

  return (
    <FunisClient
      funis={funis}
      resumos={await resumoDosFunis(supabase, activeOrg.orgId, funis.map((f) => f.id))}
      temArquivados={todos.length > funis.length}
      podeGerenciar={ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager}
      // Roteiro guiado: o passo desta tela, enquanto ele é o da vez.
      guia={<BlocoDoGuia segmento="funil" />}
    />
  );
}

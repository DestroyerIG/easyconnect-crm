import "server-only";

import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { BUCKET_DAS_FOTOS, fotoPertenceAoProduto } from "@/lib/catalogo/fotos";
import type { Produto } from "@/lib/schemas/produtos";
import { createAdminClient } from "@/lib/supabase/admin";

/** Quem está vendo e o que pode. A rota cobra o papel de novo: esconder botão é cortesia. */
export async function quemVeOCatalogo() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const podeEditar = (user.is_platform_admin && !user.support) || ROLE_RANK[org.role] >= ROLE_RANK.manager;
  return { user, orgId: org.orgId, podeEditar };
}

/**
 * O bucket é privado: a tela recebe URL assinada de 1 h. Só caminho que é DO
 * produto (ver `fotoPertenceAoProduto`): a assinatura é por service role, e a
 * linha é gravável pelo PostgREST.
 */
export async function assinarFotos(orgId: string, produtos: readonly Produto[]): Promise<Record<string, string>> {
  const caminhos = produtos.flatMap((p) => (p.fotos ?? []).filter((c) => fotoPertenceAoProduto(c, orgId, p.id)));
  const urls: Record<string, string> = {};
  if (caminhos.length === 0) return urls;
  const { data } = await createAdminClient().storage.from(BUCKET_DAS_FOTOS).createSignedUrls(caminhos, 3600);
  for (const a of data ?? []) if (a.path && a.signedUrl) urls[a.path] = a.signedUrl;
  return urls;
}

import "server-only";

import { notFound, redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { moduloDaEmpresaLigado } from "@/lib/organizacao/capacidades";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * O CATÁLOGO DE SERVIÇOS — módulo opcional `catalogo_servicos` (doc 212, #3480).
 *
 * Sem o módulo instalado as telas não existem (404), como as rotas delas e como as
 * telas irmãs de módulo (lista de espera, ouvidoria). E, instalado, a EMPRESA
 * ainda pode tê-lo desligado (#5178): `moduloDaEmpresaLigado` soma o teto da
 * instalação com `settings.catalogo_servicos.ativa`, e a resposta é a mesma 404.
 *
 * Quem pode o quê é o mesmo do catálogo de produtos: `viewer` vê, `manager`
 * cadastra e altera — serviço é preço. A rota cobra de novo; esconder o botão é
 * cortesia, não autorização.
 */
export async function portaDosServicos(): Promise<{ podeEditar: boolean; moeda: string }> {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  if (!(await moduloDaEmpresaLigado(createAdminClient(), org.orgId, "servicos"))) notFound();
  return {
    podeEditar: (user.is_platform_admin && !user.support) || ROLE_RANK[org.role] >= ROLE_RANK.manager,
    // A moeda é da organização, como no POST: o corpo não decide unidade.
    moeda: await moedaDaOrganizacao(await createClient(), org.orgId),
  };
}

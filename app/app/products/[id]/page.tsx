import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { apresentacaoDoCatalogoLigada } from "@/lib/catalogo/apresentacao-ligada";
import { comCustoDoCatalogo } from "@/lib/catalogo/custo-do-produto";
import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";
import { COLUNAS_DO_PRODUTO, type Produto } from "@/lib/schemas/produtos";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { assinarFotos, quemVeOCatalogo } from "../_carregar";
import { EdicaoDoProduto } from "../_edicao";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Produto" };

/** A ficha de um produto. O custo só vai ao navegador de quem edita, como na lista. */
export default async function ProdutoPage({ params }: { params: Promise<{ id: string }> }) {
  const { orgId, podeEditar } = await quemVeOCatalogo();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("catalog_products")
    .select(COLUNAS_DO_PRODUTO)
    .eq("organization_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();

  let produto = data as unknown as Produto;
  if (podeEditar) {
    const comCusto = await comCustoDoCatalogo(orgId, [produto]);
    if (!comCusto?.[0]) throw new Error("Não consegui ler o custo do produto.");
    produto = comCusto[0];
  }
  const capacidades = await capacidadesDaOrganizacao(supabase, orgId);

  return (
    <EdicaoDoProduto
      key={produto.id}
      produto={produto}
      urlsDasFotos={await assinarFotos(orgId, [produto])}
      podeEditar={podeEditar}
      capacidadeLigada={capacidades.includes("capacidade_do_produto")}
      apresentacaoLigada={podeEditar && (await apresentacaoDoCatalogoLigada(createAdminClient(), orgId))}
    />
  );
}

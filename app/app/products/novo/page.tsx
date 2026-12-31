import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";
import { createClient } from "@/lib/supabase/server";

import { quemVeOCatalogo } from "../_carregar";
import { NovoProduto } from "../_edicao";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Novo produto" };

export default async function NovoProdutoPage() {
  const { orgId, podeEditar } = await quemVeOCatalogo();
  if (!podeEditar) redirect("/app/products");
  const capacidades = await capacidadesDaOrganizacao(await createClient(), orgId);
  return <NovoProduto capacidadeLigada={capacidades.includes("capacidade_do_produto")} />;
}

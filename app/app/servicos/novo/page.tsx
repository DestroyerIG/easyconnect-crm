import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { NovoServico } from "../_ficha";
import { portaDosServicos } from "../_porta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Novo serviço" };

export default async function NovoServicoPage() {
  const { podeEditar } = await portaDosServicos();
  if (!podeEditar) redirect("/app/servicos");
  return <NovoServico />;
}

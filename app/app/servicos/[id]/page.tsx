import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { FichaDoServico } from "../_ficha";
import { portaDosServicos } from "../_porta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Serviço" };

export default async function ServicoPage({ params }: { params: Promise<{ id: string }> }) {
  const porta = await portaDosServicos();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <FichaDoServico key={id} id={id} {...porta} />;
}

/**
 * O calendário do funil, com endereço próprio e o mesmo topo do quadro. Funil
 * arquivado só tem a página de leitura: o calendário abre a ficha, que escreve.
 */
import { redirect } from "next/navigation";

import { PipelinePageClient } from "../_client";
import { carregarFunil } from "../_dados";

export const dynamic = "force-dynamic";

export default async function CalendarioDoFunilPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { funil, etapas, funis, role } = await carregarFunil(id);
  if (funil.is_archived) redirect(`/app/pipelines/${id}`);
  return (
    <PipelinePageClient
      calendario
      pipelineId={id}
      initialName={funil.name}
      role={role}
      funis={funis}
      funilInicial={funil}
      etapasIniciais={etapas}
    />
  );
}

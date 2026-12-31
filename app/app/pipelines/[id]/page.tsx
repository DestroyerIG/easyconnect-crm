import { redirect } from "next/navigation";

import { ROLE_RANK } from "@/lib/auth/types";
import { FunilArquivado } from "@/components/kanban/FunilArquivado";

import { PipelinePageClient } from "./_client";
import { carregarFunil } from "./_dados";

export const dynamic = "force-dynamic";

export default async function PipelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** Opcional: o teste da rota monta a página sem ele. */
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const { funil, etapas, funis, role } = await carregarFunil(id);
  // `?visao=calendario` (link antigo, favorito) vai para a página própria, com os mesmos filtros.
  const busca = (await searchParams) ?? {};
  if (busca.visao === "calendario") {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(busca)) {
      if (k === "visao" || k === "lead" || v === undefined) continue;
      for (const item of Array.isArray(v) ? v : [v]) p.append(k, item);
    }
    const qs = p.toString();
    redirect(`/app/pipelines/${id}/calendario${qs ? `?${qs}` : ""}`);
  }
  // Funil arquivado abre na página de leitura.
  if (funil.is_archived)
    return (
      <FunilArquivado
        pipelineId={id}
        nome={funil.name}
        podeGerenciar={ROLE_RANK[role] >= ROLE_RANK.manager}
        destinos={funis}
      />
    );
  return (
    <PipelinePageClient
      pipelineId={id}
      initialName={funil.name}
      role={role}
      funis={funis}
      funilInicial={funil}
      etapasIniciais={etapas}
    />
  );
}

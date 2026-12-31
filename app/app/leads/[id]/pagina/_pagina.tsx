"use client";

/**
 * O lado vivo da página do negócio: quem pode ser dono, os campos do funil e mover de
 * etapa pelo MESMO caminho do quadro (`useMoveCard`), com as mesmas janelas nas recusas.
 *
 * O negócio vem do servidor, e as escritas da tela gravam no cache do quadro. Por isso
 * toda gravação que dá certo pede a releitura da página: sem isso, editar o valor deixaria
 * o número antigo no topo. O formulário não perde o que está sendo digitado (ele só
 * recomeça quando o negócio é outro).
 */

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { LeadDossier } from "@/components/kanban/LeadDossier";
import { CamposObrigatoriosDialog } from "@/components/kanban/CamposObrigatoriosDialog";
import { LoseLeadDialog } from "@/components/kanban/LoseLeadDialog";
import { RetomarComoNovoNegocioDialog } from "@/components/kanban/RetomarComoNovoNegocioDialog";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import {
  useMoveCard,
  type MoveArgs,
  type RecusaDeCampos,
  type RetomadaPendente,
} from "@/hooks/kanban/useMoveCard";
import { apiClient } from "@/lib/api/client";
import type { AbaDoNegocio } from "@/lib/leads/abas-do-negocio";
import { atalhosDoFunil } from "@/lib/leads/atalhos-do-card";
import { camposDoFunil, camposPorEscopo } from "@/lib/leads/campos-do-funil";
import { decideMotivoDaPerda } from "@/lib/leads/motivo-da-perda";
import { motivosDeGanhoDoFunil } from "@/lib/leads/motivo-do-ganho-do-funil";
import type { Pipeline, Stage } from "@/lib/kanban/types";
import type { Lead } from "@/lib/types/leads";

/**
 * A leitura fresca de UMA linha — a régua do `updated_at`.
 *
 * Envelope tolerante como no `fetchBoard` (`{ data }` ou o corpo cru): o
 * `apiClient` já desembrulha em alguns helpers e não em outros, e um `undefined`
 * aqui viraria 409 sem motivo.
 */
async function lerONegocio(leadId: string): Promise<Lead | null> {
  try {
    const res = await apiClient.get<{ data?: Lead } | Lead>(`/api/v1/leads/${leadId}`);
    if (res && typeof res === "object" && "data" in res) {
      return (res as { data?: Lead }).data ?? null;
    }
    return res as Lead;
  } catch {
    // Sem leitura fresca, a régua é a que a tela tem: o 409 do servidor é uma
    // resposta clara ("recarregue"), e inventar `updated_at` seria pior.
    return null;
  }
}

export function PaginaDoNegocio({
  lead,
  pipeline: funil,
  etapas,
  voltarHref,
  abaInicial,
}: {
  lead: Lead;
  pipeline: Pipeline;
  etapas: Stage[];
  voltarHref: string;
  abaInicial?: AbaDoNegocio;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [negocio, setNegocio] = useState<Lead>(lead);
  const [doServidor, setDoServidor] = useState(lead);
  if (doServidor !== lead) {
    setDoServidor(lead);
    setNegocio(lead);
  }

  const reler = useCallback(() => router.refresh(), [router]);
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const parar = qc.getMutationCache().subscribe((evento) => {
      if (evento.type !== "updated" || evento.action.type !== "success") return;
      clearTimeout(espera);
      espera = setTimeout(reler, 250);
    });
    return () => {
      clearTimeout(espera);
      parar();
    };
  }, [qc, reler]);

  const { data: members } = useAssignableMembers(true);
  const ownerNames = useMemo(
    () => new Map((members ?? []).map((m) => [m.user_id, m.full_name])),
    [members],
  );
  /**
   * Os campos do funil, pela MESMA partição da gaveta: o dossiê recebe
   * `fieldDefs` pronto e nunca decide sozinho quais campos são do negócio.
   */
  const fieldDefs = useMemo(
    () => camposPorEscopo(camposDoFunil(funil.settings ?? null), "negocio"),
    [funil.settings],
  );
  const atalhos = useMemo(() => atalhosDoFunil(funil.settings ?? null), [funil.settings]);

  const abrirNegocio = useCallback((id: string) => router.push(`/app/leads/${id}/pagina`), [router]);

  const [recusa, setRecusa] = useState<RecusaDeCampos | null>(null);
  const [retomada, setRetomada] = useState<RetomadaPendente | null>(null);
  const [perda, setPerda] = useState<MoveArgs | null>(null);

  /**
   * O MESMO hook do quadro: recusa por campos obrigatórios abre o diálogo que
   * coleta e reenvia NA MESMA escrita; `reabertura_cria_novo` abre a retomada.
   * Sem esta fiação, "mudar a etapa" na página teria um caminho mais pobre que
   * o do card — e a página existe para trabalhar o negócio, não para vê-lo.
   */
  const moveCard = useMoveCard(funil.id, {
    onCamposFaltando: setRecusa,
    onRetomada: setRetomada,
  });

  const mudarEtapa = useCallback(
    async (stageId: string) => {
      if (stageId === negocio.stage_id) return;
      const etapa = etapas.find((e) => e.id === stageId);
      if (!etapa) return;

      const fresquinho = await lerONegocio(negocio.id);
      const regua = fresquinho?.updated_at ?? negocio.updated_at;
      const motivoAtual =
        fresquinho && (fresquinho.status === "lost" || fresquinho.stage_id === stageId)
          ? fresquinho.lost_reason
          : null;

      // A etapa de PERDA pede o motivo ANTES de escrever, pela mesma decisão do
      // quadro (`decideMotivoDaPerda`) — e a janela é o MESMO diálogo.
      if (!decideMotivoDaPerda({ etapaDeDestino: etapa, motivoAtual }).ok) {
        setPerda({ leadId: negocio.id, stageId, expectedUpdatedAt: regua });
        return;
      }

      // Sem `positionInStage`: a página não tem a coluna. O servidor posiciona
      // pela régua de entrada (#3461) — ver `moveLeadSchema`.
      moveCard.mutate(
        { leadId: negocio.id, stageId, expectedUpdatedAt: regua },
        {
          onSuccess: (res) => {
            setNegocio((atual) => ({ ...atual, ...res.data }));
          },
        },
      );
    },
    [etapas, moveCard, negocio.id, negocio.stage_id, negocio.updated_at],
  );

  return (
    <>
      <LeadDossier
        lead={negocio}
        pipelineId={funil.id}
        nomeDoFunil={funil.name}
        voltarHref={voltarHref}
        abaInicial={abaInicial}
        fieldDefs={fieldDefs}
        ownerNames={ownerNames}
        etapas={etapas}
        onMudarEtapa={mudarEtapa}
        aoMudar={reler}
        aoAbrirNegocio={abrirNegocio}
        atalhos={atalhos}
        arquivado={funil.is_archived}
      />

      <CamposObrigatoriosDialog
        open={recusa !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setRecusa(null);
        }}
        recusa={recusa}
        isPending={moveCard.isPending}
        wonReasons={motivosDeGanhoDoFunil(funil.settings ?? null)}
        onConfirmar={({ customFields, wonReason }) => {
          if (!recusa) return;
          const { args } = recusa;
          setRecusa(null);
          moveCard.mutate(
            {
              ...args,
              customFields,
              ...(wonReason !== undefined ? { wonReason } : {}),
            },
            {
              onSuccess: (res) => setNegocio((atual) => ({ ...atual, ...res.data })),
            },
          );
        }}
      />

      {/* Uma instância por pendência, como no quadro: o motivo escolhido e
          cancelado num negócio não volta marcado no seguinte. */}
      <LoseLeadDialog
        key={perda?.stageId ?? "fechado"}
        open={perda !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setPerda(null);
        }}
        pipelineId={funil.id}
        submitting={moveCard.isPending}
        onConfirm={(lostReason) => {
          if (!perda) return;
          const args = perda;
          setPerda(null);
          // `onConfirm` (e não `leadId`): a escrita é UMA só — o move com o
          // motivo dentro, como no quadro. Pela rota `lose` seriam dois
          // pedidos, e o segundo com a etapa já mudada.
          moveCard.mutate(
            { ...args, lostReason },
            {
              onSuccess: (res) => setNegocio((atual) => ({ ...atual, ...res.data })),
            },
          );
        }}
      />

      {retomada && (
        <RetomarComoNovoNegocioDialog
          open
          onOpenChange={(v: boolean) => !v && setRetomada(null)}
          leadId={retomada.leadId}
          stageId={retomada.stageId}
          pipelineId={funil.id}
          etapas={etapas.filter((e) => !e.is_won && !e.is_lost)}
          aoCriar={abrirNegocio}
        />
      )}
    </>
  );
}

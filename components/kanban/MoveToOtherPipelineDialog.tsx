"use client";
import { useState } from "react";
import { useT } from "@/hooks/i18n/useT";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useMoveLeadToPipeline } from "@/hooks/kanban/useUpdateLead";
import {
  etapasAbertasDoDestino,
  useDestinosDeFunil,
} from "@/hooks/kanban/useDestinosDeFunil";
import { DestinoDoNegocio } from "./DestinoDoNegocio";

interface MoveToOtherPipelineDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  pipelineId: string;
  /** O negócio NOVO já existe: quem está na página do antigo vai para ele. */
  aoCriar?: (leadId: string) => void;
}

/**
 * "Levar para outro funil" — a TELA de `POST /api/v1/leads/[id]/clone` (a rota
 * já existe, testada, e fecha a origem sozinha com o motivo canônico; aqui só
 * se escolhe o destino).
 *
 * ── A etapa de entrada (issue #3643) ────────────────────────────────────────
 *
 * Este diálogo só pedia o funil, com uma justificativa explícita: "a rota já
 * escolhe a primeira etapa aberta — um segundo campo duplicaria uma decisão que
 * o servidor já toma bem". Ela estava errada no caso MAIS COMUM da troca, que é
 * o negócio ter avançado: SDR → Closer cai em "Novo", cliente levado para
 * pós-venda cai em "Onboarding", e o card precisa ser arrastado de novo, etapa
 * por etapa, gerando `stage_changed` falsos, disparando automações de etapas
 * que o negócio nunca viveu e distorcendo o tempo por etapa nos relatórios.
 *
 * A decisão do servidor NÃO foi duplicada, foi mantida como PADRÃO: nenhuma
 * etapa escolhida = o corpo é o de antes (`{pipeline_id}`), e `escolheEtapaDeDestino`
 * segue escolhendo a primeira aberta. O campo só manda `stage_id` quando a
 * pessoa escolhe uma etapa.
 *
 * Duas garantias de tela, e a de baixo é a que evita 422 silencioso:
 *
 * - trocar de funil LIMPA a etapa: a lista é a do funil, e a etapa anterior é
 *   de outro funil — o servidor recusaria (`stage_pipeline_mismatch`);
 * - funil sem etapa aberta diz isso na tela e desabilita o Confirmar, em vez de
 *   mandar o pedido para receber `pipeline_without_initial_stage` no toast.
 */
export function MoveToOtherPipelineDialog({
  open,
  onOpenChange,
  leadId,
  pipelineId,
  aoCriar,
}: MoveToOtherPipelineDialogProps) {
  const t = useT();
  const [targetPipelineId, setTargetPipelineId] = useState("");
  const [targetStageId, setTargetStageId] = useState("");
  const mutation = useMoveLeadToPipeline(pipelineId);
  const destinos = useDestinosDeFunil(leadId, open);

  const destino = (destinos.data ?? []).find((p) => p.id === targetPipelineId);
  const etapas = etapasAbertasDoDestino(destino);
  const funilSemEtapaAberta = !!destino && etapas.length === 0;

  const disabled = !targetPipelineId || funilSemEtapaAberta || mutation.isPending;

  const handleSubmit = async () => {
    if (disabled) return;
    try {
      const resposta = await mutation.mutateAsync({
        leadId,
        targetPipelineId,
        targetStageId: targetStageId || null,
      });
      setTargetPipelineId("");
      setTargetStageId("");
      onOpenChange(false);
      const novo = resposta?.data?.lead?.id;
      if (novo) aoCriar?.(novo);
    } catch {
      // error already toasted
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setTargetPipelineId("");
          setTargetStageId("");
        }
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Levar para outro funil")}</DialogTitle>
          <DialogDescription>
            {t("Um negócio novo é criado lá, e este termina com o motivo “Levado para outro funil”.")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <DestinoDoNegocio
            destinos={destinos.data}
            funilId={targetPipelineId}
            etapaId={targetStageId}
            etapas={etapas}
            semEtapaAberta={funilSemEtapaAberta}
            aoMudarFunil={(id) => {
              setTargetPipelineId(id);
              // A etapa é do funil: manter a anterior mandaria um `stage_id` de
              // OUTRO funil, que o servidor recusa com 422.
              setTargetStageId("");
            }}
            aoMudarEtapa={setTargetStageId}
          />
          {destinos.data?.length !== 0 && (
            <p className="-mt-1.5 text-[14.5px] text-text-muted">
              {t("O histórico dos dois continua guardado.")}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={mutation.isPending}
          >
            {t("Cancelar")}
          </Button>
          <Button onClick={handleSubmit} disabled={disabled}>
            {mutation.isPending ? t("Levando…") : t("Levar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

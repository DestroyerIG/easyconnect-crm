"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { CAMPO, Campo } from "@/components/tela/Campo";
import { chaveDoQuadro } from "@/hooks/kanban/useBoard";
import type { BoardData } from "@/lib/kanban/types";
import { ordenarEtapasDoFunil } from "@/lib/kanban/ordem-das-etapas";
import { showApiError } from "@/components/feedback/ApiErrorToast";

interface RetomarComoNovoNegocioDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  /** A etapa em que o operador soltou o card — onde a nova tentativa nasce. */
  stageId: string;
  pipelineId: string;
  /** As etapas onde o novo pode começar; sem elas, saem do quadro já carregado. */
  etapas?: { id: string; name: string }[];
  /** O negócio NOVO já existe: quem está na página do antigo vai para ele. */
  aoCriar?: (leadId: string) => void;
}

/**
 * "Retomar como novo negócio" — a TELA que o 409 `reabertura_cria_novo`
 * aponta (issue #1538).
 *
 * Num funil `settings.reabertura = "novo_negocio"` o arrasto de um card
 * encerrado não reabre o registro; este diálogo chama
 * `POST /api/v1/leads/{id}/retomar`, que cria a nova tentativa com o mesmo
 * contato (campos e tags copiados conforme `settings.reabertura_campos`), com
 * `source = "retomada"` e `retomado_de_lead_id` apontando para o original —
 * que NÃO é tocado: status, motivo e linha do tempo dele ficam intactos.
 *
 * O board é invalidado pelo próprio `useMoveCard` no `onSettled` do arrasto;
 * aqui só de novo depois do 201, porque a criação acontece DEPOIS daquela
 * rodada de invalidação.
 */
export function RetomarComoNovoNegocioDialog({
  open,
  onOpenChange,
  leadId,
  stageId,
  pipelineId,
  etapas,
  aoCriar,
}: RetomarComoNovoNegocioDialogProps) {
  const t = useT();
  const qc = useQueryClient();
  const [criando, setCriando] = useState(false);
  const [escolhida, setEscolhida] = useState(stageId);
  const opcoes =
    etapas ??
    ordenarEtapasDoFunil(qc.getQueryData<BoardData>(chaveDoQuadro(pipelineId))?.stages ?? []).filter(
      (e) => !e.is_archived && !e.is_won && !e.is_lost,
    );
  // A lista só vale se tem a etapa de partida; senão, nasce onde o cartão foi solto.
  const podeEscolher = opcoes.some((e) => e.id === stageId);

  const handleSubmit = async () => {
    if (criando) return;
    setCriando(true);
    try {
      const resposta = await apiClient.post<{ data: { lead: { id: string } } }>(`/api/v1/leads/${leadId}/retomar`, {
        stage_id: podeEscolher ? escolhida : stageId,
      });
      await qc.invalidateQueries({ queryKey: ["board", pipelineId] });
      onOpenChange(false);
      const novo = resposta?.data?.lead?.id;
      if (novo) aoCriar?.(novo);
    } catch (erro) {
      if (erro instanceof ApiError) showApiError(erro);
      else throw erro;
    } finally {
      setCriando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Abrir um novo negócio")}</DialogTitle>
          <DialogDescription>
            {t("Copia o contato, os campos e as etiquetas. O negócio encerrado fica como está.")}
          </DialogDescription>
        </DialogHeader>
        {podeEscolher && (
          <Campo nome={t("Etapa")} para="etapa-do-novo-negocio">
            <select
              id="etapa-do-novo-negocio"
              className={CAMPO}
              value={escolhida}
              onChange={(e) => setEscolhida(e.target.value)}
            >
              {opcoes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </Campo>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={criando}>
            {t("Cancelar")}
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={criando}>
            {criando ? t("Abrindo…") : t("Abrir negócio")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

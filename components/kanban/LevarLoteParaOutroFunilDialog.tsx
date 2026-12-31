"use client";

import Link from "next/link";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import { etapasAbertasDoDestino, useDestinosDeFunil } from "@/hooks/kanban/useDestinosDeFunil";
import { apiClient } from "@/lib/api/client";
import { DestinoDoNegocio } from "./DestinoDoNegocio";
import { levarEmLote, MAXIMO_DO_LOTE_ENTRE_FUNIS, type ResultadoDoLote } from "@/lib/kanban/levar-em-lote";

/**
 * "Levar para outro funil" EM LOTE — a barra de seleção do quadro.
 *
 * O "Mover para…" da barra só troca de ETAPA dentro do mesmo funil. Levar
 * vários negócios para OUTRO funil (o fim do funil de vendas para o de
 * pós-venda, um funil desativado para o novo) obrigava a abrir card por card.
 *
 * O que acontece com cada negócio é EXATAMENTE o do diálogo de um card só
 * (`MoveToOtherPipelineDialog`): a mesma rota (`POST /api/v1/leads/[id]/clone`),
 * o mesmo destino, a mesma etapa de entrada opcional. Ver `levar-em-lote.ts`
 * para o porquê de não haver rota em lote.
 *
 * Três estados na mesma janela — escolher, levando (com progresso) e o
 * RESULTADO, que fica aberto até a pessoa fechar: um toast de "3 recusados"
 * some antes de alguém ler QUAIS e POR QUÊ.
 */
interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pipelineId: string;
  leadIds: string[];
  /** O título do card, para nomear quem foi recusado. */
  tituloDe?: (leadId: string) => string | undefined;
  /** Chamado ao fechar depois de levar — a seleção já não existe no quadro. */
  onConcluido?: () => void;
}

export function LevarLoteParaOutroFunilDialog({
  open,
  onOpenChange,
  pipelineId,
  leadIds,
  tituloDe,
  onConcluido,
}: Props) {
  const t = useT();
  const qc = useQueryClient();
  const [destinoId, setDestinoId] = useState("");
  const [etapaId, setEtapaId] = useState("");
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [resultado, setResultado] = useState<ResultadoDoLote | null>(null);

  // Todos os selecionados estão NESTE funil; os destinos de um valem para todos.
  const referencia = leadIds[0] ?? "";
  const destinos = useDestinosDeFunil(referencia, open && referencia !== "");
  const destino = (destinos.data ?? []).find((p) => p.id === destinoId);
  const etapas = etapasAbertasDoDestino(destino);
  const funilSemEtapaAberta = !!destino && etapas.length === 0;
  const levando = progresso !== null && resultado === null;
  const acimaDoTeto = leadIds.length > MAXIMO_DO_LOTE_ENTRE_FUNIS;

  function limpar() {
    setDestinoId("");
    setEtapaId("");
    setProgresso(null);
    setResultado(null);
  }

  function fechar(next: boolean) {
    if (levando) return; // o laço não é cancelável no meio: fechar esconderia o que já foi
    if (!next) {
      // Qualquer cópia criada no destino conta como efeito — inclusive a de
      // quem falhou DEPOIS de o clone nascer (`cloneId`). Antes só `levados`
      // contava, e nesse caso o negócio continuava selecionado: o "Levar"
      // seguinte criava uma segunda cópia no destino (#5102).
      const houveEfeito =
        (resultado?.levados.length ?? 0) > 0 ||
        (resultado?.recusados.some((recusa) => recusa.cloneId) ?? false);
      limpar();
      if (houveEfeito) onConcluido?.();
    }
    onOpenChange(next);
  }

  async function levar() {
    if (!destinoId || funilSemEtapaAberta || levando) return;
    setProgresso({ feitos: 0, total: Math.min(leadIds.length, MAXIMO_DO_LOTE_ENTRE_FUNIS) });
    const r = await levarEmLote({
      leadIds,
      motivoGenerico: t("Não foi possível levar este negócio."),
      aoProgredir: (feitos, total) => setProgresso({ feitos, total }),
      levar: (leadId) =>
        apiClient.post(`/api/v1/leads/${leadId}/clone`, {
          pipeline_id: destinoId,
          ...(etapaId ? { stage_id: etapaId } : {}),
        }),
    });
    setResultado(r);
    await qc.invalidateQueries({ queryKey: ["board", pipelineId] });
    if (r.levados.length > 0 || r.recusados.some((recusa) => recusa.cloneId)) {
      await qc.invalidateQueries({ queryKey: ["board", destinoId] });
    }
    if (r.levados.length > 0) {
      toast.success(
        (r.levados.length === 1
          ? t("1 negócio levado para {funil}.")
          : t("{n} negócios levados para {funil}.").replace("{n}", () => String(r.levados.length))
        ).replace("{funil}", () => destino?.name ?? ""),
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent data-testid="levar-lote-para-outro-funil">
        <DialogHeader>
          <DialogTitle>
            {leadIds.length === 1
              ? t("Levar 1 negócio para outro funil")
              : t("Levar {n} negócios para outro funil").replace("{n}", () => String(leadIds.length))}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Cada um é criado de novo lá, e o daqui termina com o motivo “Levado para outro funil”.",
            )}
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="grid gap-3" data-testid="resultado-do-lote">
            <p>
              {(resultado.levados.length + resultado.recusados.length === 1
                ? t("{x} de 1 negócio levado.")
                : t("{x} de {n} negócios levados.")
              )
                .replace("{x}", () => String(resultado.levados.length))
                .replace("{n}", () => String(resultado.levados.length + resultado.recusados.length))}
            </p>
            {resultado.recusados.length > 0 ? (
              <div>
                <p className="font-semibold">{t("Não foram levados:")}</p>
                <ul className="mt-1 max-h-60 overflow-y-auto">
                  {resultado.recusados.map((r) => (
                    <li key={r.leadId} className="border-b border-border py-2.5 last:border-b-0">
                      <span className="block font-semibold wrap-anywhere">{tituloDe?.(r.leadId) ?? r.leadId}</span>
                      <span className="block text-sm text-text-muted">{r.motivo}</span>
                      {r.cloneId && (
                        <p className="mt-1 text-sm">
                          {t("O negócio já foi criado no outro funil. Confira antes de tentar de novo.")}{" "}
                          <Link
                            href={`/app/leads/${encodeURIComponent(r.cloneId)}`}
                            className="font-semibold text-cta-forte underline underline-offset-4"
                          >
                            {t("Abrir negócio")}
                          </Link>
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {resultado.foraDoTeto.length > 0 ? (
              <p className="text-text-muted">
                {t("{n} ficaram de fora pelo limite de 50 por vez. Selecione de novo para levar.").replace(
                  "{n}",
                  () => String(resultado.foraDoTeto.length),
                )}
              </p>
            ) : null}
          </div>
        ) : levando ? (
          <p role="status" data-testid="progresso-do-lote">
            {t("Levando {x} de {n}…")
              .replace("{x}", () => String(progresso?.feitos ?? 0))
              .replace("{n}", () => String(progresso?.total ?? 0))}
          </p>
        ) : (
          <div className="grid gap-4">
            {acimaDoTeto && <p>{t("Só os 50 primeiros serão levados nesta vez.")}</p>}
            <DestinoDoNegocio
              destinos={destinos.data}
              funilId={destinoId}
              etapaId={etapaId}
              etapas={etapas}
              semEtapaAberta={funilSemEtapaAberta}
              aoMudarFunil={(id) => {
                setDestinoId(id);
                setEtapaId(""); // a etapa é do funil: a anterior seria recusada (422)
              }}
              aoMudarEtapa={setEtapaId}
            />
          </div>
        )}

        <DialogFooter>
          {resultado ? (
            <Button onClick={() => fechar(false)}>{t("Fechar")}</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => fechar(false)} disabled={levando}>
                {t("Cancelar")}
              </Button>
              <Button
                onClick={levar}
                disabled={!destinoId || funilSemEtapaAberta || levando}
                data-testid="confirmar-lote"
              >
                {levando ? t("Levando…") : t("Levar")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

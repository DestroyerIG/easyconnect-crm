"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { CAMPO, Campo } from "@/components/tela/Campo";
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
import { apiClient } from "@/lib/api/client";
import type { PlanoDeTarefas } from "@/lib/tarefas/plano";
import type { NegocioParaTarefa } from "@/lib/tarefas/tipos";

import { BuscaDeNegocio } from "./BuscaDeNegocio";

/** A mesma chave da tela de planos: as duas leem a mesma lista. */
export const CHAVE_DOS_PLANOS = ["settings", "task-plans"] as const;

export function usePlanosDeTarefa(ligado = true) {
  return useQuery({
    queryKey: CHAVE_DOS_PLANOS,
    enabled: ligado,
    queryFn: async () =>
      (await apiClient.get<{ data: { planos: PlanoDeTarefas[] } }>("/api/v1/settings/task-plans")).data,
  });
}

/** Aplicar um plano a um negócio. Quem abre monta e desmonta, para nascer sempre em branco. */
export function AplicarPlano({
  plano: planoDado,
  aoFechar,
  aoAplicar,
}: {
  /** Ausente = a pessoa escolhe na janela. */
  plano?: PlanoDeTarefas;
  aoFechar: () => void;
  aoAplicar?: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const lista = usePlanosDeTarefa(!planoDado);
  const planos = lista.data?.planos ?? [];
  const [escolhido, setEscolhido] = useState("");
  const [negocio, setNegocio] = useState<NegocioParaTarefa | null>(null);
  const plano = planoDado ?? planos.find((p) => p.id === escolhido) ?? null;
  const quantas = plano?.passos.length ?? 0;
  const contaDeHoje = plano?.passos.every((p) => p.prazo?.modo !== "campo_de_data") ?? true;
  const semResponsavel =
    negocio !== null && !negocio.tem_responsavel && Boolean(plano?.passos.some((p) => p.atribuir_a === "dono_do_lead"));

  const aplicar = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<{ data: { ja_aplicado: boolean } }>(`/api/v1/leads/${negocio!.id}/checklist/aplicar`, {
          plano_id: plano!.id,
        })
      ).data,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["crm_tasks"] });
      void qc.invalidateQueries({ queryKey: ["board"] });
      if (r.ja_aplicado) toast.info(t("Este plano já estava neste negócio. Nenhuma tarefa foi criada."));
      else
        toast.success(
          quantas === 1 ? t("1 tarefa criada.") : t("{n} tarefas criadas.").replace("{n}", String(quantas)),
        );
      aoFechar();
      aoAplicar?.();
    },
  });

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent data-testid="aplicar-plano">
        <DialogHeader>
          <DialogTitle>
            {planoDado ? t("Aplicar “{nome}”").replace("{nome}", () => planoDado.nome) : t("Aplicar plano")}
          </DialogTitle>
          <DialogDescription>
            {!contaDeHoje
              ? t("As tarefas são criadas com os prazos do plano. Alguns contam de uma data do negócio.")
              : quantas === 1
                ? t("A tarefa é criada com o prazo contado a partir de hoje.")
                : quantas > 1
                  ? t("As {n} tarefas são criadas com o prazo contado a partir de hoje.").replace("{n}", String(quantas))
                  : t("As tarefas são criadas com o prazo contado a partir de hoje.")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {planoDado ? null : lista.isError ? (
            <p role="alert" className="text-error-fg">
              {t("Não foi possível carregar os planos.")}
            </p>
          ) : lista.data && planos.length === 0 ? (
            <p>
              {t("Nenhum plano pronto ainda.")}{" "}
              <Link href="/app/tasks/planos" className="font-semibold text-cta-forte underline underline-offset-4">
                {t("Criar um plano")}
              </Link>
            </p>
          ) : (
            <Campo nome={t("Plano")} para="aplicar-plano">
              <select id="aplicar-plano" className={CAMPO} value={escolhido} onChange={(e) => setEscolhido(e.target.value)}>
                <option value="">{lista.isLoading ? t("Carregando…") : t("Escolha o plano")}</option>
                {planos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          <BuscaDeNegocio id="aplicar-negocio" escolhido={negocio} aoEscolher={setNegocio} />
          {semResponsavel ? (
            <p role="alert" className="quina-p bg-warning-bg px-4 py-3 text-warning-fg">
              {t("Este negócio está sem responsável, e o plano entrega tarefas a ele.")}{" "}
              <Link href={`/app/leads/${negocio.id}`} className="font-semibold underline underline-offset-4">
                {t("Escolher o responsável")}
              </Link>
            </p>
          ) : null}
          {aplicar.isError ? (
            <p role="alert" className="text-error-fg">
              {aplicar.error.message}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
          <Button disabled={!plano || !negocio || semResponsavel || aplicar.isPending} onClick={() => aplicar.mutate()}>
            {aplicar.isPending
              ? t("Criando…")
              : quantas === 1
                ? t("Criar 1 tarefa")
                : quantas > 1
                  ? t("Criar {n} tarefas").replace("{n}", String(quantas))
                  : t("Criar tarefas")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

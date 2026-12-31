"use client";

import { useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import type { Tarefa } from "@/lib/tarefas/tipos";

export function ExcluirTarefa({
  tarefa,
  aoFechar,
  aoExcluir,
}: {
  /** `null` = fechado. */
  tarefa: Tarefa | null;
  aoFechar: () => void;
  aoExcluir: (tarefa: Tarefa) => Promise<unknown>;
}) {
  const t = useT();
  const [excluindo, setExcluindo] = useState(false);

  async function confirmar() {
    if (!tarefa) return;
    setExcluindo(true);
    try {
      await aoExcluir(tarefa);
      aoFechar();
    } catch (erro) {
      showApiError(erro);
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <AlertDialog open={tarefa !== null} onOpenChange={(v) => !v && aoFechar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Excluir esta tarefa?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("“{nome}” some da lista de todos.").replace("{nome}", () => tarefa?.title ?? "")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={excluindo}>{t("Cancelar")}</AlertDialogCancel>
          <Button variant="destructive" disabled={excluindo} onClick={() => void confirmar()}>
            {excluindo ? t("Excluindo…") : t("Excluir tarefa")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

"use client";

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
import { useBulkAction } from "@/hooks/kanban/useBulkAction";
import { usePropostaEnviadaDoLead } from "@/hooks/kanban/usePropostaEnviadaDoLead";
import type { Lead } from "@/lib/types/leads";

/**
 * Excluir um negócio: a mesma ação da barra de seleção, com um id só. É
 * `AlertDialog` porque não fecha ao clicar fora, e só some quando o servidor confirma.
 */
export function ExcluirNegocio({
  aberto,
  aoFechar,
  lead,
  pipelineId,
  aoExcluir,
}: {
  aberto: boolean;
  aoFechar: () => void;
  lead: Pick<Lead, "id" | "title" | "contact_name">;
  pipelineId: string;
  /** Depois de excluir, para quem está na página do negócio sair dela. */
  aoExcluir?: () => void;
}) {
  const t = useT();
  const bulk = useBulkAction(pipelineId);
  const { data: proposta } = usePropostaEnviadaDoLead(lead.id, aberto);
  const nome = lead.contact_name?.trim();

  function confirmar() {
    if (bulk.isPending) return;
    bulk.mutate(
      { action: "delete", lead_ids: [lead.id], params: {} },
      {
        onSuccess: () => {
          aoFechar();
          aoExcluir?.();
        },
      },
    );
  }

  return (
    <AlertDialog open={aberto} onOpenChange={(v) => !v && !bulk.isPending && aoFechar()}>
      <AlertDialogContent data-testid="excluir-negocio" onClick={(e) => e.stopPropagation()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Excluir este negócio?")}</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block font-semibold text-text wrap-anywhere">{lead.title}</span>
            {t("Ele sai do funil com o histórico de atividades. Não dá para desfazer.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p>
          {nome
            ? t("O contato {nome} e as conversas continuam.").replace("{nome}", () => nome)
            : t("O contato e as conversas continuam.")}
          {proposta && (
            <>
              {" "}
              {t("A proposta nº {numero} continua em Propostas.").replace(
                "{numero}",
                () => `${String(proposta.numero).padStart(4, "0")}/${proposta.ano}`,
              )}
            </>
          )}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={bulk.isPending}>{t("Cancelar")}</AlertDialogCancel>
          <Button variant="destructive" onClick={confirmar} disabled={bulk.isPending}>
            {bulk.isPending ? t("Excluindo…") : t("Excluir negócio")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

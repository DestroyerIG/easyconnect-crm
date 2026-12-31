"use client";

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
import { useEditLead } from "@/hooks/kanban/useUpdateLead";

import { BuscaDeContatos } from "./SeletorDeContato";

/** "Trocar contato do negócio": tocar na pessoa já troca. */
export function TrocarContatoDoNegocio({
  aberto,
  aoFechar,
  leadId,
  contactId,
  pipelineId,
  aoTrocar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  leadId: string;
  /** Quem está no negócio hoje: não aparece na lista. */
  contactId?: string | null;
  pipelineId: string;
  aoTrocar?: (contactId: string) => void;
}) {
  const t = useT();
  const editar = useEditLead(pipelineId);
  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent data-testid="trocar-contato-do-negocio">
        <DialogHeader>
          <DialogTitle>{contactId ? t("Trocar contato do negócio") : t("Escolher o contato do negócio")}</DialogTitle>
          <DialogDescription>{t("O histórico do negócio continua o mesmo.")}</DialogDescription>
        </DialogHeader>
        <BuscaDeContatos
          id="trocar-contato-busca"
          rotulo={t("Buscar contato")}
          semId={contactId}
          sempreAberta
          ocupado={editar.isPending}
          onEscolher={(contato) =>
            editar.mutate(
              { leadId, patch: { contact_id: contato.id } },
              {
                onSuccess: () => {
                  toast.success(t("Contato trocado."));
                  aoTrocar?.(contato.id);
                  aoFechar();
                },
              },
            )
          }
        />
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

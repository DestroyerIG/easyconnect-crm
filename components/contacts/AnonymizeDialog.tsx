"use client";
import { useState } from "react";
import { toast } from "sonner";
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
import { Campo, CAMPO } from "@/components/tela/Campo";
import { useAnonymizeContact } from "@/hooks/contacts/useAnonymizeContact";

interface Props {
  contactId: string;
  nome: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

const CONFIRM_TEXT = "APAGAR";

export function AnonymizeDialog({ contactId, nome, open, onOpenChange }: Props) {
  const t = useT();
  const anon = useAnonymizeContact();
  const [step, setStep] = useState<1 | 2>(1);
  const [justification, setJustification] = useState("");
  const [confirm, setConfirm] = useState("");

  function reset() {
    setStep(1);
    setJustification("");
    setConfirm("");
  }

  async function handleSubmit() {
    try {
      const res = await anon.mutateAsync({
        contact_id: contactId,
        justification: justification.trim(),
      });
      // Três desfechos, e o do meio existia sem nome: uma cascata retomada —
      // leads e atividades redigidas AGORA, num contato cujo `is_anonymized` já
      // era verdadeiro — dizia "Contato já estava anonimizado.", que é a frase
      // que descreve o DEFEITO. O toast afirmava que nada tinha acontecido no
      // exato momento em que a redação pendente acabara de acontecer.
      if (res.data.action === "resumed") {
        toast.success(t("O que faltava foi apagado agora."));
      } else if (res.data.action === "already_anonymized") {
        toast.info(t("Os dados já estavam apagados, e não faltava nada."));
      } else {
        toast.success(t("Dados pessoais apagados."));
      }
      reset();
      onOpenChange(false);
    } catch {
      // hook handles toast
    }
  }

  function handleOpenChange(v: boolean) {
    if (!v) reset();
    onOpenChange(v);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        {step === 1 ? (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (justification.trim().length >= 10) setStep(2);
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("Apagar os dados pessoais de {nome}?").replace("{nome}", nome)}</DialogTitle>
              <DialogDescription>{t("Use quando a própria pessoa pedir. Não dá para desfazer.")}</DialogDescription>
            </DialogHeader>
            <ul className="m-0 grid list-disc gap-1 pl-5">
              <li>{t("nome, telefone, e-mail, documento, fotos e áudios são apagados")}</li>
              <li>{t("as datas e os valores ficam, sem o nome")}</li>
            </ul>
            <Campo nome={t("Por que está apagando?")} para="anon-justif" ajuda={t("Pelo menos 10 letras.")}>
              <textarea
                id="anon-justif"
                rows={3}
                className={CAMPO}
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                placeholder={t("Ex.: pedido por e-mail em 28 de dezembro")}
              />
            </Campo>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                {t("Cancelar")}
              </Button>
              <Button type="submit" variant="destructive" disabled={justification.trim().length < 10}>
                {t("Continuar")}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (confirm === CONFIRM_TEXT && !anon.isPending) void handleSubmit();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("Última confirmação")}</DialogTitle>
              <DialogDescription>
                {t("Para apagar, digite {palavra} no campo abaixo.").replace("{palavra}", CONFIRM_TEXT)}
              </DialogDescription>
            </DialogHeader>
            <Campo nome={t("Confirmação")} para="anon-confirm">
              <input
                id="anon-confirm"
                className={CAMPO}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder={CONFIRM_TEXT}
                autoComplete="off"
              />
            </Campo>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStep(1)} disabled={anon.isPending}>
                {t("Voltar")}
              </Button>
              <Button type="submit" variant="destructive" disabled={confirm !== CONFIRM_TEXT || anon.isPending}>
                {anon.isPending ? t("Apagando…") : t("Apagar para sempre")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

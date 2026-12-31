"use client";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { useSnoozeConversation } from "@/hooks/inbox/useSnoozeConversation";

const lembreteAtivo = (ate: string | null) => ate != null && new Date(ate).getTime() > Date.now();

/**
 * O item do menu. O diálogo mora FORA do menu (`DialogoLembrar`): modal dentro
 * de modal esconde a página de quem usa leitor de tela.
 */
export function ItemLembrar({
  conversationId,
  snoozeUntil,
  onAbrir,
}: {
  conversationId: string;
  snoozeUntil: string | null;
  onAbrir: () => void;
}) {
  const t = useT();
  const { cancel } = useSnoozeConversation();
  const ativo = lembreteAtivo(snoozeUntil);
  return (
    <DropdownMenuItem
      data-testid="acao-lembrar"
      disabled={cancel.isPending}
      title={
        ativo
          ? t("Traz a conversa de volta agora, sem esperar o horário.")
          : t("Tira a conversa da fila até o horário escolhido; depois ela volta sozinha.")
      }
      onSelect={() => (ativo ? cancel.mutate({ conversation_id: conversationId }) : onAbrir())}
    >
      {ativo ? t("Cancelar lembrete") : t("Lembrar mais tarde")}
    </DropdownMenuItem>
  );
}

/** As três saídas de um toque. "Hoje à tarde" só existe enquanto a tarde não chegou. */
export function atalhosDeLembrete(agora: Date): { rotulo: string; quando: Date }[] {
  const as = (dias: number, hora: number) => {
    const d = new Date(agora);
    d.setDate(d.getDate() + dias);
    d.setHours(hora, 0, 0, 0);
    return d;
  };
  const daquiA = (horas: number) => new Date(agora.getTime() + horas * 3600_000);
  return [
    { rotulo: "Daqui a 1 hora", quando: daquiA(1) },
    agora.getHours() < 13
      ? { rotulo: "Hoje à tarde", quando: as(0, 14) }
      : { rotulo: "Daqui a 3 horas", quando: daquiA(3) },
    { rotulo: "Amanhã cedo", quando: as(1, 8) },
  ];
}

const hora = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;

/** Monte só enquanto aberto: os horários são contados do instante em que abre. */
export function DialogoLembrar({ conversationId, onFechar }: { conversationId: string; onFechar: () => void }) {
  const t = useT();
  const { snooze } = useSnoozeConversation();
  const [atalhos] = useState(() => atalhosDeLembrete(new Date()));
  const [outro, setOutro] = useState("");
  const [erro, setErro] = useState(false);

  const lembrar = (quando: Date) =>
    snooze.mutate({ conversation_id: conversationId, until: quando.toISOString() }, { onSuccess: onFechar });

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Lembrar mais tarde")}</DialogTitle>
          <DialogDescription>{t("A conversa sai da frente e volta sozinha na hora marcada.")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {atalhos.map((a) => (
            <button
              key={a.rotulo}
              type="button"
              disabled={snooze.isPending}
              onClick={() => lembrar(a.quando)}
              className="flex min-h-[50px] items-baseline justify-between gap-3.5 rounded-[3px_14px_3px_14px] bg-surface-elevated px-4 py-[13px] text-left hover:bg-accent-soft focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <b className="font-[650]">{t(a.rotulo)}</b>
              <small className="text-sm text-text-muted tabular-nums">{hora(a.quando)}</small>
            </button>
          ))}
        </div>
        <form
          id="lembrar-outro-dia"
          onSubmit={(e) => {
            e.preventDefault();
            const quando = new Date(outro);
            if (outro === "" || !(quando.getTime() > Date.now())) return setErro(true);
            lembrar(quando);
          }}
          className="grid gap-1.5"
        >
          <label htmlFor="lembrar-quando" className="font-semibold">
            {t("Outro dia e hora")}
          </label>
          <input
            id="lembrar-quando"
            type="datetime-local"
            value={outro}
            aria-invalid={erro}
            aria-describedby={erro ? "lembrar-erro" : undefined}
            onChange={(e) => {
              setOutro(e.target.value);
              setErro(false);
            }}
            className="quina-p h-11 w-full border-[1.5px] border-border-control bg-surface px-3 text-base text-text outline-hidden focus:border-accent aria-invalid:border-error"
          />
          {erro && (
            <p id="lembrar-erro" role="alert" className="text-sm text-error-fg">
              {t("Escolha um dia e uma hora que ainda não passaram.")}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            {t("Cancelar")}
          </Button>
          <Button type="submit" form="lembrar-outro-dia" disabled={snooze.isPending}>
            {t("Lembrar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

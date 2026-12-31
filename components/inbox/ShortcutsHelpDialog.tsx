"use client";
import { useT } from "@/hooks/i18n/useT";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

const BINDINGS: { keys: string; description: string }[] = [
  { keys: "J", description: "Próxima conversa" },
  { keys: "K", description: "Conversa anterior" },
  { keys: "R", description: "Responder" },
  { keys: "A", description: "Assumir" },
  { keys: "E", description: "Fechar conversa" },
  { keys: "Enter", description: "Enviar a mensagem" },
  { keys: "Shift + Enter", description: "Quebrar linha sem enviar" },
  { keys: "?", description: "Ver esta lista" },
];

export function ShortcutsHelpDialog({ open, onOpenChange }: Props) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Atalhos do teclado")}</DialogTitle>
          <DialogDescription>{t("Para atender sem usar o mouse.")}</DialogDescription>
        </DialogHeader>
        <dl>
          {BINDINGS.map((b) => (
            <div key={b.keys} className="flex min-h-11 items-center justify-between gap-4 border-b border-border last:border-0">
              <dt>{t(b.description)}</dt>
              <dd>
                <kbd className="rounded-[3px_9px_3px_9px] bg-surface-elevated px-3 py-1 font-sans text-sm font-semibold">{b.keys}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import type { ReactNode } from "react";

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

export interface OpcaoDaEscolha {
  id: string;
  nome: string;
  /** Uma frase curta à direita: "Responsável agora", "Marca como ganho". */
  detalhe?: string;
  testId?: string;
}

/** As opções uma embaixo da outra. Tocar numa delas já resolve. */
export function Opcoes({
  opcoes,
  ocupado,
  aoEscolher,
}: {
  opcoes: readonly OpcaoDaEscolha[];
  ocupado?: boolean;
  aoEscolher: (id: string) => void;
}) {
  return (
    <div className="grid gap-2">
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          disabled={ocupado}
          data-testid={o.testId}
          onClick={() => aoEscolher(o.id)}
          className="flex min-h-[50px] items-baseline justify-between gap-3.5 rounded-[3px_14px_3px_14px] bg-accent-50 px-4 py-[13px] text-left hover:bg-cta-leve focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-60 max-md:flex-col max-md:gap-0.5 dark:bg-accent-soft"
        >
          <span className="min-w-0 font-semibold wrap-anywhere">{o.nome}</span>
          {o.detalhe && <span className="text-sm text-text-muted md:text-right">{o.detalhe}</span>}
        </button>
      ))}
    </div>
  );
}

/** Janela de uma pergunta só, sem botão de confirmar: a resposta é o próprio toque. */
export function EscolhaNaJanela({
  aberto,
  aoFechar,
  titulo,
  frase,
  opcoes,
  ocupado,
  aoEscolher,
  testId,
  children,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  frase?: string;
  opcoes: readonly OpcaoDaEscolha[];
  ocupado?: boolean;
  aoEscolher: (id: string) => void;
  testId?: string;
  /** Depois das opções, como um link para a lista inteira. */
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent data-testid={testId} {...(frase ? {} : { "aria-describedby": undefined })}>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {frase && <DialogDescription>{frase}</DialogDescription>}
        </DialogHeader>
        <Opcoes opcoes={opcoes} ocupado={ocupado} aoEscolher={aoEscolher} />
        {children}
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

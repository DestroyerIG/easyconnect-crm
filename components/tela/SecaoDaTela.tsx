"use client";

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

import { Switch } from "@/components/ui/switch";

/** Um bloco de formulário: do que se trata à esquerda, os campos à direita. No celular, um embaixo do outro. */
export function SecaoDaTela({
  titulo,
  frase,
  testId,
  children,
}: {
  titulo: string;
  frase?: ReactNode;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <section
      data-testid={testId}
      className="quina grid items-start gap-3.5 border border-border bg-surface px-4 py-5 shadow-sm md:grid-cols-[minmax(200px,290px)_minmax(0,600px)] md:gap-8 md:px-7 md:py-[26px]"
    >
      <div>
        <h2 className="mb-1 font-display text-[23px] leading-[1.15] font-semibold">{titulo}</h2>
        {frase ? <div className="text-[14.5px] text-text-muted">{frase}</div> : null}
      </div>
      <div className="grid min-w-0 gap-4">{children}</div>
    </section>
  );
}

/** Uma escolha de ligar e desligar: o interruptor, o que ele faz e o que muda. */
export function Liga({
  id,
  nome,
  marcado,
  desligado,
  aoMudar,
  testId,
  children,
}: {
  id: string;
  nome: string;
  marcado: boolean;
  desligado?: boolean;
  aoMudar: (v: boolean) => void;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("flex gap-3.5 max-md:min-h-11", children ? "items-start" : "items-center")} data-testid={testId}>
      <Switch id={id} checked={marcado} disabled={desligado} onCheckedChange={aoMudar} aria-label={nome} />
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block font-semibold">
          {nome}
        </label>
        {children ? <div className="text-[13.5px] text-text-muted">{children}</div> : null}
      </div>
    </div>
  );
}

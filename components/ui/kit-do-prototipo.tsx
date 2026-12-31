/**
 * Kit do protótipo (`assets/kit.js`) que várias telas repetem, promovido da
 * frente "operação" (`components/operacao/kit.tsx`) para `components/ui`,
 * idêntico: `CartaoDoKit` (K.card), `BuscaDoKit` (K.search) e
 * `BolinhaDaEtiqueta` (a bolinha da etiqueta).
 */
import * as React from "react";

import { cn } from "@/lib/utils";
import { MagnifyingGlass } from "@/lib/ui/icons";

/** O quadro com título das telas. */
export function CartaoDoKit({
  titulo,
  subtitulo,
  acao,
  children,
  semRecuo,
  className,
  ...resto
}: {
  titulo?: React.ReactNode;
  subtitulo?: React.ReactNode;
  acao?: React.ReactNode;
  children?: React.ReactNode;
  semRecuo?: boolean;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  return (
    <section
      className={cn(
        "quina grid gap-3 border border-border bg-surface shadow-sm",
        semRecuo ? "overflow-hidden" : "px-4 py-[18px] md:px-6 md:py-[22px]",
        className,
      )}
      {...resto}
    >
      {titulo || acao ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {titulo ? (
            <h2 className="font-display text-[23px] leading-[1.15] font-semibold">{titulo}</h2>
          ) : (
            <span />
          )}
          {acao}
        </div>
      ) : null}
      {subtitulo ? <p className="-mt-1 text-text-muted">{subtitulo}</p> : null}
      {children}
    </section>
  );
}

/** `T(texto, tom, 1)` do protótipo: a bolinha antes do texto da etiqueta. */
export function BolinhaDaEtiqueta() {
  return <span className="size-[7px] shrink-0 rounded-full bg-current" aria-hidden />;
}

/**
 * `K.search` do protótipo (`.search.tb-search`): lupa à esquerda, campo com o
 * fundo `surface-2` e sem borda, até 360px de largura.
 */
export function BuscaDoKit({
  rotulo,
  valor,
  aoMudar,
  className,
  testId,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  className?: string;
  /** O `data-testid` do campo, quando a tela já tinha um (curso, e2e). */
  testId?: string;
}) {
  return (
    <div className={cn("relative w-full max-w-[360px]", className)}>
      <MagnifyingGlass
        size={16}
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle"
      />
      <input
        type="search"
        aria-label={rotulo}
        placeholder={rotulo}
        autoComplete="off"
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        data-testid={testId}
        className="h-10 w-full rounded-sm border border-transparent bg-surface-elevated pl-[38px] pr-3 text-sm text-text placeholder:text-text-subtle hover:border-border-strong focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent-500"
      />
    </div>
  );
}

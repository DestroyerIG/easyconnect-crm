"use client";

import type { ReactNode } from "react";

import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

/** A caixa de todo campo: 44px, a quina da marca e o anel azul no foco. */
export const CAMPO =
  "w-full min-h-11 rounded-[4px_12px_4px_12px] border border-border-control bg-surface px-3 py-2 text-base text-text outline-hidden placeholder:text-text-subtle focus:border-cta focus:ring-[3px] focus:ring-cta-leve aria-[invalid=true]:border-error disabled:cursor-not-allowed disabled:bg-surface-elevated disabled:text-text-subtle";

export const NOME_DO_CAMPO = "mb-[5px] block font-semibold";

/** Um campo de formulário: nome em cima, a caixa e, se preciso, uma ajuda curta. */
export function Campo({
  nome,
  para,
  opcional,
  ajuda,
  children,
}: {
  nome: string;
  /** `id` da caixa. */
  para: string;
  opcional?: boolean;
  ajuda?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <div>
      <label htmlFor={para} className={NOME_DO_CAMPO}>
        {nome}
        {opcional ? ` (${t("opcional")})` : null}
      </label>
      {children}
      {ajuda ? <div className="mt-1 text-sm text-text-muted">{ajuda}</div> : null}
    </div>
  );
}

/** Escolha entre poucas opções, todas à vista. */
export function Segmento<V extends string>({
  nome,
  opcoes,
  valor,
  aoMudar,
  testId,
}: {
  nome: string;
  opcoes: readonly { valor: V; nome: string }[];
  valor: V;
  aoMudar: (valor: V) => void;
  testId?: string;
}) {
  return (
    <fieldset data-testid={testId}>
      <legend className={NOME_DO_CAMPO}>{nome}</legend>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-[4px_14px_4px_14px] bg-accent-50 dark:bg-accent-soft p-1">
        {opcoes.map((o) => (
          <button
            key={o.valor}
            type="button"
            aria-pressed={o.valor === valor}
            data-testid={testId ? `${testId}-${o.valor}` : undefined}
            onClick={() => aoMudar(o.valor)}
            className={cn(
              "min-h-9 rounded-[3px_11px_3px_11px] px-3.5 font-semibold max-md:min-h-11",
              "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              o.valor === valor ? "bg-cta text-cta-foreground" : "text-text-muted hover:text-text",
            )}
          >
            {o.nome}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Os campos que quase ninguém precisa, atrás de "Mais opções". */
export function MaisOpcoes({
  children,
  testId,
  nome,
  aberto,
}: {
  children: ReactNode;
  testId?: string;
  nome?: string;
  /** Já nasce aberto, quando há algo ali pedindo atenção. */
  aberto?: boolean;
}) {
  const t = useT();
  return (
    <details data-testid={testId} className="group" open={aberto}>
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-sm font-semibold text-cta-forte focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="font-display text-[22px] leading-none group-open:hidden">
          +
        </span>
        <span aria-hidden className="hidden font-display text-[22px] leading-none group-open:inline">
          –
        </span>
        {nome ?? t("Mais opções")}
      </summary>
      <div className="grid gap-4 pt-2">{children}</div>
    </details>
  );
}

/** Uma linha de ação dentro de janela: o que fazer e, à direita, um detalhe. */
export const LINHA_DE_ACAO =
  "flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[3px_14px_3px_14px] bg-accent-50 dark:bg-accent-soft px-4 text-left font-semibold hover:bg-cta-leve focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-text-subtle disabled:hover:bg-accent-soft";

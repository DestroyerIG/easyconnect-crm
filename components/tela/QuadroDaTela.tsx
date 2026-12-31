import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Um quadro com título. `calmo` é o azul-claro, sem borda, para o que só se consulta. */
export function QuadroDaTela({
  titulo,
  frase,
  aoLado,
  calmo,
  className,
  children,
  ...resto
}: {
  titulo?: ReactNode;
  frase?: ReactNode;
  /** Um selo ou botão na linha do título. */
  aoLado?: ReactNode;
  calmo?: boolean;
  children?: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "title">) {
  return (
    <section
      className={cn(
        "quina min-w-0 border px-4 py-[18px] md:px-6 md:py-[22px]",
        calmo ? "border-transparent bg-[color-mix(in_srgb,var(--color-accent-100)_62%,var(--color-accent-50))] dark:bg-[#1e2c60]" : "border-border bg-surface shadow-sm",
        className,
      )}
      {...resto}
    >
      {titulo || aoLado ? (
        <div className="mb-1.5 flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
          <div className="min-w-0">
            {titulo ? <h2 className="font-display text-[23px] leading-[1.15] font-semibold">{titulo}</h2> : null}
            {frase ? <p className="mt-1 text-text-muted">{frase}</p> : null}
          </div>
          {aoLado}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Nome à esquerda, valor à direita: a ficha de consulta. Valor vazio some. */
export function DadosEmPares({ pares, className }: { pares: readonly (readonly [string, ReactNode])[]; className?: string }) {
  return (
    <dl className={cn("m-0 grid gap-[9px]", className)}>
      {pares
        .filter(([, valor]) => valor !== null && valor !== undefined && valor !== "" && valor !== false)
        .map(([nome, valor]) => (
          <div key={nome} className="flex items-baseline justify-between gap-3.5">
            <dt className="flex-none text-text-muted">{nome}</dt>
            <dd className="m-0 min-w-0 text-right font-semibold wrap-anywhere">{valor}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Uma linha de lista: o quê, um detalhe embaixo e, à direita, a situação ou a ação. */
export function LinhaDaLista({
  titulo,
  detalhe,
  children,
  aoAbrir,
  rotuloDeAbrir,
  desligada,
  testId,
}: {
  titulo: ReactNode;
  detalhe?: ReactNode;
  children?: ReactNode;
  /** A linha toda vira um botão. */
  aoAbrir?: () => void;
  rotuloDeAbrir?: string;
  desligada?: boolean;
  testId?: string;
}) {
  const miolo = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold wrap-anywhere">{titulo}</span>
        {detalhe ? <span className="block text-sm text-text-muted wrap-anywhere">{detalhe}</span> : null}
      </span>
      {children}
    </>
  );
  const linha = "flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left";
  return (
    <li className="border-b border-border last:border-b-0" data-testid={testId}>
      {aoAbrir ? (
        <button
          type="button"
          className={cn(
            linha,
            "rounded-sm hover:bg-accent-soft/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
          )}
          aria-label={rotuloDeAbrir}
          disabled={desligada}
          onClick={aoAbrir}
        >
          {miolo}
        </button>
      ) : (
        <div className={linha}>{miolo}</div>
      )}
    </li>
  );
}

/** Os números de cima, lado a lado numa faixa só. */
export function NumerosDaTela({ numeros }: { numeros: readonly { nome: string; valor: ReactNode; detalhe?: ReactNode }[] }) {
  return (
    <dl className="quina m-0 grid grid-cols-2 overflow-hidden border border-border bg-surface shadow-sm md:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
      {numeros.map((n) => (
        <div
          key={n.nome}
          className="min-w-0 border-border px-4 py-3.5 max-md:last:odd:col-span-full max-md:[&:nth-child(n+3)]:border-t md:px-[22px] md:py-[18px] md:[&+div]:border-l"
        >
          <dt className="text-sm font-semibold">{n.nome}</dt>
          <dd className="m-0 my-0.5 font-display text-[27px] leading-[1.1] font-semibold wrap-anywhere tabular-nums md:text-[36px]">{n.valor}</dd>
          {n.detalhe ? <dd className="m-0 text-[13.5px] text-text-muted">{n.detalhe}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

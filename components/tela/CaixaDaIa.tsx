import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** O que a IA percebeu e pede confirmação: a frase à esquerda, os botões à direita (no celular, embaixo). */
export function CaixaDaIa({
  titulo,
  acoes,
  className,
  children,
  ...resto
}: { titulo: ReactNode; acoes?: ReactNode; children?: ReactNode } & Omit<HTMLAttributes<HTMLElement>, "title">) {
  return (
    <section
      className={cn(
        "quina-p flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 bg-[#ddf6ff] px-4 py-3.5 dark:bg-[#0c4061]",
        className,
      )}
      {...resto}
    >
      <div className="min-w-0 max-md:basis-full md:flex-1">
        <h2 className="font-semibold">{titulo}</h2>
        {children}
      </div>
      {acoes ? <div className="flex flex-wrap gap-2 max-md:w-full max-md:[&>*]:min-h-11 max-md:[&>*]:flex-1 max-md:[&>*]:px-2">{acoes}</div> : null}
    </section>
  );
}

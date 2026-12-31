"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { CaretLeft } from "@/lib/ui/icons";

export const TITULO_DA_TELA = "font-display text-[31px] leading-[1.05] font-semibold text-balance md:text-[38px]";

/** O topo de toda tela: de onde veio, o nome, uma frase e as ações (que no celular ocupam a linha). */
export function TopoDaTela({
  titulo,
  frase,
  voltar,
  children,
}: {
  titulo: ReactNode;
  frase?: ReactNode;
  voltar?: { href: string; nome: string };
  /** Botões. No celular dividem a largura; os de ícone ficam do tamanho deles. */
  children?: ReactNode;
}) {
  return (
    <header>
      {voltar && (
        <Link
          href={voltar.href}
          className="mb-1 -ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-sm pr-2 font-semibold text-cta-forte underline-offset-4 hover:underline max-md:min-h-11"
        >
          <CaretLeft size={16} weight="bold" aria-hidden />
          {voltar.nome}
        </Link>
      )}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-[1_1_320px] max-md:basis-full">
          <h1 className={TITULO_DA_TELA}>
            {titulo}
          </h1>
          {frase && <div className="mt-1 max-w-[68ch] text-[15px] text-text-muted md:text-base">{frase}</div>}
        </div>
        {children && (
          <div className="flex items-center gap-2.5 max-md:w-full max-md:[&>:not([data-so-icone])]:min-h-[46px] max-md:[&>:not([data-so-icone])]:min-w-0 max-md:[&>:not([data-so-icone])]:flex-1 max-md:[&>:not([data-so-icone])]:px-2 max-md:[&>:not([data-so-icone])]:leading-tight max-md:[&>:not([data-so-icone])]:whitespace-normal">
            {children}
          </div>
        )}
      </div>
    </header>
  );
}

/** O botão quadrado "…" que abre o menu da tela. Use dentro de `DropdownMenuTrigger asChild`. */
export const BOTAO_MAIS =
  "grid size-[42px] flex-none [&_svg]:size-7 place-items-center rounded-[4px_14px_4px_14px] bg-surface text-cta-forte shadow-[inset_0_0_0_1.5px_var(--color-accent-200)] hover:bg-accent-soft focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring max-md:size-[46px] dark:shadow-[inset_0_0_0_1.5px_var(--color-border-control)]";

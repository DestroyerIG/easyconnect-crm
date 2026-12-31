"use client";

import type { MouseEvent } from "react";

import { cn } from "@/lib/utils";

/** A caixa de marcar do funil, com a quina da marca. É uma caixa de verdade, desenhada por cima. */
export function CaixaDeEscolha({
  marcada,
  parcial = false,
  rotulo,
  desligada,
  noAzul = false,
  aoClicar,
}: {
  marcada: boolean;
  /** Alguns marcados, mas não todos. */
  parcial?: boolean;
  rotulo: string;
  desligada?: boolean;
  /** Sobre um pedaço da fita: a caixa é clara e o fundo aparece. */
  noAzul?: boolean;
  aoClicar: (e: MouseEvent<HTMLInputElement>) => void;
}) {
  const cheia = marcada || parcial;
  return (
    <span className="relative grid size-6 flex-none place-items-center">
      <input
        type="checkbox"
        checked={marcada}
        ref={(el) => {
          if (el) el.indeterminate = parcial;
        }}
        disabled={desligada}
        aria-label={rotulo}
        onClick={aoClicar}
        onChange={() => {}}
        className={cn(
          "peer absolute inset-0 m-0 size-6 cursor-pointer appearance-none rounded-[2px_8px_2px_8px] border-2 disabled:cursor-default disabled:opacity-50 max-lg:before:absolute max-lg:before:-inset-2.5",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-hidden",
          noAzul
            ? "border-current bg-transparent"
            : cheia
              ? "border-cta bg-cta"
              : "border-border-control bg-surface",
        )}
      />
      {cheia && (
        <svg
          viewBox="0 0 16 16"
          aria-hidden
          className={cn("pointer-events-none relative size-3.5", !noAzul && "text-cta-foreground")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
        >
          {marcada ? <path d="m3 8.5 3.2 3.2L13 4.8" /> : <path d="M3.5 8h9" />}
        </svg>
      )}
    </span>
  );
}

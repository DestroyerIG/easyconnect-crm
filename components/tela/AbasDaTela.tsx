"use client";

import { cn } from "@/lib/utils";

/** As partes de uma tela, sublinhadas. No celular rolam de lado até a borda. */
export function AbasDaTela<V extends string>({
  rotulo,
  abas,
  atual,
  aoMudar,
}: {
  rotulo: string;
  abas: readonly { id: V; nome: string }[];
  atual: V;
  aoMudar: (id: V) => void;
}) {
  return (
    <nav
      aria-label={rotulo}
      className="flex gap-0.5 overflow-x-auto border-b border-[#d3dffa] [scrollbar-width:none] max-md:-mx-4 max-md:px-2 dark:border-border [&::-webkit-scrollbar]:hidden"
    >
      {abas.map((a) => (
        <button
          key={a.id}
          type="button"
          data-testid={`aba-${a.id}`}
          aria-current={a.id === atual ? "page" : undefined}
          onClick={(e) => {
            aoMudar(a.id);
            e.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" });
          }}
          className={cn(
            "min-h-11 flex-none border-b-[3px] px-3.5 font-semibold focus-visible:rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            a.id === atual ? "border-cta-forte text-cta-forte" : "border-transparent text-text-muted hover:text-text",
          )}
        >
          {a.nome}
        </button>
      ))}
    </nav>
  );
}

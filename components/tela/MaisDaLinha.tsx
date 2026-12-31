"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DotsThree } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

/** O "…" no fim de uma linha de lista. Sem itens, não aparece. */
export function MaisDaLinha({
  rotulo,
  itens,
}: {
  /** "Ações de Elisa Prates": diz de quem é o menu. */
  rotulo: string;
  itens: readonly { nome: string; perigo?: boolean; aoEscolher: () => void }[];
}) {
  if (itens.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={rotulo}
          className="-mr-2 grid size-9 flex-none place-items-center rounded-full text-text-muted hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:size-11"
        >
          <DotsThree size={22} weight="bold" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {itens.map((i) => (
          <DropdownMenuItem key={i.nome} className={cn("min-h-11", i.perigo && "text-error-fg")} onSelect={i.aoEscolher}>
            {i.nome}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

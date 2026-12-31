"use client";

import type { ReactNode } from "react";

import { useT } from "@/hooks/i18n/useT";
import { MagnifyingGlass } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

/** Um filtro pronto. Ligado, ganha `FILTRO_LIGADO`. */
export const FILTRO =
  "min-h-11 flex-none rounded-[19px] px-3.5 text-[15px] font-medium whitespace-nowrap text-text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden md:min-h-[38px]";
export const FILTRO_LIGADO = "bg-accent-soft font-semibold text-cta-forte";

/**
 * A busca e os filtros prontos em cima de uma lista. No celular a linha rola de
 * lado, com a borda da tela, em vez de quebrar.
 */
export function FiltrosDaTela<F extends string>({
  busca,
  aoBuscar,
  rotuloDaBusca,
  filtros,
  atual,
  aoEscolher,
  rotuloDosFiltros,
  children,
}: {
  busca: string;
  aoBuscar: (texto: string) => void;
  /** O que se busca, para o leitor de tela. */
  rotuloDaBusca: string;
  filtros: readonly { id: F; nome: string; quantos?: number }[];
  atual: F;
  aoEscolher: (id: F) => void;
  rotuloDosFiltros: string;
  /** O que vem depois dos filtros prontos, como "Mais filtros". */
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-2 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:py-0.5 max-md:[scrollbar-width:none] md:flex-wrap">
      <label className="quina-p flex h-11 w-[190px] flex-none items-center gap-2.5 border border-border bg-surface px-3.5 shadow-sm focus-within:border-cta focus-within:ring-2 focus-within:ring-ring md:h-[42px] md:w-[300px]">
        <MagnifyingGlass size={18} aria-hidden className="flex-none" />
        <input
          type="search"
          value={busca}
          onChange={(e) => aoBuscar(e.target.value)}
          placeholder={t("Buscar")}
          aria-label={rotuloDaBusca}
          className="min-w-0 flex-1 bg-transparent text-base outline-hidden placeholder:text-text-muted md:text-[15px]"
        />
      </label>
      <div role="group" aria-label={rotuloDosFiltros} className="flex gap-1 md:flex-wrap">
        {filtros.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.id === atual}
            data-testid={`aba-${f.id}`}
            onClick={() => aoEscolher(f.id)}
            className={cn(
              FILTRO,
              f.id === atual && FILTRO_LIGADO,
            )}
          >
            {f.nome}
            {f.quantos !== undefined && (
              <>
                {" "}
                <span data-testid={`contador-${f.id}`} className="tabular-nums">
                  {f.quantos}
                </span>
              </>
            )}
          </button>
        ))}
        {children}
      </div>
    </div>
  );
}

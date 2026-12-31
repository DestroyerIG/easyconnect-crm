"use client";
import type { RefObject } from "react";
import { useT } from "@/hooks/i18n/useT";
import { CaretDown, MagnifyingGlass, X } from "@/lib/ui/icons";

const BOTAO =
  "quina-p grid size-11 shrink-0 place-items-center bg-cta-leve text-cta-forte hover:brightness-95 disabled:opacity-45";

/** A busca dentro da conversa, no lugar da fita: o termo, "1 de 2" e as setas. */
export function BuscaNaConversa({
  campoRef,
  termo,
  posicao,
  total,
  onTermo,
  onAndar,
  onFechar,
}: {
  campoRef: RefObject<HTMLInputElement | null>;
  termo: string;
  /** 1 é a primeira ocorrência, a mais antiga. */
  posicao: number;
  total: number;
  onTermo: (termo: string) => void;
  onAndar: (passo: 1 | -1) => void;
  onFechar: () => void;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-1.5">
      <label className="quina-p flex h-11 min-w-0 flex-1 items-center gap-2.5 border-[1.5px] border-border-control bg-surface px-3 focus-within:border-accent">
        <MagnifyingGlass size={18} className="shrink-0" aria-hidden />
        <input
          ref={campoRef}
          type="search"
          autoFocus
          className="min-w-0 flex-1 bg-transparent text-base outline-hidden placeholder:text-text-muted"
          aria-label={t("Buscar nesta conversa")}
          placeholder={t("Buscar nesta conversa")}
          value={termo}
          onChange={(e) => onTermo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onFechar();
            if (e.key === "Enter") onAndar(e.shiftKey ? 1 : -1);
          }}
        />
      </label>
      <span role="status" className="whitespace-nowrap text-text-muted tabular-nums">
        {termo.trim() ? (total ? `${posicao} ${t("de")} ${total}` : t("Nada")) : ""}
      </span>
      <button type="button" className={BOTAO} disabled={!total} aria-label={t("Resultado anterior")} onClick={() => onAndar(-1)}>
        <CaretDown size={18} className="rotate-180" aria-hidden />
      </button>
      <button type="button" className={BOTAO} disabled={!total} aria-label={t("Próximo resultado")} onClick={() => onAndar(1)}>
        <CaretDown size={18} aria-hidden />
      </button>
      <button type="button" className={BOTAO} aria-label={t("Fechar busca")} onClick={onFechar}>
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}

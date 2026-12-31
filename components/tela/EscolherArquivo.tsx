"use client";

import { useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

/** A área de arquivo: clicar, usar o teclado ou arrastar até aqui. */
export function EscolherArquivo({
  id,
  nome,
  aceita,
  arquivo,
  detalhe,
  desligado,
  aoEscolher,
}: {
  id: string;
  /** Que arquivo é, para o leitor de tela. */
  nome: string;
  aceita: string;
  arquivo: File | null;
  /** Embaixo do nome do arquivo escolhido. */
  detalhe?: string;
  desligado?: boolean;
  aoEscolher: (arquivo: File) => void;
}) {
  const t = useT();
  const [porCima, setPorCima] = useState(false);
  return (
    <div>
      <input
        id={id}
        type="file"
        accept={aceita}
        aria-label={nome}
        disabled={desligado}
        className="peer sr-only"
        onChange={(e) => {
          const escolhido = e.target.files?.[0];
          e.target.value = ""; // o mesmo arquivo corrigido precisa disparar de novo
          if (escolhido) aoEscolher(escolhido);
        }}
      />
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setPorCima(true);
        }}
        onDragLeave={() => setPorCima(false)}
        onDrop={(e) => {
          e.preventDefault();
          setPorCima(false);
          const solto = e.dataTransfer.files[0];
          if (solto && !desligado) aoEscolher(solto);
        }}
        className={cn(
          "quina grid min-h-[104px] cursor-pointer place-content-center border-2 border-dashed border-accent-300 bg-accent-50 px-4 py-5 text-center hover:bg-cta-leve peer-focus-visible:ring-2 peer-focus-visible:ring-ring dark:border-border-control dark:bg-accent-soft",
          porCima && "border-cta bg-cta-leve",
          desligado && "cursor-wait opacity-60",
        )}
      >
        <b className="font-display text-xl leading-tight font-semibold wrap-anywhere text-cta-forte">
          {arquivo?.name ?? t("Escolher o arquivo")}
        </b>
        <small className="text-[15px] text-text-muted">
          {arquivo ? (detalhe ?? t("Clique para trocar")) : t("Ou arraste até aqui")}
        </small>
      </label>
    </div>
  );
}

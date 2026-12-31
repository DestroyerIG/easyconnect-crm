"use client";

import { forwardRef, type InputHTMLAttributes } from "react";

import { CAMPO } from "@/components/tela/Campo";
import { formatValorDoNegocio, parseReaisToCents, simboloDaMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

/** O valor gravado do jeito que a pessoa digitaria: "1.290,00". */
export function valorParaDigitar(cents: number | null | undefined, moeda: string): string {
  if (cents === null || cents === undefined) return "";
  const escrito = formatValorDoNegocio(cents, moeda).replace(/[^\d.,]/g, "");
  // Só vale se voltar ao MESMO número: salvar sem mexer não pode mudar o valor.
  return parseReaisToCents(escrito, moeda) === cents ? escrito : (cents / 100).toFixed(2).replace(".", ",");
}

/** A caixa de dinheiro: o símbolo da moeda já dentro, e só o número para digitar. */
export const CampoDeDinheiro = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { moeda: string }
>(function CampoDeDinheiro({ moeda, className, ...props }, ref) {
  return (
    <div
      className={cn(
        CAMPO,
        "flex items-center gap-1.5 py-0 focus-within:border-cta focus-within:ring-[3px] focus-within:ring-cta-leve has-[[aria-invalid=true]]:border-error",
      )}
    >
      <span aria-hidden className="flex-none text-text-muted">
        {simboloDaMoeda(moeda)}
      </span>
      <input
        ref={ref}
        inputMode="decimal"
        placeholder="0,00"
        className={cn(
          "min-h-10 w-full min-w-0 bg-transparent text-base text-text outline-hidden placeholder:text-text-subtle",
          className,
        )}
        {...props}
      />
    </div>
  );
});

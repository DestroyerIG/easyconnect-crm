import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A tabela das listas. No computador, colunas; no celular cada linha vira um
 * bloco: as duas primeiras colunas no topo e as outras com o nome do lado.
 */
export function TabelaDaTela<L>({
  colunas,
  linhas,
  chave,
  rotulo,
  testId,
  testIdDaLinha,
  aoAbrir,
}: {
  /**
   * `faixa`: no celular ocupa a linha inteira, sem o nome do lado. `soNoComputador`: some no celular.
   */
  colunas: { nome: string; celula: (linha: L) => ReactNode; numero?: boolean; soLeitor?: boolean; faixa?: boolean; soNoComputador?: boolean }[];
  linhas: readonly L[];
  chave: (linha: L) => string;
  /** Do que é a tabela, para o leitor de tela. */
  rotulo: string;
  testId?: string;
  testIdDaLinha?: (linha: L) => string;
  /** Clicar em qualquer parte da linha. O nome continua sendo o link, para teclado e leitor de tela. */
  aoAbrir?: (linha: L) => void;
}) {
  return (
    <div className="quina overflow-hidden border border-border bg-surface shadow-sm">
      <table className="w-full border-collapse max-md:block" aria-label={rotulo} data-testid={testId}>
        <thead className="max-md:sr-only">
          <tr>
            {colunas.map((c) => (
              <th
                key={c.nome}
                scope="col"
                className={cn(
                  "border-b border-border bg-[#f9fbff] px-[18px] py-[13px] text-left font-display text-[14.5px] leading-tight font-semibold text-text-muted dark:bg-bg",
                  c.numero && "text-right",
                )}
              >
                {c.soLeitor ? <span className="sr-only">{c.nome}</span> : c.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-md:block">
          {linhas.map((l) => (
            <tr
              key={chave(l)}
              data-testid={testIdDaLinha?.(l)}
              onClick={
                aoAbrir &&
                ((e) => {
                  if (!(e.target as Element).closest("a,button,input,[role=menuitem]")) aoAbrir(l);
                })
              }
              className={cn(
                "border-b border-border/70 last:border-b-0 hover:bg-accent-soft/50 max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:gap-x-3 max-md:gap-y-1.5 max-md:px-4 max-md:py-[15px]",
                aoAbrir && "cursor-pointer",
              )}
            >
              {colunas.map((c, i) => {
                const conteudo = c.celula(l);
                return (
                  <td
                    key={c.nome}
                    className={cn(
                      "px-[18px] py-3.5 align-middle max-md:block max-md:p-0 max-md:text-[15px]",
                      c.soNoComputador && "max-md:!hidden",
                      c.numero && "text-right font-display text-[17px] font-semibold whitespace-nowrap tabular-nums",
                      i > 1 && "max-md:col-span-full max-md:flex max-md:justify-between max-md:gap-4 max-md:text-right",
                      i > 1 && (conteudo === null || conteudo === "") && "max-md:hidden",
                    )}
                  >
                    {i > 1 && !c.soLeitor && !c.faixa && (
                      <span aria-hidden className="flex-none font-sans text-[15px] font-normal text-text-muted md:hidden">
                        {c.nome}
                      </span>
                    )}
                    {i > 1 ? <div className={cn("min-w-0", c.faixa && "max-md:flex-1")}>{conteudo}</div> : conteudo}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

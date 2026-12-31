"use client";

import type { ReactNode } from "react";

import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Paginacao } from "@/components/ui/paginacao";
import { Skeleton } from "@/components/ui/skeleton";
import { FILTRO } from "@/components/tela/FiltrosDaTela";
import type { useListaPaginada } from "@/hooks/ui/useListaPaginada";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

/** "Ordenar", no fim da linha dos filtros. */
export function OrdemDaLista({
  ordem,
  aoMudar,
  opcoes,
}: {
  ordem: string;
  aoMudar: (ordem: string) => void;
  opcoes: readonly { valor: string; nome: string }[];
}) {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cn(FILTRO, "text-cta-forte")} data-testid="ordenar-lista">
          {t("Ordenar")}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={ordem} onValueChange={aoMudar}>
          {opcoes.map((o) => (
            <DropdownMenuRadioItem key={o.valor} value={o.valor} className="min-h-11">
              {o.nome}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** O meio de uma lista paginada: carregando, falhou, vazia ou a tabela com a paginação. */
export function CorpoDaLista({
  lista,
  erro,
  vazio,
  children,
}: {
  lista: Pick<ReturnType<typeof useListaPaginada>, "linhas" | "carregando" | "falhou" | "recarregar" | "paginacao">;
  /** A frase quando a leitura falha. */
  erro: string;
  vazio: { titulo: string; frase?: string; acao?: ReactNode };
  children: ReactNode;
}) {
  const t = useT();
  if (lista.falhou) {
    return (
      <QuadroDaTela>
        <p role="alert" className="mb-3 text-error-fg">
          {erro}
        </p>
        <Button variant="outline" size="sm" onClick={() => void lista.recarregar()}>
          {t("Tentar de novo")}
        </Button>
      </QuadroDaTela>
    );
  }
  if (lista.linhas.length === 0) {
    return lista.carregando ? (
      <div role="status" aria-label={t("Carregando…")}>
        <Skeleton className="quina h-64 w-full" />
      </div>
    ) : (
      <QuadroDaTela titulo={vazio.titulo} frase={vazio.frase}>
        {vazio.acao ? <div className="mt-3">{vazio.acao}</div> : null}
      </QuadroDaTela>
    );
  }
  return (
    <>
      <div aria-busy={lista.carregando} className={cn(lista.carregando && "opacity-60")}>
        {children}
      </div>
      {/* Cabe tudo na menor página: não há o que virar nem o que escolher. */}
      {lista.paginacao.total > 20 ? <Paginacao {...lista.paginacao} /> : null}
    </>
  );
}

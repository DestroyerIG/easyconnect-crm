"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import type { Lote } from "@/app/app/imports/_client";
import { DesfazerImportacao } from "@/components/crm-b2b/DesfazerImportacao";
import { CorpoDaLista } from "@/components/tela/CorpoDaLista";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTemPapel } from "@/hooks/auth/useTemPapel";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { useListaPaginada } from "@/hooks/ui/useListaPaginada";
import { problemaDaLinha, type LinhaDaPlanilha } from "@/lib/crm-b2b/problema-da-linha";
import type { MappingField } from "@/lib/crm-b2b/spreadsheet";
import { baixarCsv, montarCsv } from "@/lib/csv/baixar";
import { cn } from "@/lib/utils";

type LoteAberto = Lote & { column_mapping?: Record<string, string> | null };

const ORDEM_DAS_COLUNAS: MappingField[] = [
  "person_name",
  "phone",
  "email",
  "job_title",
  "company_name",
  "trade_name",
  "legal_name",
  "cnpj",
];

/**
 * As linhas que não entraram, com as colunas da planilha original na frente: quem
 * corrige salva e traz de novo o mesmo arquivo.
 */
export function csvDasLinhasComErro(
  linhas: LinhaDaPlanilha[],
  t: (s: string) => string,
  mapa?: Record<string, string> | null,
): string {
  // O banco não guarda a ordem das colunas: as que o CRM usa vêm primeiro.
  const usadas = ORDEM_DAS_COLUNAS.map((campo) => mapa?.[campo]).filter((c): c is string => Boolean(c));
  const colunas = [...new Set([...usadas, ...linhas.flatMap((l) => Object.keys(l.raw_data ?? {}))])];
  return montarCsv([
    [...colunas, t("Linha"), t("Problema"), t("Como resolver"), t("Motivo"), t("De quem é")],
    ...linhas.map((l) => {
      const p = problemaDaLinha(l, t);
      return [
        ...colunas.map((c) => l.raw_data?.[c] ?? ""),
        String(l.row_number),
        p.nome,
        p.comoResolver,
        l.error ?? "",
        l.dono_nome ?? "",
      ];
    }),
  ]);
}

const FORA = "conflict,failed";

export function ImportDetailClient({ id }: { id: string }) {
  const t = useT();
  const quando = useDataEscrita();
  const temPapel = useTemPapel();
  const [filtro, setFiltro] = useState(FORA);
  const [baixando, setBaixando] = useState(false);
  const lista = useListaPaginada<LinhaDaPlanilha>({
    rota: `/api/v1/imports/${id}`,
    ordemInicial: "row_number:asc",
    extras: { status: filtro },
    ler: (data) => (data as { rows?: LinhaDaPlanilha[] } | null)?.rows ?? [],
  });
  const lote = (lista.dados as { batch?: LoteAberto } | null)?.batch;

  if (!lote) {
    return (
      <div className="grid gap-5">
        <TopoDaTela titulo={t("Importação")} voltar={{ href: "/app/imports", nome: t("Importações") }} />
        {lista.falhou ? (
          <QuadroDaTela>
            <p role="alert" className="mb-3 text-error-fg">
              {t("Não consegui abrir esta importação.")}
            </p>
            <Button variant="outline" size="sm" onClick={() => void lista.recarregar()}>
              {t("Tentar de novo")}
            </Button>
          </QuadroDaTela>
        ) : (
          <div role="status" aria-label={t("Carregando…")}>
            <Skeleton className="quina h-64 w-full" />
          </div>
        )}
      </div>
    );
  }

  const entraram = Number(lote.successful_rows ?? 0);
  const ajustar = Number(lote.failed_rows ?? 0);
  const conflitos = Number(lote.conflict_rows ?? 0);
  const deFora = ajustar + conflitos;
  const n = (um: string, varios: string, quantos: number) => (quantos === 1 ? um : varios.replace("{n}", String(quantos)));

  /** Todas as linhas, não só a página que está na tela. */
  async function baixar() {
    if (!lote) return;
    setBaixando(true);
    try {
      const todas: LinhaDaPlanilha[] = [];
      for (let pagina = 1; ; pagina++) {
        const res = await fetch(`/api/v1/imports/${id}?status=${FORA}&page=${pagina}&limit=100&order_by=row_number`);
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json();
        const linhas = (json.data?.rows ?? []) as LinhaDaPlanilha[];
        todas.push(...linhas);
        if (linhas.length === 0 || todas.length >= Number(json.meta?.total ?? 0)) break;
      }
      baixarCsv(`${lote.filename.replace(/\.[^.]+$/, "")}-linhas-com-erro.csv`, csvDasLinhasComErro(todas, t, lote.column_mapping));
    } catch {
      toast.error(t("Não consegui baixar as linhas. Tente de novo."));
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="grid gap-5">
      <TopoDaTela
        titulo={<span className="wrap-anywhere">{lote.filename}</span>}
        frase={[
          lote.undone_at ? `${t("Importação desfeita")}.` : null,
          n(t("1 linha entrou."), t("{n} linhas entraram."), entraram),
          ajustar > 0 ? n(t("1 precisa de ajuste."), t("{n} precisam de ajuste."), ajustar) : null,
          conflitos > 0 ? n(t("1 já existe ou se repete."), t("{n} já existem ou se repetem."), conflitos) : null,
          lote.created_at ? t("Importada em {dia}.").replace("{dia}", quando(lote.created_at)) : null,
        ]
          .filter(Boolean)
          .join(" ")}
        voltar={{ href: "/app/imports", nome: t("Importações") }}
      >
        {!lote.undone_at && lote.status === "completed" && temPapel("admin") ? (
          <DesfazerImportacao batchId={id} onDesfeita={() => void lista.recarregar()} />
        ) : null}
        {deFora > 0 ? (
          <Button variant="outline" disabled={baixando} onClick={() => void baixar()} data-testid="baixar-linhas-com-erro">
            {t("Baixar linhas com erro")}
          </Button>
        ) : null}
        {temPapel("agent") ? (
          <Button asChild>
            <Link href="/app/imports/nova">{deFora > 0 ? t("Tentar de novo") : t("Importar outra planilha")}</Link>
          </Button>
        ) : null}
      </TopoDaTela>

      <div
        role="group"
        aria-label={t("Quais linhas")}
        className="flex gap-1 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]"
      >
        {[
          { id: FORA, nome: t("Com problema") },
          { id: "conflict", nome: t("Já existem ou se repetem") },
          { id: "success", nome: t("Entraram") },
          { id: "", nome: t("Todas") },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.id === filtro}
            className={cn(FILTRO, f.id === filtro && FILTRO_LIGADO)}
            onClick={() => {
              setFiltro(f.id);
              lista.irParaAPrimeira();
            }}
          >
            {f.nome}
          </button>
        ))}
      </div>

      <CorpoDaLista
        lista={lista}
        erro={t("Não consegui ler as linhas.")}
        vazio={
          filtro === FORA
            ? {
                titulo: t("Nenhuma linha com problema"),
                frase: t("Tudo o que estava na planilha entrou."),
                acao: (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setFiltro("");
                      lista.irParaAPrimeira();
                    }}
                  >
                    {t("Ver todas as linhas")}
                  </Button>
                ),
              }
            : { titulo: t("Nenhuma linha aqui") }
        }
      >
        <TabelaDaTela
          rotulo={t("Linhas da planilha")}
          testId="linhas-da-importacao"
          linhas={lista.linhas}
          chave={(l) => l.id}
          colunas={[
            { nome: t("Linha"), celula: (l) => <span className="tabular-nums">{l.row_number}</span> },
            {
              nome: t("Problema"),
              celula: (l) => {
                const p = problemaDaLinha(l, t);
                return <Selo tom={p.tom}>{p.nome}</Selo>;
              },
            },
            {
              nome: t("Valor na planilha"),
              celula: (l) => {
                const { valor } = problemaDaLinha(l, t);
                return valor ? <span className="wrap-anywhere">{valor}</span> : "";
              },
            },
            { nome: t("Como resolver"), celula: (l) => problemaDaLinha(l, t).comoResolver },
          ]}
        />
      </CorpoDaLista>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { CorpoDaLista, OrdemDaLista } from "@/components/tela/CorpoDaLista";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useTemPapel } from "@/hooks/auth/useTemPapel";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { useListaPaginada } from "@/hooks/ui/useListaPaginada";

export interface Lote {
  id: string;
  filename: string;
  status: string;
  successful_rows: number;
  failed_rows: number;
  conflict_rows: number;
  created_at: string;
  undone_at?: string | null;
}

/** Em que pé está a planilha. "Revisar" só quando há linha para alguém corrigir. */
function SituacaoDoLote({ lote }: { lote: Lote }) {
  const t = useT();
  if (lote.undone_at) return <Selo>{t("Desfeita")}</Selo>;
  if (lote.status === "failed") return <Selo tom="espera">{t("Falhou")}</Selo>;
  if (lote.status !== "completed") return <Selo tom="equipe">{t("Em andamento")}</Selo>;
  if (lote.failed_rows > 0) return <Selo tom="espera">{t("Revisar")}</Selo>;
  return <Selo tom="ok">{t("Concluída")}</Selo>;
}

export function ImportsListClient() {
  const t = useT();
  const router = useRouter();
  const quando = useDataEscrita();
  const podeImportar = useTemPapel()("agent");
  const lista = useListaPaginada<Lote>({ rota: "/api/v1/imports", ordemInicial: "created_at:desc" });

  const importar = podeImportar ? (
    <Button asChild>
      <Link href="/app/imports/nova" data-testid="importar-arquivo">
        {t("Importar planilha")}
      </Link>
    </Button>
  ) : null;

  return (
    <div className="grid gap-5">
      <TopoDaTela titulo={t("Importações")} frase={t("Traga planilhas de contatos, empresas e telefones.")}>
        {importar}
      </TopoDaTela>

      <CorpoDaLista
        lista={lista}
        erro={t("Não consegui ler as importações.")}
        vazio={{
          titulo: t("Nenhuma importação ainda"),
          frase: t("Traga sua planilha: ninguém é duplicado, e você vê antes o que entra."),
          acao: importar,
        }}
      >
        <div className="grid gap-3">
          {lista.paginacao.total > 1 ? (
            <div>
              <OrdemDaLista
                ordem={lista.ordem}
                aoMudar={lista.setOrdem}
                opcoes={[
                  { valor: "created_at:desc", nome: t("Mais novas primeiro") },
                  { valor: "created_at:asc", nome: t("Mais antigas primeiro") },
                  { valor: "filename:asc", nome: t("Nome, de A a Z") },
                  { valor: "status:asc", nome: t("Situação") },
                ]}
              />
            </div>
          ) : null}
          <TabelaDaTela
            rotulo={t("Importações")}
            testId="lista-de-importacoes"
            linhas={lista.linhas}
            chave={(l) => l.id}
            aoAbrir={(l) => router.push(`/app/imports/${l.id}`)}
            colunas={[
              {
                nome: t("Arquivo"),
                celula: (l) => (
                  <Link
                    href={`/app/imports/${l.id}`}
                    className="rounded-sm wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                  >
                    {l.filename}
                  </Link>
                ),
              },
              { nome: t("Situação"), celula: (l) => <SituacaoDoLote lote={l} /> },
              { nome: t("Quando"), celula: (l) => quando(l.created_at, { hora: true, perto: true }) },
              { nome: t("Entraram"), numero: true, celula: (l) => l.successful_rows },
              { nome: t("Com erro"), numero: true, celula: (l) => l.failed_rows + l.conflict_rows },
            ]}
          />
        </div>
      </CorpoDaLista>
    </div>
  );
}

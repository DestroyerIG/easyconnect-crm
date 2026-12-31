"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";

export interface FunilArquivadoDaLista {
  id: string;
  nome: string;
  em: string;
  negocios: number;
}

export function FunisArquivadosClient({ funis }: { funis: FunilArquivadoDaLista[] }) {
  const t = useT();
  const escrita = useDataEscrita();
  const router = useRouter();
  const abrir = (f: FunilArquivadoDaLista) => `/app/pipelines/${f.id}`;
  return (
    <>
      <TopoDaTela
        voltar={{ href: "/app/kanban?lista=1", nome: t("Funis") }}
        titulo={t("Funis arquivados")}
        frase={t("Não recebem negócio novo. O histórico continua guardado.")}
      />
      <div className="mt-[22px] max-md:mt-4">
        {funis.length === 0 ? (
          <QuadroDaTela titulo={t("Nenhum funil arquivado")} frase={t("O funil que você arquivar aparece aqui.")} />
        ) : (
          <TabelaDaTela
            rotulo={t("Funis arquivados")}
            testId="arquivados"
            linhas={funis}
            chave={(f) => f.id}
            testIdDaLinha={(f) => `arquivado-${f.id}`}
            aoAbrir={(f) => router.push(abrir(f))}
            colunas={[
              {
                nome: t("Funil"),
                celula: (f) => (
                  <Link
                    href={abrir(f)}
                    data-testid={`abrir-arquivado-${f.id}`}
                    className="font-semibold underline-offset-4 wrap-anywhere hover:underline"
                  >
                    {f.nome}
                  </Link>
                ),
              },
              { nome: t("Arquivado em"), celula: (f) => escrita(f.em) },
              { nome: t("Negócios"), celula: (f) => <span className="tabular-nums">{f.negocios}</span> },
              { nome: t("Abrir"), soLeitor: true, soNoComputador: true, celula: () => <Selo>{t("Abrir")}</Selo> },
            ]}
          />
        )}
      </div>
    </>
  );
}

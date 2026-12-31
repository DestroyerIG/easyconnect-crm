"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { NovaEmpresa } from "@/components/crm-b2b/NovaEmpresa";
import { CorpoDaLista, OrdemDaLista } from "@/components/tela/CorpoDaLista";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useTemPapel } from "@/hooks/auth/useTemPapel";
import { useT } from "@/hooks/i18n/useT";
import { useListaPaginada } from "@/hooks/ui/useListaPaginada";
import type { ResumoDaEmpresa } from "@/lib/crm-b2b/resumo-das-listas";
import { nomeDaEmpresa } from "@/lib/kanban/empresa-no-card";
import { formatSomaDeNegocios } from "@/lib/money";

interface Empresa {
  id: string;
  trade_name: string | null;
  legal_name: string | null;
  cnpj: string | null;
  city: string | null;
  state: string | null;
  registration_status: string | null;
  enrichment_status: string;
  resumo?: ResumoDaEmpresa;
}

type Filtro = "todas" | "clientes" | "negociando";

function SituacaoDaEmpresa({ resumo }: { resumo?: ResumoDaEmpresa }) {
  const t = useT();
  switch (resumo?.situacao) {
    case "cliente":
      return <Selo tom="ok">{t("Cliente")}</Selo>;
    case "ia":
      return <Selo tom="ia">{t("Com a IA")}</Selo>;
    case "negociando":
      return <Selo tom="equipe">{t("Negociando")}</Selo>;
    case "sem_negocio":
      return <Selo>{t("Sem negócio")}</Selo>;
    default:
      return null;
  }
}

export function CompaniesListClient() {
  const t = useT();
  const router = useRouter();
  const podeCriar = useTemPapel()("agent");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [criando, setCriando] = useState(false);
  const lista = useListaPaginada<Empresa>({
    rota: "/api/v1/companies",
    ordemInicial: "updated_at:desc",
    extras: { resumo: "1", situacao: filtro === "todas" ? "" : filtro },
  });

  /** Embaixo do nome: o CNPJ e só o que pede atenção na Receita. */
  function detalhe(e: Empresa): string {
    const receita = e.registration_status?.trim().toLowerCase();
    return [
      e.cnpj,
      receita && receita !== "ativa" ? t("{situacao} na Receita").replace("{situacao}", receita) : null,
      e.enrichment_status === "failed" ? t("consulta do CNPJ falhou") : null,
    ]
      .filter(Boolean)
      .join(", ");
  }

  const novaEmpresa = podeCriar ? <Button onClick={() => setCriando(true)}>{t("Nova empresa")}</Button> : null;
  const filtrada = Boolean(lista.busca) || filtro !== "todas";

  return (
    <div className="grid gap-5">
      <TopoDaTela titulo={t("Empresas")} frase={t("Quem compra como empresa, com CNPJ e quem decide.")}>
        {novaEmpresa}
      </TopoDaTela>

      <FiltrosDaTela
        busca={lista.digitado}
        aoBuscar={lista.setDigitado}
        rotuloDaBusca={t("Buscar por nome ou CNPJ")}
        rotuloDosFiltros={t("Quais empresas")}
        filtros={[
          { id: "todas", nome: t("Todas") },
          { id: "clientes", nome: t("Clientes") },
          { id: "negociando", nome: t("Em negociação") },
        ]}
        atual={filtro}
        aoEscolher={(f) => {
          setFiltro(f);
          lista.irParaAPrimeira();
        }}
      >
        <OrdemDaLista
          ordem={lista.ordem}
          aoMudar={lista.setOrdem}
          opcoes={[
            { valor: "updated_at:desc", nome: t("Mudou há menos tempo") },
            { valor: "updated_at:asc", nome: t("Mudou há mais tempo") },
            { valor: "trade_name:asc", nome: t("Nome, de A a Z") },
            { valor: "trade_name:desc", nome: t("Nome, de Z a A") },
            { valor: "legal_name:asc", nome: t("Razão social, de A a Z") },
            { valor: "city:asc", nome: t("Cidade, de A a Z") },
          ]}
        />
      </FiltrosDaTela>

      <CorpoDaLista
        lista={lista}
        erro={t("Não consegui ler as empresas.")}
        vazio={
          filtrada
            ? { titulo: t("Nada encontrado"), frase: t("Tente outro nome ou outro filtro.") }
            : {
                titulo: t("Nenhuma empresa ainda"),
                frase: t("Cadastre pelo CNPJ: os dados públicos entram sozinhos."),
                acao: novaEmpresa,
              }
        }
      >
        <TabelaDaTela
          rotulo={t("Empresas")}
          testId="lista-de-empresas"
          linhas={lista.linhas}
          chave={(e) => e.id}
          aoAbrir={(e) => router.push(`/app/companies/${e.id}`)}
          colunas={[
            {
              nome: t("Empresa"),
              celula: (e) => (
                <span className="block min-w-0">
                  <Link
                    href={`/app/companies/${e.id}`}
                    className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                  >
                    {nomeDaEmpresa(e) ?? e.cnpj ?? t("Empresa sem nome")}
                  </Link>
                  <span className="block text-sm text-text-muted">{detalhe(e)}</span>
                </span>
              ),
            },
            { nome: t("Situação"), celula: (e) => <SituacaoDaEmpresa resumo={e.resumo} /> },
            { nome: t("Cidade"), celula: (e) => e.city ?? e.state ?? "" },
            {
              nome: t("Quem decide"),
              celula: (e) => {
                const [primeiro, ...outros] = e.resumo?.decide ?? [];
                if (!primeiro) return "";
                return outros.length > 0
                  ? t("{nome} e mais {n}").replace("{nome}", primeiro).replace("{n}", String(outros.length))
                  : primeiro;
              },
            },
            {
              nome: t("Em aberto"),
              numero: true,
              celula: (e) => (e.resumo?.em_aberto.length ? formatSomaDeNegocios(e.resumo.em_aberto) : ""),
            },
          ]}
        />
      </CorpoDaLista>

      {criando ? (
        <NovaEmpresa
          aoFechar={() => {
            setCriando(false);
            void lista.recarregar();
          }}
        />
      ) : null}
    </div>
  );
}

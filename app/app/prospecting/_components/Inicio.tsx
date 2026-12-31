"use client";

import { useState } from "react";

import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { arquivadaEm } from "@/lib/prospecting/arquivamento";
import { agruparPorNicho } from "@/lib/prospecting/grupos-por-nicho";

import { Apresentacao, FORMULARIO_DA_APRESENTACAO } from "./Apresentacao";
import { Avisos } from "./Avisos";
import { Conta, LIGACAO, usePedacosDaConta } from "./Partes";
import {
  contaDaCampanha,
  esperandoAprovacao,
  nomeDaCampanha,
  origemDaCampanha,
  situacaoDaCampanha,
  type Campaign,
} from "./regras";
import type { Prospeccao } from "./useProspeccao";
import { useRitmoEmFrase } from "./useRitmoEmFrase";

type Parte = "campanhas" | "arquivadas" | "apresentacao";
/** A partir daqui a lista ganha busca e os ramos como filtro. */
const LISTA_LONGA = 8;

/** A entrada da Prospecção: as campanhas, as arquivadas e quem a IA diz que é. */
export function Inicio({ p }: { p: Prospeccao }) {
  const t = useT();
  const parte: Parte =
    p.lugar.passo === "arquivadas" || p.lugar.passo === "apresentacao" ? p.lugar.passo : "campanhas";
  const primeiraVez = !!p.data && p.data.campaigns.length === 0;

  return (
    <div className="grid gap-5">
      <TopoDaTela
        titulo={t("Prospecção")}
        frase={t("Encontre empresas novas. A IA faz o primeiro contato aos poucos, e você assume quem se interessar.")}
      >
        {parte === "campanhas" ? (
          <Button onClick={() => p.ir({ passo: "nova" })}>{t("Encontrar empresas")}</Button>
        ) : parte === "apresentacao" && p.data ? (
          <Button type="submit" form={FORMULARIO_DA_APRESENTACAO} disabled={p.busy}>
            {t("Salvar")}
          </Button>
        ) : null}
      </TopoDaTela>
      <AbasDaTela
        rotulo={t("Partes da prospecção")}
        abas={[
          { id: "campanhas", nome: t("Campanhas") },
          { id: "arquivadas", nome: t("Arquivadas") },
          { id: "apresentacao", nome: t("Sua apresentação") },
        ]}
        atual={parte}
        aoMudar={(id: Parte) => p.ir({ passo: id === "campanhas" ? null : id })}
      />
      <Avisos p={p} />
      {!p.data ? (
        p.query.error ? null : <p role="status">{t("Carregando campanhas…")}</p>
      ) : parte === "apresentacao" ? (
        <Apresentacao p={p} />
      ) : parte === "arquivadas" ? (
        <Arquivadas p={p} />
      ) : primeiraVez ? (
        <PrimeiraVez p={p} />
      ) : (
        <Campanhas p={p} />
      )}
    </div>
  );
}

function PrimeiraVez({ p }: { p: Prospeccao }) {
  const t = useT();
  return (
    <section className="rounded-[6px_36px_6px_36px] border border-border bg-surface px-[18px] py-[34px] text-center shadow-sm md:px-[30px] md:py-14">
      <h2 className="font-display text-[27px] leading-tight font-semibold md:text-[32px]">
        {t("Quem você quer como cliente?")}
      </h2>
      <p className="mx-auto mt-2 mb-5 max-w-[46ch] text-[17px] text-text-muted">
        {t("Escolha um ramo e uma cidade, ou traga uma lista sua. Ninguém recebe mensagem antes de você liberar.")}
      </p>
      <div className="flex flex-wrap justify-center gap-2.5">
        <Button onClick={() => p.ir({ passo: "nova" })}>{t("Buscar no Google Maps")}</Button>
        <Button variant="outline" onClick={() => p.ir({ passo: "planilha" })}>
          {t("Usar minha planilha")}
        </Button>
      </div>
    </section>
  );
}

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function Campanhas({ p }: { p: Prospeccao }) {
  const t = useT();
  const pedacos = usePedacosDaConta();
  const ritmo = useRitmoEmFrase(p);
  const [busca, setBusca] = useState("");
  const [ramo, setRamo] = useState("todos");
  const doCandidato = (c: Campaign) => (p.data?.candidates ?? []).filter((x) => x.campaign_id === c.id);

  const longa = p.ativas.length > LISTA_LONGA;
  const ramos = agruparPorNicho(p.ativas);
  const escolhidas = p.ativas.filter(
    (c) =>
      !longa ||
      ((ramo === "todos" || ramos.find((r) => (r.chave ?? "") === ramo)?.campanhas.includes(c)) &&
        semAcento(nomeDaCampanha(c, t)).includes(semAcento(busca.trim()))),
  );
  const andando = escolhidas.filter((c) => c.status === "running");
  const outras = escolhidas.filter((c) => c.status !== "running");

  if (p.ativas.length === 0)
    return (
      <QuadroDaTela
        titulo={t("Nenhuma campanha na lista")}
        frase={t("As que você arquivou estão em Arquivadas. Para começar outra, encontre empresas.")}
      />
    );

  return (
    <>
      {longa ? (
        <FiltrosDaTela
          busca={busca}
          aoBuscar={setBusca}
          rotuloDaBusca={t("Buscar campanha")}
          rotuloDosFiltros={t("Ramos")}
          filtros={[
            { id: "todos", nome: t("Todas"), quantos: p.ativas.length },
            ...ramos.map((r) => ({ id: r.chave ?? "", nome: r.nicho ?? t("Sem ramo"), quantos: r.campanhas.length })),
          ]}
          atual={ramo}
          aoEscolher={setRamo}
        />
      ) : null}
      {andando.map((c) => (
        <div
          key={c.id}
          data-testid="campanha-andando"
          className="relative rounded-[6px_34px_6px_34px] bg-surface px-[26px] py-6 shadow-md transition-shadow hover:shadow-lg"
        >
          <div className="flex items-start justify-between gap-x-5 gap-y-1.5">
            <div className="min-w-0">
              <h2 className="mb-1 font-display text-[23px] leading-tight font-semibold md:text-[26px]">
                {/* O cartão inteiro abre a campanha; o botão é este nome. */}
                <button
                  type="button"
                  onClick={() => p.abrirCampanha(c.id)}
                  className="rounded-sm text-left wrap-anywhere after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-ring"
                >
                  {nomeDaCampanha(c, t)}
                </button>
              </h2>
              <p className="text-text-muted">{ritmo(c)}</p>
            </div>
            <Selo tom="equipe">{t("Abordando")}</Selo>
          </div>
          <Conta className="mt-4" pedacos={pedacos(contaDaCampanha(doCandidato(c)))} />
        </div>
      ))}
      {outras.length > 0 ? (
        <TabelaDaTela
          rotulo={t("Campanhas")}
          testId="lista-de-campanhas"
          linhas={outras}
          chave={(c) => c.id}
          aoAbrir={(c) => p.abrirCampanha(c.id)}
          colunas={[
            { nome: t("Campanha"), celula: (c) => <NomeDaLinha p={p} c={c} detalhe={origemDaCampanha(c, t)} /> },
            {
              nome: t("Situação"),
              celula: (c) => {
                const s = situacaoDaCampanha(
                  c,
                  c.config ? esperandoAprovacao(doCandidato(c), c.config).length : 0,
                  t,
                );
                return <Selo tom={s.tom}>{s.nome}</Selo>;
              },
            },
            { nome: t("Empresas"), celula: (c) => <span className="tabular-nums">{c.result_count}</span> },
            {
              nome: t("Responderam"),
              numero: true,
              celula: (c) => {
                const conta = contaDaCampanha(doCandidato(c));
                return c.status === "draft" ? "" : conta.responderam + conta.querem;
              },
            },
            {
              nome: t("Querem conversar"),
              numero: true,
              celula: (c) => (c.status === "draft" ? "" : contaDaCampanha(doCandidato(c)).querem),
            },
          ]}
        />
      ) : null}
      {escolhidas.length === 0 ? (
        <QuadroDaTela titulo={t("Nada encontrado")} frase={t("Tente outro nome ou outro filtro.")} />
      ) : null}
    </>
  );
}

function NomeDaLinha({ p, c, detalhe }: { p: Prospeccao; c: Campaign; detalhe: string }) {
  const t = useT();
  return (
    <span className="block min-w-0">
      <button
        type="button"
        onClick={() => p.abrirCampanha(c.id)}
        className="rounded-sm text-left font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
      >
        {nomeDaCampanha(c, t)}
      </button>
      <span className="block text-sm text-text-muted">{detalhe}</span>
    </span>
  );
}

function Arquivadas({ p }: { p: Prospeccao }) {
  const t = useT();
  const quando = useDataEscrita();
  if (p.arquivadas.length === 0)
    return (
      <QuadroDaTela
        titulo={t("Nenhuma campanha arquivada")}
        frase={t("Quando você arquivar uma, ela sai da lista e fica aqui. Nada do que ela criou se perde.")}
      />
    );
  return (
    <TabelaDaTela
      rotulo={t("Campanhas arquivadas")}
      testId="lista-de-arquivadas"
      linhas={p.arquivadas}
      chave={(c) => c.id}
      aoAbrir={(c) => p.abrirCampanha(c.id)}
      colunas={[
        {
          nome: t("Campanha"),
          celula: (c) => (
            <NomeDaLinha
              p={p}
              c={c}
              detalhe={t("Arquivada em {dia}").replace("{dia}", () => quando(arquivadaEm(c.config) ?? new Date()))}
            />
          ),
        },
        {
          nome: t("Situação"),
          celula: (c) => (
            <button type="button" className={LIGACAO} disabled={p.busy} onClick={() => p.setArquivando(c)}>
              {t("Trazer de volta")}
            </button>
          ),
        },
        { nome: t("Empresas"), celula: (c) => <span className="tabular-nums">{c.result_count}</span> },
        {
          nome: t("Querem conversar"),
          numero: true,
          celula: (c) => contaDaCampanha((p.data?.candidates ?? []).filter((x) => x.campaign_id === c.id)).querem,
        },
      ]}
    />
  );
}

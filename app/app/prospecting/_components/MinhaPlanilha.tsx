"use client";

import { Fita } from "@/components/marca/Fita";
import { CAMPO, Campo } from "@/components/tela/Campo";
import { EscolherArquivo } from "@/components/tela/EscolherArquivo";
import { LinhaDaLista, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Liga } from "@/components/tela/SecaoDaTela";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";

import { Avisos } from "./Avisos";
import type { RecusadaDaLinha } from "./regras";
import type { Prospeccao } from "./useProspeccao";

/** Só o formulário da lista própria: conferir não grava nada, importar é o passo seguinte. */
export function MinhaPlanilha({ p }: { p: Prospeccao }) {
  const t = useT();
  const l = p.planilha;
  const colunas: [string, string][] = [
    [t("Nome da empresa"), t("Obrigatória")],
    [t("Telefone"), t("Obrigatória")],
    [t("Diagnóstico"), t("O que você notou nela")],
    [t("Oferta"), t("O que faz sentido oferecer")],
    [t("Contexto"), t("Uma indicação ou um encontro")],
  ];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
      <QuadroDaTela>
        <form
          id="prospecting-painel-csv"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void l.conferirLista();
          }}
        >
          <EscolherArquivo
            id="prospecting-arquivo"
            nome={t("Arquivo da planilha")}
            aceita=".csv,.xlsx"
            arquivo={l.arquivo}
            desligado={p.busy}
            aoEscolher={l.setArquivo}
          />
          <p className="-mt-2 text-sm text-text-muted">{t("Excel ou CSV, até 500 empresas.")}</p>
          <Campo nome={t("Nome da campanha")} para="prospecting-lista-nome">
            <input
              id="prospecting-lista-nome"
              className={CAMPO}
              value={l.nomeDaLista}
              onChange={(e) => l.setNomeDaLista(e.target.value)}
              placeholder={t("Ex.: Lista da feira de março")}
              minLength={2}
              maxLength={120}
              required
            />
          </Campo>
          <Campo nome={t("Tipo de empresa")} para="prospecting-lista-nicho">
            <input
              id="prospecting-lista-nicho"
              className={CAMPO}
              value={l.nichoDaLista}
              onChange={(e) => l.setNichoDaLista(e.target.value)}
              placeholder={t("Ex.: clínicas de estética")}
              minLength={2}
              maxLength={120}
              required
            />
          </Campo>
          <Campo nome={t("De onde veio esta lista")} para="prospecting-lista-origem">
            <input
              id="prospecting-lista-origem"
              className={CAMPO}
              value={l.origemDaLista}
              onChange={(e) => l.setOrigemDaLista(e.target.value)}
              placeholder={t("Ex.: clientes da feira, associação do bairro")}
              minLength={3}
              maxLength={500}
              required
            />
          </Campo>
          <Liga
            id="prospecting-lista-avaliar"
            nome={t("Olhar o site de cada empresa")}
            marcado={l.avaliarSiteLista}
            aoMudar={l.setAvaliarSiteLista}
          >
            {t("Mostra o que falta e dá assunto para a conversa.")}
          </Liga>
          <Liga
            id="prospecting-lista-previa"
            nome={t("Escrever a primeira mensagem")}
            marcado={l.avaliarSiteLista && l.gerarPreviaLista}
            desligado={!l.avaliarSiteLista}
            aoMudar={l.setGerarPreviaLista}
          >
            {t("Você lê antes de enviar. Usa crédito de IA.")}
          </Liga>
          <div>
            <Button type="submit" className="max-md:w-full" disabled={p.busy}>
              {p.busy ? t("Aguarde…") : t("Conferir a lista")}
            </Button>
          </div>
          <LinhasDeFora recusadas={l.recusadasDaImportacao} />
        </form>
      </QuadroDaTela>
      <QuadroDaTela calmo titulo={t("Colunas da planilha")}>
        <ul className="m-0 list-none p-0">
          {colunas.map(([nome, detalhe]) => (
            <LinhaDaLista key={nome} titulo={nome} detalhe={detalhe} />
          ))}
        </ul>
        {/* As colunas opcionais viram dado da 1ª mensagem (lib/prospecting/contexto-da-equipe.ts):
            o aviso diz o que pode virar fato. */}
        <p className="mt-3 text-sm text-text-muted">
          {t(
            "O que estiver em Diagnóstico e Contexto pode aparecer na mensagem. Escreva só o que é verdade, sem CPF nem telefone de pessoas.",
          )}
        </p>
      </QuadroDaTela>
    </div>
  );
}

/** "Confira a lista": quantas entram, quantas ficam de fora e por quê. Nada foi gravado. */
export function ListaConferida({ p }: { p: Prospeccao }) {
  const t = useT();
  const l = p.planilha;
  const previa = l.previaDaLista;
  return (
    <div className="grid gap-5">
      <TopoDaTela
        voltar={{ href: "/app/prospecting?passo=planilha", nome: t("Minha planilha") }}
        titulo={t("Confira a lista")}
        frase={t("Nada foi importado ainda.")}
      >
        <Button variant="outline" onClick={() => p.ir({ passo: "planilha" })}>
          {t("Trocar arquivo")}
        </Button>
        {previa ? (
          <Button disabled={p.busy || previa.entram === 0} onClick={() => void l.importarPlanilha()}>
            {p.busy
              ? t("Aguarde…")
              : previa.entram === 1
                ? t("Importar 1 empresa")
                : t("Importar {n} empresas").replace("{n}", () => String(previa.entram))}
          </Button>
        ) : null}
      </TopoDaTela>
      <Avisos p={p} />
      {previa ? (
        <>
          <Fita
            className="[--fita-h:46px] md:[--fita-h:52px]"
            descricao={`${previa.entram} ${t("entram")}, ${previa.fora} ${t("ficam de fora")}`}
            pedacos={[
              { cor: "equipe", peso: previa.entram, texto: `${previa.entram} ${t("entram")}` },
              { cor: "esperando", peso: previa.fora, texto: `${previa.fora} ${t("ficam de fora")}` },
            ]}
          />
          <LinhasDeFora recusadas={l.recusadasDaImportacao} />
        </>
      ) : (
        <QuadroDaTela
          titulo={t("Escolha a planilha de novo")}
          frase={t("A página foi recarregada e o arquivo saiu daqui.")}
        />
      )}
    </div>
  );
}

/** As linhas da planilha que não entram, cada uma com o motivo. */
export function LinhasDeFora({ recusadas }: { recusadas: readonly RecusadaDaLinha[] }) {
  const t = useT();
  if (recusadas.length === 0) return null;
  return (
    <section className="grid gap-2.5" aria-label={t("Ficam de fora")}>
      <h2 className="font-display text-[23px] leading-tight font-semibold">{t("Ficam de fora")}</h2>
      <TabelaDaTela
        rotulo={t("Ficam de fora")}
        testId="linhas-de-fora"
        linhas={recusadas}
        chave={(r) => String(r.linha)}
        colunas={[
          {
            nome: t("Motivo"),
            celula: (r) => (
              <span className="font-semibold">
                {t(r.motivo)}
                {r.detalhe ? ` (${r.detalhe})` : ""}
              </span>
            ),
          },
          { nome: t("Linha"), celula: (r) => <span className="tabular-nums">{r.linha}</span> },
          { nome: t("Telefone"), celula: (r) => r.telefone ?? "" },
        ]}
      />
    </section>
  );
}

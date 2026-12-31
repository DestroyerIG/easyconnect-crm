"use client";
/**
 * Regras das campanhas: o que vale para TODAS elas, em três abas.
 *
 * A proteção do NÚMERO (ritmo, janela, teto e aquecimento) vive em Conexões ›
 * Proteção de envio, porque vale para tudo que sai por ele. Aqui fica o padrão
 * da campanha, que só sabe ir mais devagar que o número.
 */
import Link from "next/link";
import { useState } from "react";

import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { CAMPO, Campo, MaisOpcoes } from "@/components/tela/Campo";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfiguracaoDeCampanhas, useSalvarConfiguracao } from "@/hooks/campanhas/useConfiguracao";
import { useT } from "@/hooks/i18n/useT";
import type { ConfiguracaoDeCampanhas as Padroes } from "@/lib/campanhas/configuracao";

import { JanelaDeEnvio, janelaIncompleta } from "../_components/JanelaDeEnvio";
import { NaoEnviarPara } from "./_components/NaoEnviarPara";
import { TextosSalvos } from "./_components/TextosSalvos";

type Aba = "ritmo" | "textos" | "fora";

const FORMULARIO = "regras-das-campanhas";

export function ConfiguracaoDeCampanhas() {
  const t = useT();
  const [aba, setAba] = useState<Aba>("ritmo");
  const [texto, setTexto] = useState<{ id?: string } | null>(null);
  const [incluindo, setIncluindo] = useState(false);
  const padroes = useConfiguracaoDeCampanhas();
  const salvar = useSalvarConfiguracao();
  const [incompleta, setIncompleta] = useState(false);

  return (
    <div className="grid gap-5 md:gap-[22px]">
      <TopoDaTela
        titulo={t("Regras das campanhas")}
        frase={t("O que vale para todas elas.")}
        voltar={{ href: "/app/campaigns", nome: t("Campanhas") }}
      >
        {aba === "ritmo" ? (
          <Button type="submit" form={FORMULARIO} disabled={!padroes.data || salvar.isPending || incompleta}>
            {salvar.isPending ? t("Salvando…") : t("Salvar alterações")}
          </Button>
        ) : aba === "textos" ? (
          <Button onClick={() => setTexto({})}>{t("Novo texto")}</Button>
        ) : (
          <Button onClick={() => setIncluindo(true)}>{t("Incluir contato")}</Button>
        )}
      </TopoDaTela>

      <AbasDaTela
        rotulo={t("Regras das campanhas")}
        abas={[
          { id: "ritmo", nome: t("Ritmo e horário") },
          { id: "textos", nome: t("Textos salvos") },
          { id: "fora", nome: t("Não enviar para") },
        ]}
        atual={aba}
        aoMudar={setAba}
      />

      {/* Escondida, e não desmontada: trocar de aba não apaga o que foi digitado. */}
      <div hidden={aba !== "ritmo"}>
        {padroes.data ? (
          <RitmoEHorario
            inicial={padroes.data.configuracao}
            salvo={salvar.isSuccess && !salvar.isPending}
            aoMudarJanela={setIncompleta}
            aoSalvar={(c) => salvar.mutate(c)}
          />
        ) : padroes.isError ? (
          <p role="alert" className="text-error-fg">
            {t("Não consegui abrir as regras.")}{" "}
            <button type="button" className="font-semibold underline" onClick={() => void padroes.refetch()}>
              {t("Tentar de novo")}
            </button>
          </p>
        ) : (
          <Skeleton className="h-64 w-full" />
        )}
      </div>
      {aba === "textos" && <TextosSalvos aberto={texto} aoAbrir={setTexto} />}
      {aba === "fora" && <NaoEnviarPara incluindo={incluindo} aoIncluir={setIncluindo} />}
    </div>
  );
}

function RitmoEHorario({
  inicial,
  salvo,
  aoMudarJanela,
  aoSalvar,
}: {
  inicial: Padroes;
  salvo: boolean;
  aoMudarJanela: (incompleta: boolean) => void;
  aoSalvar: (padroes: Padroes) => void;
}) {
  const t = useT();
  const [v, setV] = useState({
    porHora: txt(inicial.teto_horario),
    porDia: txt(inicial.teto_diario),
    pausa: txt(inicial.intervalo_segundos),
    pausaMaxima: txt(inicial.intervalo_max_segundos),
    prazo: txt(inicial.atribuicao_horas),
  });
  const [janela, setJanela] = useState({ inicio: txt(inicial.janela_inicio_hora), fim: txt(inicial.janela_fim_hora) });
  const [mexeu, setMexeu] = useState(false);
  // O que já veio pela metade do banco também trava o salvar.
  const [avisada, setAvisada] = useState(false);
  if (!avisada) {
    setAvisada(true);
    if (janelaIncompleta(janela)) queueMicrotask(() => aoMudarJanela(true));
  }

  const numero = (campo: keyof typeof v, nome: string, extra: { max?: number; ajuda?: string; vazio?: string } = {}) => (
    <Campo nome={nome} para={`p-${campo}`} ajuda={extra.ajuda}>
      <input
        id={`p-${campo}`}
        type="number"
        inputMode="numeric"
        min={1}
        max={extra.max}
        className={CAMPO}
        value={v[campo]}
        placeholder={extra.vazio}
        onChange={(e) => {
          setMexeu(true);
          setV({ ...v, [campo]: e.target.value });
        }}
      />
    </Campo>
  );

  return (
    <form
      id={FORMULARIO}
      className="grid gap-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (janelaIncompleta(janela)) return;
        setMexeu(false);
        aoSalvar({
          atribuicao_horas: Number(v.prazo) || 72,
          intervalo_segundos: num(v.pausa),
          intervalo_max_segundos: num(v.pausa) !== null ? num(v.pausaMaxima) : null,
          teto_diario: num(v.porDia),
          teto_horario: num(v.porHora),
          janela_inicio_hora: num(janela.inicio),
          janela_fim_hora: num(janela.fim),
        });
      }}
    >
      <SecaoDaTela titulo={t("Ritmo")} frase={t("Números novos começam devagar.")}>
        {numero("porHora", t("Mensagens por hora"), { vazio: t("O ritmo do número") })}
        {numero("pausa", t("Pausa mínima entre mensagens (segundos)"), { vazio: t("O ritmo do número") })}
        <MaisOpcoes>
          {numero("pausaMaxima", t("Pausa máxima entre mensagens (segundos)"), {
            ajuda: t("Com ela, cada envio espera um tempo diferente entre a mínima e a máxima."),
          })}
          {numero("porDia", t("Mensagens por dia"), { vazio: t("O ritmo do número") })}
          {numero("prazo", t("Contar como resposta até (horas depois do envio)"), {
            max: 720,
            ajuda: t("Depois desse prazo é conversa nova. Muda também as respostas das campanhas já enviadas."),
          })}
        </MaisOpcoes>
        <p className="text-sm text-text-muted">
          {t("Em branco, vale o ritmo do número. Uma campanha pode ir mais devagar, nunca mais rápido.")}{" "}
          <Link href="/app/connections" className="font-semibold text-cta-forte underline underline-offset-4">
            {t("Ver a proteção do número")}
          </Link>
        </p>
      </SecaoDaTela>
      <SecaoDaTela titulo={t("Horário")} frase={t("Fora dele, nada sai.")}>
        <JanelaDeEnvio
          prefixo="p"
          valor={janela}
          onChange={(nova) => {
            setMexeu(true);
            setJanela(nova);
            aoMudarJanela(janelaIncompleta(nova));
          }}
        />
      </SecaoDaTela>
      <p role="status" className="min-h-6 text-text-muted">
        {salvo && !mexeu ? t("Alterações salvas.") : null}
      </p>
    </form>
  );
}

function txt(valor: number | null | undefined): string {
  return valor === null || valor === undefined ? "" : String(valor);
}

function num(valor: string): number | null {
  const limpo = valor.trim();
  if (limpo === "") return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

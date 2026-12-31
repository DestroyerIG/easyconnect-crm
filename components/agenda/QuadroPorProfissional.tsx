"use client";

import { format } from "date-fns";
import * as React from "react";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import type { FechamentoDaGrade } from "@/lib/agenda/fechamentos-na-grade";
import { dataDeParede } from "@/lib/agenda/fuso";
import {
  colunasDoQuadro,
  livresPorColuna,
  posicionarNaLinha,
  type HorarioLivreDoQuadro,
  type PassoDoQuadro,
} from "@/lib/agenda/quadro-por-profissional";
import { cn } from "@/lib/utils";

import { CORES_DO_TOM, tomDoCompromisso } from "./tom";
import type { Agendamento, Pessoa } from "./tipos";

/** A mesma régua da semana: 50px por hora, e uma coluna por pessoa. */
const ALTURA_DA_HORA = 50;
const LARGURA_DAS_HORAS = "54px";
const LARGURA_MINIMA_DA_PESSOA = "9.5rem";

/**
 * Mesma hachura neutra dos fechamentos na grade de Dia/Semana: "aqui não tem
 * atendimento", sem parecer compromisso nem ocupação do Google.
 */
const HACHURA_DO_FECHAMENTO =
  "repeating-linear-gradient(113deg, var(--color-surface-elevated) 0 8px, var(--color-surface) 8px 16px)";

type ItemDaLinha =
  | { tipo: "agendamento"; agendamento: Agendamento }
  | { tipo: "fechamento"; fechamento: FechamentoDaGrade };

/**
 * O QUADRO POR PROFISSIONAL (#4186): uma linha por pessoa, o dia na horizontal.
 *
 * É uma VISÃO da mesma agenda — mesmos compromissos, mesmos fechamentos, mesma
 * régua de horário livre (o motor). Quem escolhe "Quadro" no alternador vê o
 * que a grade de Dia já mostrava, reorganizado para quem distribui atendimento
 * entre vários profissionais.
 *
 * Esta fatia é LEITURA E MARCAÇÃO: clicar num bloco livre de uma linha abre o
 * painel já com aquela pessoa e aquele horário; tocar num compromisso abre o
 * detalhe. Arrastar para remarcar e criar bloqueio pelo quadro ficam para a
 * próxima fatia (combinado na issue).
 */
export function QuadroPorProfissional({
  dia,
  fuso,
  pessoas,
  agendamentos,
  fechamentos = [],
  livres,
  primeiraHora,
  ultimaHora,
  passoMin = 30,
  onMarcarEm,
  onAbrirAgendamento,
  className,
}: {
  /** O dia mostrado (data local, como a âncora da grade). */
  dia: Date;
  fuso: string;
  /** As linhas, já filtradas por quem chama (o filtro de pessoas manda aqui também). */
  pessoas: Pessoa[];
  agendamentos: Agendamento[];
  fechamentos?: FechamentoDaGrade[];
  /**
   * Os horários livres de cada pessoa, como o motor devolveu. `undefined` para
   * uma pessoa = ainda não chegou ou não há serviço escolhido: a linha fica sem
   * bloco clicável, nunca com um palpite.
   */
  livres: Record<string, HorarioLivreDoQuadro[] | undefined>;
  primeiraHora: number;
  ultimaHora: number;
  passoMin?: PassoDoQuadro;
  /** Sem isto o quadro é só leitura (quem não pode marcar). */
  onMarcarEm?: (instante: string, pessoaId: string) => void;
  onAbrirAgendamento?: (id: string) => void;
  className?: string;
}) {
  const t = useT();
  const localeDaData = useLocaleDeData();
  const diaISO = format(dia, "yyyy-MM-dd");
  const colunas = React.useMemo(
    () => colunasDoQuadro(primeiraHora, ultimaHora, passoMin),
    [primeiraHora, ultimaHora, passoMin],
  );
  const alturaDaLinha = (ALTURA_DA_HORA * passoMin) / 60;
  const molde = `repeat(${colunas.length}, ${alturaDaLinha}px)`;
  const dataEscrita = format(dia, t("d 'de' MMMM"), { locale: localeDaData });

  return (
    <div
      data-testid="quadro-por-profissional"
      data-dia={diaISO}
      className={cn("quina min-h-0 flex-1 overflow-auto border border-border bg-surface shadow-sm", className)}
    >
      {pessoas.length === 0 ? (
        <p role="status" className="px-4 py-6 text-text-muted">
          {t("Ninguém atende na agenda ainda. Quem atende é definido em Tipos de horário.")}
        </p>
      ) : (
        <section
          aria-label={t("Agenda por pessoa, {data}").replace("{data}", dataEscrita)}
          className="grid min-w-full"
          style={{
            gridTemplateColumns: `${LARGURA_DAS_HORAS} repeat(${pessoas.length}, minmax(${LARGURA_MINIMA_DA_PESSOA}, 1fr))`,
          }}
        >
          <div className="sticky left-0 z-20 bg-surface" aria-hidden>
            <div className="h-[62px] border-b border-border" />
            <div className="grid" style={{ gridTemplateRows: molde }}>
              {colunas.map((c) => (
                <div
                  key={c.minuto}
                  className={cn("px-1.5 pt-1 text-right text-[13px] leading-none text-text-muted", c.cheia && "border-t border-border/60")}
                >
                  {c.cheia ? `${Math.floor(c.minuto / 60)}h` : null}
                </div>
              ))}
            </div>
          </div>
          {pessoas.map((pessoa) => (
            <ColunaDaPessoa
              key={pessoa.id}
              pessoa={pessoa}
              diaISO={diaISO}
              fuso={fuso}
              molde={molde}
              colunas={colunas}
              passoMin={passoMin}
              agendamentos={agendamentos}
              fechamentos={fechamentos}
              livres={livres[pessoa.id]}
              dataEscrita={dataEscrita}
              onMarcarEm={onMarcarEm}
              onAbrirAgendamento={onAbrirAgendamento}
            />
          ))}
        </section>
      )}
    </div>
  );
}

function ColunaDaPessoa({
  pessoa,
  diaISO,
  fuso,
  molde,
  colunas,
  passoMin,
  agendamentos,
  fechamentos,
  livres,
  dataEscrita,
  onMarcarEm,
  onAbrirAgendamento,
}: {
  pessoa: Pessoa;
  diaISO: string;
  fuso: string;
  molde: string;
  colunas: ReturnType<typeof colunasDoQuadro>;
  passoMin: PassoDoQuadro;
  agendamentos: Agendamento[];
  fechamentos: FechamentoDaGrade[];
  livres: HorarioLivreDoQuadro[] | undefined;
  dataEscrita: string;
  onMarcarEm?: (instante: string, pessoaId: string) => void;
  onAbrirAgendamento?: (id: string) => void;
}) {
  const t = useT();

  const { posicoes, faixas } = React.useMemo(() => {
    const pedacos = [
      ...agendamentos
        .filter((a) => (a.responsavelId === pessoa.id || (a.responsaveis ?? []).includes(pessoa.id)) && a.situacao !== "cancelled")
        .map((a) => ({
          item: { tipo: "agendamento", agendamento: a } as ItemDaLinha,
          comeca: a.comeca,
          termina: a.termina,
        })),
      ...fechamentos
        .filter((f) => f.responsavelId === pessoa.id)
        .map((f) => ({
          item: { tipo: "fechamento", fechamento: f } as ItemDaLinha,
          comeca: f.comeca,
          termina: f.termina,
        })),
    ];
    return posicionarNaLinha(pedacos, colunas, passoMin, diaISO, fuso);
  }, [agendamentos, fechamentos, pessoa.id, colunas, passoMin, diaISO, fuso]);

  const ofertas = React.useMemo(
    () => livresPorColuna(livres ?? [], colunas, passoMin, diaISO, fuso),
    [livres, colunas, passoMin, diaISO, fuso],
  );

  const quantos = posicoes.filter(
    (p) => p.item.tipo === "agendamento" && p.item.agendamento.origem !== "google_sync",
  ).length;
  const diaFechado = posicoes.find((p) => p.item.tipo === "fechamento" && p.colunas === colunas.length);
  const situacao =
    diaFechado?.item.tipo === "fechamento"
      ? diaFechado.item.fechamento.motivo || t("Fechado")
      : quantos === 0
        ? t("Livre")
        : `${quantos} ${t(quantos === 1 ? "horário" : "horários")}`;

  return (
    <div data-testid={`linha-profissional-${pessoa.id}`} className="min-w-0 border-l border-border">
      <div className="sticky top-0 z-10 flex h-[62px] flex-col justify-center border-b border-border bg-surface px-3">
        <span className="truncate font-display text-lg leading-tight font-semibold">{pessoa.nome}</span>
        <small className="truncate text-[13px] text-text-muted">{situacao}</small>
      </div>
      <div
        className="grid"
        style={{ gridTemplateRows: molde, gridTemplateColumns: `repeat(${Math.max(faixas, 1)}, minmax(0, 1fr))` }}
      >
        {colunas.map((c, i) => {
          const oferta = ofertas[i] ?? null;
          const clicavel = oferta !== null && onMarcarEm !== undefined;
          return (
            <button
              key={c.minuto}
              type="button"
              data-testid={`celula-${pessoa.id}-${c.rotulo}`}
              data-livre={oferta !== null}
              disabled={!clicavel}
              aria-label={
                clicavel
                  ? t("Marcar com {pessoa} às {hora} de {data}")
                      .replace("{pessoa}", pessoa.nome)
                      .replace("{hora}", oferta.rotulo)
                      .replace("{data}", dataEscrita)
                  : t("{pessoa} às {hora}, sem horário livre")
                      .replace("{pessoa}", pessoa.nome)
                      .replace("{hora}", c.rotulo)
              }
              onClick={clicavel ? () => onMarcarEm(oferta.instante, pessoa.id) : undefined}
              className={cn(
                "group/livre px-2 text-left text-[13px] leading-none font-semibold text-cta-forte",
                c.cheia && "border-t border-border/60",
                "focus-visible:relative focus-visible:z-[3] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                clicavel ? "cursor-pointer hover:bg-accent-soft" : "cursor-default",
              )}
              style={{ gridRow: i + 1, gridColumn: "1 / -1" }}
            >
              {clicavel ? (
                <span aria-hidden className="opacity-0 group-hover/livre:opacity-100 group-focus-visible/livre:opacity-100">
                  {t("Marcar")} {oferta.rotulo}
                </span>
              ) : null}
            </button>
          );
        })}

        {posicoes.map((p) => {
          const estilo: React.CSSProperties = {
            gridRow: `${p.coluna + 1} / span ${p.colunas}`,
            gridColumn: p.faixa + 1,
          };
          if (p.item.tipo === "fechamento") {
            const f = p.item.fechamento;
            return (
              <div
                key={`f-${f.id}`}
                data-testid={`quadro-fechamento-${f.id}`}
                className="pointer-events-none z-[1] overflow-hidden px-2.5 py-1 text-[13px] font-medium text-text-muted"
                style={{ ...estilo, background: HACHURA_DO_FECHAMENTO }}
              >
                <span className="block truncate">{f.motivo || t("Fechado")}</span>
              </div>
            );
          }
          const a = p.item.agendamento;
          const doGoogle = a.origem === "google_sync";
          const inicio = format(dataDeParede(new Date(a.comeca), fuso), "HH:mm");
          const fim = format(dataDeParede(new Date(a.termina), fuso), "HH:mm");
          const nome = doGoogle ? t("Ocupado") : (a.quemSeraAtendido ?? a.titulo);
          const detalhe =
            doGoogle || !a.quemSeraAtendido
              ? `${inicio}–${fim}`
              : a.situacao === "pending"
                ? t("Sem confirmação")
                : a.titulo;
          return (
            <button
              key={`a-${a.id}`}
              type="button"
              data-testid={`quadro-agendamento-${a.id}`}
              data-situacao={a.situacao}
              disabled={doGoogle || !onAbrirAgendamento}
              onClick={!doGoogle && onAbrirAgendamento ? () => onAbrirAgendamento(a.id) : undefined}
              aria-label={[nome, a.quemSeraAtendido && !doGoogle ? a.titulo : null, `${inicio}–${fim}`].filter(Boolean).join(", ")}
              className={cn(
                "quina-p z-[2] m-[3px] flex min-w-0 flex-col overflow-hidden px-2.5 py-1 text-left text-[13.5px] leading-[1.2]",
                "shadow-[inset_0_0_0_1px_rgba(11,52,224,.1)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                doGoogle ? "cursor-default text-text-muted" : cn("cursor-pointer hover:brightness-95", CORES_DO_TOM[tomDoCompromisso(a)]),
              )}
              style={doGoogle ? { ...estilo, background: HACHURA_DO_FECHAMENTO } : estilo}
            >
              <b className="truncate font-semibold">{nome}</b>
              {p.colunas * passoMin >= 45 || p.colunas > 1 ? <span className="truncate">{detalhe}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

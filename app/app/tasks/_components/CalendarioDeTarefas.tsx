"use client";

import { useState } from "react";

import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { diaLocalDoPrazo, estaAtrasada, estaEncerrada, type Tarefa } from "@/lib/tarefas/tipos";
import { CaretLeft, CaretRight } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

interface Props {
  tarefas: Tarefa[];
  podeEditar: boolean;
  aoAbrirTarefa: (tarefa: Tarefa) => void;
  /** `YYYY-MM-DD` do dia clicado — o formulário abre já com esse prazo. */
  aoClicarNoDia: (dia: string) => void;
}

const POR_DIA_VISIVEIS = 3;

/**
 * O mês, com o que vence em cada dia.
 *
 * ⚠️ Nem o nome do mês nem o do dia da semana são escritos à mão: os do
 * original eram dois arrays em português, e a tela em espanhol mostraria
 * "Março". `Intl` os produz a partir da etiqueta de idioma de quem está lendo,
 * que é a mesma regra que `tests/unit/i18n-a-data-segue-o-idioma.test.ts` cobra.
 */
function diasDaGrade(ano: number, mes: number): (Date | null)[] {
  const primeiroDiaDaSemana = new Date(ano, mes, 1).getDay();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const grade: (Date | null)[] = Array<Date | null>(primeiroDiaDaSemana).fill(null);
  for (let dia = 1; dia <= diasNoMes; dia++) grade.push(new Date(ano, mes, dia));
  while (grade.length % 7 !== 0) grade.push(null);
  return grade;
}

export function CalendarioDeTarefas({ tarefas, podeEditar, aoAbrirTarefa, aoClicarNoDia }: Props) {
  const t = useT();
  const tag = useTagDeIdioma();
  const hoje = new Date();
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth());
  const [diaExpandido, setDiaExpandido] = useState<string | null>(null);

  const grade = diasDaGrade(ano, mes);
  const diaDeHoje = diaLocalDoPrazo(hoje.toISOString());

  const porDia = new Map<string, Tarefa[]>();
  for (const tarefa of tarefas) {
    if (!tarefa.due_date) continue;
    const chave = diaLocalDoPrazo(tarefa.due_date);
    const atual = porDia.get(chave);
    if (atual) atual.push(tarefa);
    else porDia.set(chave, [tarefa]);
  }

  const nomeDoMes = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }).format(
    new Date(ano, mes, 1),
  );
  const nomeDoDiaDaSemana = new Intl.DateTimeFormat(tag, { weekday: "short" });
  // 2026-03-01 é um domingo: a semana começa no índice 0 da grade.
  const cabecalhos = Array.from({ length: 7 }, (_, i) =>
    nomeDoDiaDaSemana.format(new Date(2026, 2, 1 + i)),
  );

  function mover(delta: number) {
    const alvo = new Date(ano, mes + delta, 1);
    setAno(alvo.getFullYear());
    setMes(alvo.getMonth());
  }

  function botaoDaTarefa(tarefa: Tarefa) {
    return (
      <button
        key={tarefa.id}
        type="button"
        title={tarefa.title}
        onClick={(e) => {
          e.stopPropagation();
          aoAbrirTarefa(tarefa);
        }}
        className={cn(
          "block w-full truncate rounded-[2px_7px_2px_7px] px-1.5 py-0.5 text-left text-[13px] font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:px-1 max-md:text-xs",
          estaEncerrada(tarefa)
            ? "bg-surface-elevated text-text-muted line-through"
            : estaAtrasada(tarefa)
              ? "bg-[#ffe3dc] text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]"
              : "bg-accent-100 text-accent-900 dark:bg-[#202f65] dark:text-[#a3beff]",
        )}
      >
        {tarefa.title}
      </button>
    );
  }

  const seta =
    "grid size-11 place-items-center rounded-full text-cta-forte hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden";

  return (
    <div className="quina overflow-hidden border border-border bg-surface shadow-sm">
      <div className="flex items-center justify-between gap-2 px-3 py-2 md:px-4">
        <button type="button" className={seta} aria-label={t("Mês anterior")} onClick={() => mover(-1)}>
          <CaretLeft size={20} weight="bold" aria-hidden />
        </button>
        <h2 className="font-display text-[23px] font-semibold first-letter:uppercase">{nomeDoMes}</h2>
        <button type="button" className={seta} aria-label={t("Próximo mês")} onClick={() => mover(1)}>
          <CaretRight size={20} weight="bold" aria-hidden />
        </button>
      </div>

      <div className="grid grid-cols-7 border-y border-border bg-accent-50 dark:bg-bg">
        {cabecalhos.map((rotulo) => (
          <div key={rotulo} className="py-2 text-center text-sm font-semibold text-text-muted">
            {rotulo.replace(".", "")}
          </div>
        ))}
      </div>

      <div className="-mr-px -mb-px grid grid-cols-7">
        {grade.map((dia, i) => {
          if (!dia) {
            return <div key={`vazio-${i}`} className="min-h-[104px] border-r border-b border-border bg-bg max-md:min-h-20" />;
          }

          const chave = diaLocalDoPrazo(dia.toISOString());
          const doDia = porDia.get(chave) ?? [];
          const excedente = doDia.length - POR_DIA_VISIVEIS;
          const expandido = diaExpandido === chave;

          return (
            <div
              key={chave}
              className={cn(
                "flex min-h-[104px] min-w-0 flex-col gap-1 border-r border-b border-border p-1.5 max-md:min-h-20 max-md:p-0.5",
                podeEditar && "cursor-pointer hover:bg-accent-soft/50",
              )}
              onClick={podeEditar ? () => aoClicarNoDia(chave) : undefined}
            >
              <span
                className={cn(
                  "grid size-7 place-items-center self-start rounded-full text-sm font-semibold tabular-nums",
                  chave === diaDeHoje ? "bg-cta text-cta-foreground" : "text-text-muted",
                )}
              >
                {dia.getDate()}
              </span>

              {doDia.slice(0, POR_DIA_VISIVEIS).map(botaoDaTarefa)}

              {excedente > 0 ? (
                <button
                  type="button"
                  aria-expanded={expandido}
                  className="min-h-6 self-start rounded-sm px-1 text-left text-[13px] font-semibold text-cta-forte focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDiaExpandido(expandido ? null : chave);
                  }}
                >
                  {expandido ? t("Recolher") : `+${excedente} ${t("mais")}`}
                </button>
              ) : null}
              {expandido && doDia.slice(POR_DIA_VISIVEIS).map(botaoDaTarefa)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

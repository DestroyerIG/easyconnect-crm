"use client";
import { useMemo, useState } from "react";

import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { useAbrirNegocio } from "@/hooks/kanban/useAbrirNegocio";
import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { CAMPO } from "@/components/tela/Campo";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { tonsDasEtapas } from "@/lib/kanban/tom-da-etapa";
import { CaretLeft, CaretRight } from "@/lib/ui/icons";
import { camposDeDataDoNegocio, camposDoFunil, camposPorEscopo } from "@/lib/leads/campos-do-funil";
import {
  CAMPO_FECHAMENTO_PREVISTO,
  chaveDoDia,
  diaDe,
  diasDaSemana,
  gradeDoMesCheia,
  negociosPorDia,
  valorDoCampoDeData,
} from "@/lib/kanban/calendario-do-funil";
import type { Pipeline, Stage } from "@/lib/kanban/types";
import { formatValorDoNegocio, MOEDA_PADRAO } from "@/lib/money";
import type { Lead } from "@/lib/types/leads";
import { cn } from "@/lib/utils";


/** "Sem segundo campo". Nunca é a chave de um campo real, que começa por letra. */
const SEM_INTERVALO = "-sem-intervalo";

const TOM_DO_SELO: Record<string, TomDoSelo> = { ia: "ia", equipe: "equipe", fechado: "ok" };

/**
 * Leads por dia na grade do MÊS, como o `.month` do protótipo (dois e "+2 mais").
 * Na semana a célula é alta e mostra todos.
 */
const PORDIA_VISIVEIS = 2;

interface Props {
  pipelineId: string;
  /** O funil inteiro — é de `settings.fields` que saem os campos de data. */
  pipeline: Pipeline;
  stages: Stage[];
  /** Os negócios já filtrados pelos filtros da URL, a mesma entrada do quadro. */
  leads: Lead[];
}

/** "R$ 46,8 mil": o valor curto da etiqueta do dia, como no protótipo. */
function valorCurto(lead: Lead, tag: string): string | null {
  if (lead.value_cents == null) return null;
  const moeda = lead.currency ?? MOEDA_PADRAO;
  try {
    return new Intl.NumberFormat(tag, {
      style: "currency",
      currency: moeda,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(lead.value_cents / 100);
  } catch {
    return formatValorDoNegocio(lead.value_cents, moeda, { semCentavos: true });
  }
}

const SETA =
  "grid size-9 flex-none place-items-center rounded-[3px_11px_3px_11px] text-cta-forte hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:size-11";

/** Primeira letra maiúscula ("dezembro de 2026" → "Dezembro de 2026"). */
function maiuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase() + texto.slice(1);
}

/**
 * O calendário do funil (#2770): quando cada negócio deve fechar. Abre na lista, em
 * ordem de data; Mês e Semana mostram a grade. O campo padrão é o fechamento previsto,
 * que todo funil tem; os campos de data do funil entram na mesma escolha, e o segundo
 * campo monta um intervalo (ida e volta).
 *
 * `funil` no lugar do apelido antigo: o guarda de vocabulário
 * (tests/unit/vocabulario-do-funil.test.ts) lê o fonte cru.
 */
export function CalendarioDoFunil({ pipelineId, pipeline: funil, stages, leads }: Props) {
  const t = useT();
  const tag = useTagDeIdioma();
  const escrita = useDataEscrita();
  const tons = useMemo(() => tonsDasEtapas(stages), [stages]);
  const { data: members } = useAssignableMembers(true);
  const ownerNames = useMemo(
    () => new Map((members ?? []).map((m) => [m.user_id, m.full_name])),
    [members],
  );

  const campos = useMemo(
    () => [
      { key: CAMPO_FECHAMENTO_PREVISTO, label: t("Fechamento previsto") },
      ...camposDeDataDoNegocio(funil.settings).map((c) => ({ key: c.key, label: c.label })),
    ],
    [funil.settings, t],
  );

  const [visao, setVisao] = useState<"lista" | "mes" | "semana">("lista");
  const [ancora, setAncora] = useState(() => new Date());
  const [campoEscolhido, setCampoEscolhido] = useState<string | null>(null);
  const [campoFinalEscolhido, setCampoFinalEscolhido] = useState<string | null>(null);
  const abrirNegocio = useAbrirNegocio();

  /**
   * Derivado, não sincronizado por efeito: o campo escolhido só vale se AINDA
   * existe no funil (renomearam, apagaram). Sem ele, o padrão é o fechamento
   * previsto, que existe sempre.
   */
  const campo =
    campoEscolhido && campos.some((c) => c.key === campoEscolhido)
      ? campoEscolhido
      : CAMPO_FECHAMENTO_PREVISTO;
  const campoFinal =
    campoFinalEscolhido &&
    campoFinalEscolhido !== SEM_INTERVALO &&
    campoFinalEscolhido !== campo &&
    campos.some((c) => c.key === campoFinalEscolhido)
      ? campoFinalEscolhido
      : null;

  const porDia = useMemo(
    () => negociosPorDia(leads, campo, campoFinal),
    [leads, campo, campoFinal],
  );

  /** Em ordem de data, com quem não tem data contado à parte. */
  const emOrdem = useMemo(
    () =>
      leads
        .map((lead) => ({ lead, dia: diaDe(valorDoCampoDeData(lead, campo)) }))
        .filter((x): x is { lead: Lead; dia: string } => x.dia !== null)
        .sort((a, b) => a.dia.localeCompare(b.dia)),
    [leads, campo],
  );
  const semData = leads.length - emOrdem.length;

  const dias: Date[] = useMemo(
    () =>
      visao === "mes"
        ? gradeDoMesCheia(ancora.getFullYear(), ancora.getMonth())
        : diasDaSemana(ancora),
    [visao, ancora],
  );
  /** Dia de outro mês na grade do mês: número em cinza, sem leads (são do mês vizinho). */
  const foraDoMes = (dia: Date) => visao === "mes" && dia.getMonth() !== ancora.getMonth();

  const hoje = chaveDoDia(new Date());
  const noPeriodo = dias.some(
    (dia) => !foraDoMes(dia) && (porDia.get(chaveDoDia(dia))?.length ?? 0) > 0,
  );


  const rotuloDoPeriodo =
    visao === "mes"
      ? maiuscula(
          new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }).format(
            new Date(ancora.getFullYear(), ancora.getMonth(), 1),
          ),
        )
      : `${new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", year: "numeric" }).format(
          dias[0]!,
        )} – ${new Intl.DateTimeFormat(tag, { day: "numeric", month: "short" }).format(
          dias[dias.length - 1]!,
        )}`;

  function mover(delta: number) {
    setAncora((atual) =>
      visao === "mes"
        ? new Date(atual.getFullYear(), atual.getMonth() + delta, 1)
        : new Date(atual.getFullYear(), atual.getMonth(), atual.getDate() + 7 * delta),
    );
  }

  /** "+N mais": abre a semana daquele dia, onde a célula mostra todos. */
  function verSemanaDe(dia: Date) {
    setAncora(dia);
    setVisao("semana");
  }

  // "DOM", "SEG"…: o `Intl` dá "dom." — o ponto sai, a caixa alta é do CSS.
  const cabecalho = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(tag, { weekday: "short" })
      .format(new Date(2026, 2, 1 + i))
      .replace(/\.$/, ""),
  );

  const nomeDo = (lead: Lead) => lead.contact_label?.trim() || lead.title;
  /** "Terça, 29 de dezembro". */
  const dataNaLista = (dia: string) => {
    const d = diaSemHora(dia);
    const semana = maiuscula(new Intl.DateTimeFormat(tag, { weekday: "long" }).format(d)).split("-")[0];
    return `${semana}, ${escrita(d)}`;
  };

  return (
    <div className="grid gap-4" data-testid="calendario-do-funil">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div role="group" aria-label={t("Como ver")} className="flex gap-1">
          {(
            [
              ["lista", t("Por data")],
              ["semana", t("Semana")],
              ["mes", t("Mês")],
            ] as const
          ).map(([id, nome]) => (
            <button
              key={id}
              type="button"
              data-testid={`calendario-${id}`}
              aria-pressed={visao === id}
              onClick={() => setVisao(id)}
              className={cn(FILTRO, visao === id && FILTRO_LIGADO)}
            >
              {nome}
            </button>
          ))}
        </div>
        {visao !== "lista" && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={SETA}
              aria-label={visao === "mes" ? t("Mês anterior") : t("Semana anterior")}
              data-testid="calendario-anterior"
              onClick={() => mover(-1)}
            >
              <CaretLeft size={18} weight="bold" aria-hidden />
            </button>
            <b className="min-w-0 font-display text-xl font-semibold" aria-live="polite" data-testid="calendario-periodo">
              {rotuloDoPeriodo}
            </b>
            <button
              type="button"
              className={SETA}
              aria-label={visao === "mes" ? t("Próximo mês") : t("Próxima semana")}
              data-testid="calendario-proximo"
              onClick={() => mover(1)}
            >
              <CaretRight size={18} weight="bold" aria-hidden />
            </button>
          </div>
        )}
      </div>

      {/* Sem campo de data no funil não há o que escolher: vale o fechamento previsto. */}
      {campos.length > 1 && (
        <div className="grid gap-3 sm:flex">
          <label className="flex items-center gap-2.5 font-semibold sm:w-[320px]">
            <span className="flex-none">{t("Data")}</span>
            <select
              className={CAMPO}
              data-testid="calendario-campo"
              value={campo}
              onChange={(e) => setCampoEscolhido(e.target.value)}
            >
              {campos.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2.5 font-semibold sm:w-[320px]">
            <span className="flex-none">{t("Até")}</span>
            <select
              className={CAMPO}
              data-testid="calendario-campo-final"
              value={campoFinal ?? SEM_INTERVALO}
              onChange={(e) => setCampoFinalEscolhido(e.target.value === SEM_INTERVALO ? null : e.target.value)}
            >
              <option value={SEM_INTERVALO}>{t("Só um dia")}</option>
              {campos
                .filter((c) => c.key !== campo)
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
            </select>
          </label>
        </div>
      )}

      {visao === "lista" ? (
        emOrdem.length > 0 ? (
          <TabelaDaTela
            rotulo={t("Negócios por data prevista")}
            linhas={emOrdem}
            chave={(x) => x.lead.id}
            aoAbrir={(x) => abrirNegocio(x.lead.id)}
            colunas={[
              {
                nome: campo === CAMPO_FECHAMENTO_PREVISTO ? t("Data prevista") : (campos.find((c) => c.key === campo)?.label ?? t("Data")),
                celula: (x) => {
                  const fim = campoFinal ? diaDe(valorDoCampoDeData(x.lead, campoFinal)) : null;
                  const texto = dataNaLista(x.dia);
                  const atrasou =
                    campo === CAMPO_FECHAMENTO_PREVISTO && x.lead.status === "open" && x.dia < hoje;
                  return (
                    <span className={cn(atrasou && "font-semibold text-espera-texto")}>
                      {fim && fim > x.dia
                        ? t("{inicio} até {fim}").replace("{inicio}", texto).replace("{fim}", escrita(diaSemHora(fim)))
                        : texto}
                    </span>
                  );
                },
              },
              {
                nome: t("Cliente"),
                celula: ({ lead }) => (
                  <span className="flex min-w-0 items-center gap-2.5">
                    <FotoDoContato
                      contato={{
                        id: lead.contact_id ?? lead.id,
                        avatar_updated_at: lead.contact_id && lead.contact_has_avatar ? "1" : null,
                      }}
                      nome={nomeDo(lead)}
                    />
                    <button
                      type="button"
                      data-testid={`calendario-negocio-${lead.id}`}
                      onClick={() => abrirNegocio(lead.id)}
                      className="min-w-0 rounded-sm text-left font-semibold underline-offset-4 wrap-anywhere hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                    >
                      {nomeDo(lead)}
                    </button>
                  </span>
                ),
              },
              {
                nome: t("Etapa"),
                celula: ({ lead }) => (
                  <Selo tom={TOM_DO_SELO[tons.get(lead.stage_id) ?? ""] ?? "neutro"}>
                    {stages.find((e) => e.id === lead.stage_id)?.name ?? t("Sem etapa")}
                  </Selo>
                ),
              },
              {
                nome: t("Valor"),
                numero: true,
                celula: ({ lead }) =>
                  lead.value_cents == null
                    ? t("Sem valor")
                    : formatValorDoNegocio(lead.value_cents, lead.currency ?? MOEDA_PADRAO, {
                        semCentavos: lead.value_cents % 100 === 0,
                      }),
              },
            ]}
          />
        ) : (
          <p className="quina border border-border bg-surface px-5 py-8 text-center text-text-muted" data-testid="calendario-vazio">
            {t("Nenhum negócio com data prevista.")}
          </p>
        )
      ) : (
        <div className="quina overflow-hidden border border-border bg-surface shadow-sm">
          <div className="grid grid-cols-7 border-b border-border bg-[#f9fbff] dark:bg-bg">
            {cabecalho.map((rotulo, i) => (
              <span key={`${rotulo}-${i}`} className="px-2.5 py-2.5 font-display text-[14.5px] font-semibold text-text-muted">
                {maiuscula(rotulo)}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {dias.map((dia) => {
              const chave = chaveDoDia(dia);
              const fora = foraDoMes(dia);
              const doDia = fora ? [] : (porDia.get(chave) ?? []);
              const visiveis = visao === "mes" ? doDia.slice(0, PORDIA_VISIVEIS) : doDia;
              const excedente = doDia.length - visiveis.length;

              return (
                <div
                  key={chave}
                  data-testid={`calendario-dia-${chave}`}
                  data-fora-do-mes={fora ? "true" : undefined}
                  className={cn(
                    "grid min-w-0 content-start gap-1 border-r border-b border-border/70 p-1.5 [&:nth-child(7n)]:border-r-0",
                    visao === "mes" ? "min-h-[96px]" : "min-h-[240px]",
                    fora && "bg-surface-elevated",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-7 min-w-7 place-items-center justify-self-start font-display text-base leading-none font-semibold tabular-nums",
                      chave === hoje && "rounded-[3px_10px_3px_10px] bg-cta text-cta-foreground",
                      fora && "text-text-subtle",
                    )}
                  >
                    {dia.getDate()}
                  </span>
                  {visiveis.map((lead) => {
                    const valor = valorCurto(lead, tag);
                    const rotulo = valor ? `${nomeDo(lead)}, ${valor}` : nomeDo(lead);
                    return (
                      <button
                        key={lead.id}
                        type="button"
                        data-testid={`calendario-negocio-${lead.id}`}
                        title={rotulo}
                        onClick={() => abrirNegocio(lead.id)}
                        className="w-full truncate rounded-[2px_8px_2px_8px] bg-cta px-2 py-1 text-left text-[13px] font-semibold text-cta-foreground hover:bg-cta-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                      >
                        {rotulo}
                      </button>
                    );
                  })}
                  {excedente > 0 ? (
                    <button
                      type="button"
                      data-testid={`calendario-mais-${chave}`}
                      onClick={() => verSemanaDe(dia)}
                      className="justify-self-start rounded-sm px-1 text-[13px] font-semibold text-cta-forte hover:underline"
                    >
                      +{excedente} {t("mais")}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {visao !== "lista" && !noPeriodo && (
        <p className="text-text-muted" data-testid="calendario-vazio">
          {t("Nenhum negócio neste período.")}
        </p>
      )}
      {semData > 0 && (
        <p className="quina-p border border-border bg-surface px-4 py-[11px] text-text-muted" data-testid="calendario-sem-data">
          {semData === 1
            ? t("1 negócio ainda não tem data prevista.")
            : t("{n} negócios ainda não têm data prevista.").replace("{n}", String(semData))}
        </p>
      )}

    </div>
  );
}

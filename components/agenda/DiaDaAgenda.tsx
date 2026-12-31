"use client";

import { format } from "date-fns";

import { Fita } from "@/components/marca/Fita";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import type { BloqueioDaGrade } from "@/lib/agenda/bloqueios-na-grade";
import type { FechamentoDaGrade } from "@/lib/agenda/fechamentos-na-grade";
import { diaLocalISO } from "@/lib/agenda/fuso";
import type { HorarioPublicado } from "@/lib/agenda/grade-interativa";

import { diaCurto, ListaDeCompromissos } from "./ListaDeCompromissos";
import type { Agendamento, Pessoa } from "./tipos";

const CARTAO = "quina border border-border bg-surface p-5 shadow-sm max-md:px-4 lg:p-6";

/** A visão Dia: o que está marcado, o que sobra livre e o resumo do dia. */
export function DiaDaAgenda({
  dia,
  agora,
  fuso,
  pessoas,
  agendamentos,
  fechamentos = [],
  bloqueios = [],
  livres,
  onAbrirAgendamento,
  onMarcarEm,
}: {
  dia: Date;
  agora: Date;
  fuso: string;
  pessoas: Pessoa[];
  agendamentos: Agendamento[];
  fechamentos?: FechamentoDaGrade[];
  bloqueios?: BloqueioDaGrade[];
  livres: readonly HorarioPublicado[];
  onAbrirAgendamento?: (id: string) => void;
  /** Ausente = só leitura: os horários livres não aparecem como botões. */
  onMarcarEm?: (instante: string) => void;
}) {
  const t = useT();
  const locale = useLocaleDeData();
  const chave = format(dia, "yyyy-MM-dd");
  const doDia = agendamentos
    .filter((a) => diaLocalISO(new Date(a.comeca), fuso) === chave)
    .sort((a, b) => a.comeca.localeCompare(b.comeca));
  const marcados = doDia.filter((a) => a.origem !== "google_sync" && a.situacao !== "cancelled");
  const semConfirmar = marcados.filter((a) => a.situacao === "pending");
  const ehHoje = chave === diaLocalISO(agora, fuso);
  const tocaODia = (x: { comeca: string; termina: string }) =>
    diaLocalISO(new Date(x.comeca), fuso) <= chave &&
    diaLocalISO(new Date(new Date(x.termina).getTime() - 1), fuso) >= chave;
  const fechados = fechamentos.filter(tocaODia);
  const bloqueados = bloqueios.filter(tocaODia);
  const contar = (n: number, um: string, varios: string) => `${n} ${t(n === 1 ? um : varios)}`;

  return (
    <div data-testid="dia-da-agenda" className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section className={CARTAO} aria-labelledby="dia-da-agenda-titulo">
        <h2
          id="dia-da-agenda-titulo"
          data-testid="periodo"
          className="mb-1 font-display text-2xl leading-tight font-semibold first-letter:uppercase"
        >
          {diaCurto(format(dia, t("EEEE, d 'de' MMMM"), { locale }))}
        </h2>
        {fechados.map((f) => (
          <p key={f.id} data-testid={`fechamento-${f.id}`} className="quina-p mt-3 bg-surface-elevated px-3.5 py-2.5 text-text-muted">
            {[t("Fechado"), pessoas.length > 1 ? pessoas.find((p) => p.id === f.responsavelId)?.nome : null, f.motivo]
              .filter(Boolean)
              .join(", ")}
          </p>
        ))}
        {bloqueados.map((b) => (
          <p key={b.id} data-testid={`bloqueio-${b.id}`} className="quina-p mt-3 bg-surface-elevated px-3.5 py-2.5 text-text-muted">
            {[t("Indisponível"), b.nome, b.motivo ?? b.fonte].filter(Boolean).join(", ")}
          </p>
        ))}
        {doDia.length > 0 ? (
          <ListaDeCompromissos itens={doDia} fuso={fuso} pessoas={pessoas} onAbrir={onAbrirAgendamento} />
        ) : (
          <p data-testid="dia-livre" className="mt-3 text-text-muted">
            {t("Nada marcado neste dia.")}
          </p>
        )}
        {onMarcarEm && livres.length > 0 && (
          <>
            <h3 className="mt-6 mb-2 font-display text-lg font-semibold">{ehHoje ? t("Livres hoje") : t("Horários livres")}</h3>
            <div className="flex flex-wrap gap-2">
              {livres.map((h) => (
                <button
                  key={h.instante}
                  type="button"
                  data-testid={`livre-${h.rotulo}`}
                  aria-label={`${t("Marcar às")} ${h.rotulo}`}
                  onClick={() => onMarcarEm(h.instante)}
                  className="grid min-h-[46px] min-w-[76px] place-items-center rounded-[3px_14px_3px_14px] bg-accent-50 dark:bg-accent-soft px-3 font-display text-lg font-semibold tabular-nums hover:bg-cta-leve focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {h.rotulo}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
      <section className="quina bg-cta-leve p-5 lg:p-6" aria-labelledby="dia-resumo">
        <h2 id="dia-resumo" className="font-display text-[22px] leading-tight font-semibold">
          {t("O dia em uma olhada")}
        </h2>
        <Fita
          className="mt-3 [--fita-h:34px]"
          descricao={`${contar(marcados.length, "marcado", "marcados")}, ${contar(livres.length, "livre", "livres")}`}
          pedacos={
            marcados.length + livres.length === 0
              ? [{ cor: "vazio", peso: 1, texto: t("Nada marcado") }]
              : [
                  { cor: "equipe", peso: marcados.length, texto: contar(marcados.length, "marcado", "marcados") },
                  { cor: "vazio", peso: livres.length, texto: contar(livres.length, "livre", "livres") },
                ]
          }
        />
        {semConfirmar.length > 0 ? (
          <div className="mt-3">
            <ListaDeCompromissos itens={semConfirmar} fuso={fuso} pessoas={pessoas} onAbrir={onAbrirAgendamento} />
          </div>
        ) : (
          <p className="mt-3 text-text-muted">
            {marcados.length > 0 ? t("Todos os horários deste dia estão confirmados.") : t("Sem ninguém para confirmar.")}
          </p>
        )}
      </section>
    </div>
  );
}

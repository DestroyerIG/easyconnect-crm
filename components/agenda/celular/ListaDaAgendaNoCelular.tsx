"use client";

import { addDays, format, startOfWeek } from "date-fns";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { diaLocalISO } from "@/lib/agenda/fuso";

import { diaCurto, ListaDeCompromissos } from "../ListaDeCompromissos";
import type { Agendamento, Pessoa } from "../tipos";

/**
 * A AGENDA DO CELULAR EM LISTA, no lugar da grade de horas: um cartão com um
 * bloco por dia (semana) ou por pessoa (visão "Por pessoa"). A visão Dia é a
 * mesma do computador (`DiaDaAgenda`).
 *
 * Os dias são os da grade do computador: os de atendimento, mais hoje e todo dia
 * com compromisso. Arrastar não existe no toque: mudar e cancelar moram no
 * compromisso aberto. Os `data-testid` das linhas são os da grade, e só um dos
 * dois desenhos é montado por vez.
 */
export function ListaDaAgendaNoCelular({
  agrupar,
  ancora,
  agora,
  fuso,
  pessoas,
  agendamentos,
  diasDeAtendimento,
  onAbrirAgendamento,
}: {
  agrupar: "dia" | "pessoa";
  ancora: Date;
  agora: Date;
  fuso: string;
  pessoas: Pessoa[];
  agendamentos: Agendamento[];
  diasDeAtendimento?: number[];
  onAbrirAgendamento?: (id: string) => void;
}) {
  const t = useT();
  const locale = useLocaleDeData();
  const emOrdem = [...agendamentos].sort((a, b) => a.comeca.localeCompare(b.comeca));
  const doDia = (chave: string) => emOrdem.filter((a) => diaLocalISO(new Date(a.comeca), fuso) === chave);
  const chaveDe = (d: Date) => format(d, "yyyy-MM-dd");
  const hoje = diaLocalISO(agora, fuso);

  const blocos =
    agrupar === "pessoa"
      ? pessoas.map((p) => ({
          id: `pessoa-${p.id}`,
          titulo: p.nome,
          itens: doDia(chaveDe(ancora)).filter(
            (a) => a.responsavelId === p.id || (a.responsaveis ?? []).includes(p.id),
          ),
        }))
      : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(ancora, { weekStartsOn: 0 }), i))
          .filter(
            (d) =>
              !diasDeAtendimento ||
              diasDeAtendimento.includes(d.getDay()) ||
              chaveDe(d) === hoje ||
              doDia(chaveDe(d)).length > 0,
          )
          .map((d) => ({
            id: chaveDe(d),
            titulo: `${chaveDe(d) === hoje ? `${t("Hoje")}, ` : ""}${diaCurto(format(d, t("EEEE, d"), { locale }))}`,
            itens: doDia(chaveDe(d)),
          }));

  return (
    <div
      data-testid="lista-da-agenda-no-celular"
      className="quina flex flex-col gap-5 border border-border bg-surface px-4 py-[18px] shadow-sm"
    >
      {agrupar === "pessoa" && (
        <p data-testid="periodo" className="text-text-muted first-letter:uppercase">
          {diaCurto(format(ancora, t("EEEE, d 'de' MMMM"), { locale }))}
        </p>
      )}
      {blocos.map((b) => (
        <section key={b.id} data-testid={`dia-da-lista-${b.id}`}>
          <h2 className="font-display text-2xl leading-tight font-semibold first-letter:uppercase">{b.titulo}</h2>
          {b.itens.length > 0 ? (
            <ListaDeCompromissos
              itens={b.itens}
              fuso={fuso}
              pessoas={pessoas}
              semPessoa={agrupar === "pessoa"}
              onAbrir={onAbrirAgendamento}
            />
          ) : (
            <p className="mt-1 text-text-muted">{t("Nada marcado.")}</p>
          )}
        </section>
      ))}
    </div>
  );
}

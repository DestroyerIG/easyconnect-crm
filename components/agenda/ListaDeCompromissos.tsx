"use client";

import { format } from "date-fns";

import { useT } from "@/hooks/i18n/useT";
import { dataDeParede } from "@/lib/agenda/fuso";

import { SeloDoCompromisso } from "./tom";
import type { Agendamento, Pessoa } from "./tipos";

/** "terça-feira, 29" vira "terça, 29", como se fala. */
export const diaCurto = (escrito: string) => escrito.replace("-feira", "");

/** Uma linha por compromisso: hora, com quem, o que é, e o selo de quem marcou. */
export function ListaDeCompromissos({
  itens,
  fuso,
  pessoas,
  semPessoa = false,
  onAbrir,
}: {
  itens: readonly Agendamento[];
  fuso: string;
  pessoas: readonly Pessoa[];
  /** Na lista de uma pessoa só, o nome dela já está no título. */
  semPessoa?: boolean;
  onAbrir?: (id: string) => void;
}) {
  const t = useT();
  const hora = (iso: string) => format(dataDeParede(new Date(iso), fuso), "HH:mm");
  return (
    <ul>
      {itens.map((a) => {
        const daAgendaExterna = a.origem === "google_sync";
        const pessoa = semPessoa ? undefined : pessoas.find((p) => p.id === a.responsavelId)?.nome;
        const nome = daAgendaExterna ? t("Ocupado") : (a.quemSeraAtendido ?? a.titulo);
        const detalhe = [a.quemSeraAtendido ? a.titulo : null, pessoa].filter(Boolean).join(", ");
        const conteudo = (
          <>
            <span className="min-w-0">
              <b className="block truncate font-semibold">
                <span className="mr-2 tabular-nums">{hora(a.comeca)}</span>
                {nome}
              </b>
              <small className="block truncate text-[15px] text-text-muted">
                {daAgendaExterna ? `${t("até")} ${hora(a.termina)}` : detalhe}
              </small>
            </span>
            {daAgendaExterna ? null : <SeloDoCompromisso agendamento={a} />}
          </>
        );
        const classe = "flex min-h-[62px] w-full items-center justify-between gap-3 py-2.5 text-left";
        return (
          <li key={a.id} className="border-b border-border last:border-b-0">
            {daAgendaExterna || !onAbrir ? (
              <div data-testid={`agendamento-${a.id}`} data-origem={a.origem} className={classe}>
                {conteudo}
              </div>
            ) : (
              <button
                type="button"
                data-testid={`agendamento-${a.id}`}
                data-origem={a.origem}
                data-situacao={a.situacao}
                onClick={() => onAbrir(a.id)}
                className={`${classe} rounded-sm hover:bg-surface-elevated focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring`}
              >
                {conteudo}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

"use client";
/**
 * O estado da campanha, em palavra, nunca só em cor (PRD §34). O texto é o que o
 * operador diria, não o que o banco guarda: `preparing` é "Montando a lista".
 */
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { useT } from "@/hooks/i18n/useT";
import type { StatusDaCampanha } from "@/lib/campanhas/tipos";

const APARENCIA: Record<StatusDaCampanha, { rotulo: string; tom: TomDoSelo }> = {
  draft: { rotulo: "Rascunho", tom: "neutro" },
  preparing: { rotulo: "Montando a lista", tom: "neutro" },
  ready: { rotulo: "Pronta para iniciar", tom: "neutro" },
  scheduled: { rotulo: "Agendada", tom: "neutro" },
  running: { rotulo: "Enviando", tom: "equipe" },
  paused: { rotulo: "Pausada", tom: "neutro" },
  completed: { rotulo: "Concluída", tom: "ok" },
  cancelled: { rotulo: "Cancelada", tom: "neutro" },
  failed: { rotulo: "Falhou", tom: "espera" },
};

export function EstadoDaCampanha({ status }: { status: StatusDaCampanha }) {
  const t = useT();
  const a = APARENCIA[status];
  return a ? <Selo tom={a.tom}>{t(a.rotulo)}</Selo> : <Selo>{status}</Selo>;
}

/** A mesma palavra, sem etiqueta: para filtro, título de página e texto corrido. */
export function rotuloDoEstado(status: StatusDaCampanha): string {
  return APARENCIA[status]?.rotulo ?? status;
}

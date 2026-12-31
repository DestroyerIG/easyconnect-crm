"use client";

import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { estaAtrasada, type Tarefa } from "@/lib/tarefas/tipos";

const inicioDoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** O prazo como se fala: "Venceu ontem", "Hoje, 14:00", "Quinta". */
export function usePrazoFalado() {
  const t = useT();
  const tag = useTagDeIdioma();
  return (tarefa: Pick<Tarefa, "due_date" | "status">): { tom: TomDoSelo; texto: string } => {
    if (tarefa.status === "done") return { tom: "ok", texto: t("Feita") };
    if (tarefa.status === "cancelled") return { tom: "neutro", texto: t("Cancelada") };
    if (!tarefa.due_date) return { tom: "neutro", texto: t("Sem prazo") };

    const prazo = new Date(tarefa.due_date);
    const agora = new Date();
    const dias = Math.round((inicioDoDia(prazo) - inicioDoDia(agora)) / 86_400_000);
    const hora = prazo.toLocaleTimeString(tag, { hour: "2-digit", minute: "2-digit" });
    const data = prazo.toLocaleDateString(tag, {
      day: "numeric",
      month: "long",
      ...(prazo.getFullYear() !== agora.getFullYear() && Math.abs(dias) > 120 ? { year: "numeric" as const } : {}),
    });

    if (estaAtrasada(tarefa, agora)) {
      if (dias === 0) return { tom: "espera", texto: t("Venceu hoje, {hora}").replace("{hora}", () => hora) };
      if (dias === -1) return { tom: "espera", texto: t("Venceu ontem") };
      return { tom: "espera", texto: t("Venceu em {data}").replace("{data}", () => data) };
    }
    if (dias === 0) return { tom: "espera", texto: t("Hoje, {hora}").replace("{hora}", () => hora) };
    if (dias === 1) return { tom: "equipe", texto: t("Amanhã, {hora}").replace("{hora}", () => hora) };
    if (dias < 7) {
      const dia = prazo.toLocaleDateString(tag, { weekday: "long" }).replace("-feira", "");
      return { tom: "equipe", texto: `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${hora}` };
    }
    return { tom: "equipe", texto: data };
  };
}

export function SeloDoPrazo({ tarefa }: { tarefa: Pick<Tarefa, "due_date" | "status"> }) {
  const { tom, texto } = usePrazoFalado()(tarefa);
  return <Selo tom={tom}>{texto}</Selo>;
}

/** O que mais se precisa saber da tarefa sem abrir: só o que foge do comum. */
export function useDetalheDaTarefa() {
  const t = useT();
  return (tarefa: Tarefa): string =>
    [
      tarefa.priority === "urgent"
        ? t("Prioridade urgente")
        : tarefa.priority === "high"
          ? t("Prioridade alta")
          : tarefa.priority === "low"
            ? t("Prioridade baixa")
            : null,
      tarefa.status === "in_progress" ? t("em andamento") : null,
      tarefa.recurrence || tarefa.recurrence_source_id ? t("repete") : null,
    ]
      .filter((x) => x !== null)
      .join(", ")
      .replace(/^./, (c) => c.toUpperCase());
}

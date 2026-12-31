"use client";

import Link from "next/link";
import { useState } from "react";

import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import type { Sector } from "@/hooks/team/useSectors";
import { agrupaPorPrazo, estaEncerrada, type FaixaDePrazo, type Tarefa } from "@/lib/tarefas/tipos";
import { Check } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { ExcluirTarefa } from "./ExcluirTarefa";
import { SeloDeSetor } from "./SeloDeSetor";
import { SeloDoPrazo, useDetalheDaTarefa } from "./SeloDoPrazo";

/** A lista estreita, da ficha do negócio e do painel da conversa. A tela de Tarefas usa `TabelaDeTarefas`. */
const SEM_SETOR: ReadonlyMap<string, Sector> = new Map();

interface Props {
  tarefas: Tarefa[];
  podeEditar: boolean;
  aoAlternarConcluida: (tarefa: Tarefa) => Promise<unknown>;
  aoEditar: (tarefa: Tarefa) => void;
  aoApagar: (tarefa: Tarefa) => Promise<unknown>;
  /**
   * Mostrar de qual negócio é cada tarefa, com o atalho para ele. A tela de
   * Tarefas mostra; o dossiê não — lá dentro todas são do mesmo negócio, e
   * repetir o nome dele em cada linha só tomaria espaço.
   */
  mostrarNegocio?: boolean;
  /**
   * Os setores por id, para dar NOME ao que o servidor decidiu (#4883): a
   * tarefa chega com `setor: { id, origem }`, e é aqui que o id vira chip.
   * Quem monta é a tela de Tarefas, que já busca setores e equipe — e só com o
   * módulo opcional ligado (doc 213). Ausente = sem chip: a lista do painel do
   * inbox e a do dossiê não pedem setores a ninguém.
   */
  setores?: ReadonlyMap<string, Sector>;
}

function Linha({
  tarefa,
  podeEditar,
  aoAlternarConcluida,
  aoEditar,
  aoExcluir,
  mostrarNegocio,
  nomeDoResponsavel,
  setores,
}: {
  tarefa: Tarefa;
  podeEditar: boolean;
  aoAlternarConcluida: (t: Tarefa) => Promise<unknown>;
  aoEditar: (t: Tarefa) => void;
  aoExcluir: (t: Tarefa) => void;
  mostrarNegocio: boolean;
  /** Já resolvido por quem monta a lista; `null` = sem responsável conhecido. */
  nomeDoResponsavel: string | null;
  setores: ReadonlyMap<string, Sector>;
}) {
  const t = useT();
  const [ocupada, setOcupada] = useState(false);
  const encerrada = estaEncerrada(tarefa);
  const detalhe = [useDetalheDaTarefa()(tarefa), nomeDoResponsavel].filter(Boolean).join(", ");

  async function alternar() {
    setOcupada(true);
    try {
      await aoAlternarConcluida(tarefa);
    } finally {
      setOcupada(false);
    }
  }

  return (
    <div className="flex items-start gap-3 border-b border-border px-3 py-3 last:border-b-0">
      <button
        type="button"
        role="checkbox"
        aria-checked={encerrada}
        aria-label={encerrada ? t("Reabrir a tarefa") : t("Marcar como concluída")}
        disabled={ocupada || !podeEditar}
        onClick={() => void alternar()}
        className={cn(
          // O `before` estende a área de toque a 44px sem crescer o desenho.
          "relative mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[3px_7px_3px_7px] border-[1.5px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden pointer-coarse:before:absolute pointer-coarse:before:-inset-3 pointer-coarse:before:content-['']",
          encerrada ? "border-cta bg-cta text-cta-foreground" : "border-border-control hover:border-cta",
        )}
      >
        {encerrada ? <Check size={13} weight="bold" aria-hidden /> : null}
      </button>

      <div className="min-w-0 flex-1">
        <p className={cn("font-semibold wrap-anywhere", encerrada && "text-text-muted", tarefa.status === "cancelled" && "line-through")}>
          {tarefa.title}
        </p>
        {tarefa.description ? <p className="truncate text-sm text-text-muted">{tarefa.description}</p> : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-text-muted">
          <SeloDoPrazo tarefa={tarefa} />
          {detalhe}
          <SeloDeSetor setor={tarefa.setor} setores={setores} />
          {mostrarNegocio && tarefa.lead ? (
            <Link
              href={`/app/leads/${tarefa.lead.id}`}
              className="min-w-0 underline-offset-4 wrap-anywhere hover:text-cta-forte hover:underline"
            >
              {tarefa.lead.title}
            </Link>
          ) : null}
        </div>
      </div>

      {podeEditar ? (
        <MaisDaLinha
          rotulo={t("Ações de {nome}").replace("{nome}", () => tarefa.title)}
          itens={[
            { nome: t("Editar a tarefa"), aoEscolher: () => aoEditar(tarefa) },
            { nome: t("Excluir a tarefa"), perigo: true, aoEscolher: () => aoExcluir(tarefa) },
          ]}
        />
      ) : null}
    </div>
  );
}

export function ListaDeTarefas({
  tarefas,
  podeEditar,
  aoAlternarConcluida,
  aoEditar,
  aoApagar,
  mostrarNegocio = true,
  setores = SEM_SETOR,
}: Props) {
  const t = useT();
  const usuario = useUser();
  const [excluindo, setExcluindo] = useState<Tarefa | null>(null);
  const grupos = agrupaPorPrazo(tarefas);
  // Os nomes vêm da lista de responsáveis, que é `agent`+ na rota: para quem só
  // lê, a consulta nem sai e a linha fica sem o nome, nunca com um id cru.
  const membros = useAssignableMembers(podeEditar);
  const nomes = new Map((membros.data ?? []).map((m) => [m.user_id, m.full_name]));

  function nomeDoResponsavel(tarefa: Tarefa): string | null {
    if (!tarefa.assigned_to) return null;
    if (tarefa.assigned_to === usuario.id) return t("Você");
    return nomes.get(tarefa.assigned_to) ?? null;
  }

  const rotuloDaFaixa: Record<FaixaDePrazo, string> = {
    atrasada: t("Vencidas"),
    hoje: t("Hoje"),
    esta_semana: t("Esta semana"),
    mais_tarde: t("Mais tarde"),
    sem_prazo: t("Sem prazo"),
    encerrada: t("Encerradas"),
  };

  if (grupos.length === 0) return <p className="text-text-muted">{t("Nenhuma tarefa por aqui")}</p>;

  return (
    <div className="grid gap-4">
      {grupos.map((grupo) => (
        <section key={grupo.faixa}>
          <h2 className={cn("mb-1 px-3 text-sm font-semibold", grupo.faixa === "atrasada" ? "text-espera-texto" : "text-text-muted")}>
            {rotuloDaFaixa[grupo.faixa]}
          </h2>
          <div className="quina-p border border-border bg-surface">
            {grupo.tarefas.map((tarefa) => (
              <Linha
                key={tarefa.id}
                tarefa={tarefa}
                podeEditar={podeEditar}
                aoAlternarConcluida={aoAlternarConcluida}
                aoEditar={aoEditar}
                aoExcluir={setExcluindo}
                mostrarNegocio={mostrarNegocio}
                nomeDoResponsavel={nomeDoResponsavel(tarefa)}
                setores={setores}
              />
            ))}
          </div>
        </section>
      ))}
      <ExcluirTarefa tarefa={excluindo} aoFechar={() => setExcluindo(null)} aoExcluir={aoApagar} />
    </div>
  );
}

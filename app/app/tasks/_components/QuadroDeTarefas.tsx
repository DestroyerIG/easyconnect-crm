"use client";

import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { useState } from "react";

import { FotoDoContato } from "@/components/kanban/FotoDoContato";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import type { Sector } from "@/hooks/team/useSectors";
import { useTasks, type FiltrosDeTarefa } from "@/hooks/tasks/useTasks";
import {
  cargaAtingiuOLimite,
  COLUNA_SEM_SITUACAO,
  colunasDoQuadro,
  LIMITE_DO_QUADRO,
  type ColunaDoQuadro,
} from "@/lib/tarefas/quadro";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import { estaEncerrada, type SituacaoDaTarefa, type Tarefa } from "@/lib/tarefas/tipos";
import { cn } from "@/lib/utils";

import { SeloDeSetor } from "./SeloDeSetor";
import { SeloDoPrazo, useDetalheDaTarefa } from "./SeloDoPrazo";

const SEM_SETOR: ReadonlyMap<string, Sector> = new Map();

/**
 * O QUADRO DE TAREFAS (#4028) — as quatro situações como colunas.
 *
 * ─── Por que ele REUSA o desenho do quadro do funil, e não inventa um ──────
 *
 * O produto já tem um quadro (`components/kanban/`): `DragDropContext` na
 * raiz, uma coluna `Droppable` por etapa com cabeçalho preso e contagem, e
 * cartões `Draggable` numa faixa horizontal que rola com `snap` no celular.
 * Repetir isso aqui com outra gramática daria duas telas que ensinam gestos
 * diferentes para a mesma pessoa. O que muda é o OBJETO (tarefa, não negócio) e
 * o destino (a situação, não a etapa) — o gesto é o mesmo.
 *
 * ─── O que este quadro NÃO faz ─────────────────────────────────────────────
 *
 *  · Não reordena dentro da coluna. A ordem é a da consulta (prazo), e uma
 *    posição gravada por tarefa exigiria coluna nova no banco — decisão de
 *    produto que esta fatia não toma. O arrasto dentro da MESMA coluna é
 *    ignorado de propósito.
 *  · Não é um caminho novo de escrita. Soltar o cartão chama o MESMO
 *    `PATCH /api/v1/tasks/:id` do formulário, com `{ status }` e mais nada.
 *    É o que faz duas abas moverem a mesma tarefa sem apagar o que a outra
 *    acabou de salvar: a escrita é parcial, e a última vence.
 *
 * ─── A carga é limitada, e a tela diz quando cortou ────────────────────────
 *
 * `?limite=200` (ver `LIMITE_DO_QUADRO`). Sem isso, um quadro com a base
 * inteira derruba a aba de quem tem anos de tarefa concluída. Quando a resposta
 * vem no teto, a faixa de aviso aparece: um quadro que esconde metade das
 * tarefas sem dizer nada é pior que uma lista paginada.
 */
export function QuadroDeTarefas({
  podeEditar,
  filtros,
  mostrar,
  aoEditar,
  setores = SEM_SETOR,
}: {
  podeEditar: boolean;
  /**
   * Os setores por id, para dar NOME ao que o servidor decidiu (#4883): a
   * tarefa chega com `setor: { id, origem }`, e é aqui que o id vira chip.
   * Quem monta é a tela de Tarefas, que já busca setores e equipe — e só com o
   * módulo opcional ligado (doc 213). Ausente = sem chip: a lista do painel do
   * inbox e a do dossiê não pedem setores a ninguém.
   */
  setores?: ReadonlyMap<string, Sector>;
  /** Os filtros da tela (responsável e funil). A situação NÃO entra: as colunas são as situações. */
  filtros: FiltrosDeTarefa;
  /** A busca da tela, sobre o que já veio. */
  mostrar?: (tarefa: Tarefa) => boolean;
  aoEditar: (tarefa: Tarefa) => void;
}) {
  const t = useT();
  const usuario = useUser();
  const detalhe = useDetalheDaTarefa();
  const { tarefas, carregando, falhou, recarregar, editarTarefa } = useTasks({
    ...filtros,
    limite: LIMITE_DO_QUADRO,
  });
  const membros = useAssignableMembers(podeEditar);
  const nomes = new Map((membros.data ?? []).map((m) => [m.user_id, m.full_name]));


  /**
   * O CARTÃO JÁ MUDOU DE COLUNA, mesmo antes de o servidor responder.
   *
   * `id → { de, para }` das movimentações desta sessão. Sem isto, soltar o
   * cartão faria ele voltar para a coluna de origem até o refetch chegar — e o
   * gesto pareceria não ter funcionado.
   *
   * A sobreposição VALE ENQUANTO a tarefa carregada ainda mostra a situação de
   * onde ela saiu (`de`), e SAI quando a escrita termina — com sucesso ou
   * falha. No sucesso, o `editarTarefa` só resolve depois do refetch, então o
   * dado carregado já diz `para` (ou outra coisa, se outra aba escreveu no
   * meio) quando a sobreposição sai. Se ela ficasse, a tarefa que depois
   * VOLTASSE a `de` — pelo formulário ou por outra aba — seguiria presa em
   * `para`, porque a regra casaria de novo. Quem manda é sempre o dado que
   * veio do servidor.
   */
  const [movidas, setMovidas] = useState<
    Record<string, { de: SituacaoDaTarefa; para: SituacaoDaTarefa }>
  >({});

  function situacaoEmVigor(tarefa: Tarefa): SituacaoDaTarefa {
    const movida = movidas[tarefa.id];
    return movida && tarefa.status === movida.de ? movida.para : tarefa.status;
  }

  function aoSoltar(resultado: DropResult): void {
    // A tela não convida quem só lê ao gesto que a rota vai recusar — mas o
    // guarda fica aqui também, porque `isDragDisabled` é cortesia, não
    // autorização (a mesma régua do botão "Nova tarefa").
    if (!podeEditar) return;

    const destino = resultado.destination;
    if (!destino) return;
    if (destino.droppableId === resultado.source.droppableId) return;
    // "Sem situação" não é valor de banco: é o balde do que não casa com
    // nenhuma coluna. Soltar ali não teria o que gravar.
    if (destino.droppableId === COLUNA_SEM_SITUACAO) return;

    const para = destino.droppableId as SituacaoDaTarefa;
    const id = resultado.draggableId;
    // `de` é a situação GRAVADA (não a que a tela mostra): é ela que a regra
    // de `situacaoEmVigor` compara com o dado carregado.
    const de = tarefas.find((c) => c.id === id)?.status;
    if (!de) return;

    const soltarSobreposicao = () =>
      setMovidas((atual) => {
        const proximo = { ...atual };
        delete proximo[id];
        return proximo;
      });
    setMovidas((atual) => ({ ...atual, [id]: { de, para } }));
    // Deu certo: a sobreposição sai (o porquê está no cabeçalho de `movidas`).
    void editarTarefa(id, { status: para }).then(soltarSobreposicao, (erro) => {
      // A escrita falhou: o cartão VOLTA para onde estava, e o motivo aparece.
      // Deixá-lo na coluna nova seria a tela mentindo sobre o que está gravado.
      soltarSobreposicao();
      showApiError(erro);
    });
  }

  const rotuloDaColuna: Record<ColunaDoQuadro, string> = {
    pending: t("Ainda não começou"),
    in_progress: t("Em andamento"),
    done: t("Feita"),
    cancelled: t("Cancelada"),
    sem_situacao: t("Sem situação"),
  };

  function nomeDoResponsavel(tarefa: Tarefa): string | null {
    if (!tarefa.assigned_to) return null;
    if (tarefa.assigned_to === usuario.id) return t("Você");
    return nomes.get(tarefa.assigned_to) ?? null;
  }

  if (falhou) {
    return (
      <QuadroDaTela>
        <p role="alert" className="mb-3 text-error-fg">
          {t("Não foi possível carregar as tarefas.")}
        </p>
        <Button variant="outline" size="sm" onClick={() => void recarregar()}>
          {t("Tentar de novo")}
        </Button>
      </QuadroDaTela>
    );
  }

  if (carregando) {
    return (
      <div role="status" aria-label={t("Carregando…")} className="grid gap-3.5 md:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="quina h-64 w-full max-md:not-first:hidden" />
        ))}
      </div>
    );
  }

  const colunas = colunasDoQuadro(
    tarefas
      .filter((tarefa) => mostrar?.(tarefa) ?? true)
      .map((tarefa) => ({ ...tarefa, status: situacaoEmVigor(tarefa) })),
  );

  return (
    <div data-testid="tarefas-quadro" className="grid gap-3">
      {cargaAtingiuOLimite(tarefas) && (
        <p role="status" className="quina-p bg-warning-bg px-4 py-3 text-warning-fg">
          {t("Aqui estão as primeiras {n} tarefas. Use os filtros para ver as demais.").replace(
            "{n}",
            String(LIMITE_DO_QUADRO),
          )}
        </p>
      )}

      <DragDropContext onDragEnd={aoSoltar}>
        <div className="flex snap-x snap-mandatory items-start gap-3.5 overflow-x-auto pb-2 max-md:-mx-4 max-md:scroll-px-4 max-md:px-4">
          {colunas.map(({ coluna, tarefas: daColuna }) => (
            <section
              key={coluna}
              data-testid={`tarefas-coluna-${coluna}`}
              data-coluna={coluna}
              className="quina w-[85vw] max-w-80 shrink-0 snap-start bg-accent-50 p-2.5 md:w-auto md:max-w-none md:min-w-[230px] md:flex-1 dark:bg-accent-soft"
            >
              <header className="flex items-baseline justify-between gap-2 px-1.5 pt-1 pb-2">
                <h2 className="min-w-0 truncate font-display text-[19px] font-semibold">{rotuloDaColuna[coluna]}</h2>
                <span className="font-semibold text-text-muted tabular-nums">{daColuna.length}</span>
              </header>

              <Droppable droppableId={coluna} isDropDisabled={!podeEditar}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={cn("quina-p min-h-24", snapshot.isDraggingOver && "bg-cta-leve")}
                  >
                    {daColuna.map((tarefa, indice) => {
                      const contato = tarefa.lead?.contact ?? tarefa.contact;
                      const cliente = contato ? rotuloDoContato(contato, t) : tarefa.lead?.title;
                      const mais = [detalhe(tarefa), nomeDoResponsavel(tarefa)].filter(Boolean).join(", ");
                      return (
                        <Draggable
                          key={tarefa.id}
                          draggableId={tarefa.id}
                          index={indice}
                          isDragDisabled={!podeEditar}
                        >
                          {(arraste, estado) => (
                            <div
                              ref={arraste.innerRef}
                              {...arraste.draggableProps}
                              {...arraste.dragHandleProps}
                              data-testid={`tarefa-no-quadro-${tarefa.id}`}
                              className={cn(
                                "quina-p mb-2 border border-border bg-surface p-3 shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
                                estado.isDragging && "shadow-lg ring-2 ring-cta",
                              )}
                            >
                              {podeEditar ? (
                                <button
                                  type="button"
                                  onClick={() => aoEditar(tarefa)}
                                  className={cn(
                                    "block w-full rounded-sm text-left font-semibold wrap-anywhere hover:text-cta-forte focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11",
                                    estaEncerrada(tarefa) && "text-text-muted",
                                  )}
                                >
                                  {tarefa.title}
                                </button>
                              ) : (
                                <p className="font-semibold wrap-anywhere">{tarefa.title}</p>
                              )}
                              {cliente ? (
                                <p className="mt-1.5 flex items-center gap-2 text-sm" title={tarefa.lead?.title}>
                                  {contato ? (
                                    <FotoDoContato
                                      contactId={tarefa.lead?.contact_id ?? tarefa.contact_id}
                                      temFoto={false}
                                      nome={cliente}
                                    />
                                  ) : null}
                                  <span className="min-w-0 wrap-anywhere">{cliente}</span>
                                </p>
                              ) : null}
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-muted">
                                {estaEncerrada(tarefa) ? null : <SeloDoPrazo tarefa={tarefa} />}
                                {mais}
                                <SeloDeSetor setor={tarefa.setor} setores={setores} />
                              </div>
                            </div>
                          )}
                        </Draggable>
                      );
                    })}
                    {provided.placeholder}
                    {daColuna.length === 0 && !snapshot.isDraggingOver && (
                      <p className="px-1.5 py-6 text-center text-sm text-text-muted">{t("Nada aqui")}</p>
                    )}
                  </div>
                )}
              </Droppable>
            </section>
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}

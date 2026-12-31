"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DragDropContext, type DropResult } from "@hello-pangea/dnd";
import { useQueryClient } from "@tanstack/react-query";
import { useT } from "@/hooks/i18n/useT";
import { useAbrirNegocio } from "@/hooks/kanban/useAbrirNegocio";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { chaveDoQuadro, useBoard } from "@/hooks/kanban/useBoard";
import { useMoveCard, type MoveArgs, type RecusaDeCampos, type RetomadaPendente } from "@/hooks/kanban/useMoveCard";
import { useRenameStage } from "@/hooks/kanban/useRenameStage";
import { CamposObrigatoriosDialog } from "./CamposObrigatoriosDialog";
import { LoseLeadDialog } from "./LoseLeadDialog";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useAtRiskLeads } from "@/hooks/leads/useAtRiskLeads";
import { useReactivations } from "@/hooks/leads/useReactivations";
import { midpoint } from "@/lib/kanban/fractional-indexing";
import { larguraDaEtapa, tonsDasEtapas } from "@/lib/kanban/tom-da-etapa";
import { MOEDA_PADRAO, somaPorMoeda } from "@/lib/money";
import { ordenarEtapasDoFunil } from "@/lib/kanban/ordem-das-etapas";
import { posicaoNoFimDaEtapa, proximoNaEtapaInteira } from "@/lib/kanban/vizinho-na-etapa";
import { compararNaEtapa, posicaoNoTopoDaEtapa } from "@/lib/kanban/entrada-na-etapa";
import { decideMotivoDaPerda } from "@/lib/leads/motivo-da-perda";
import type { Lead } from "@/lib/types/leads";
import type { BoardData, Pipeline, Stage } from "@/lib/kanban/types";
import { StageColumn } from "./StageColumn";
import { NavegacaoDasEtapas } from "./celular/NavegacaoDasEtapas";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { RetomarComoNovoNegocioDialog } from "./RetomarComoNovoNegocioDialog";
import { camposPorEscopo, camposDoFunil } from "@/lib/leads/campos-do-funil";
import { motivosDeGanhoDoFunil } from "@/lib/leads/motivo-do-ganho-do-funil";

interface KanbanBoardProps {
  pipelineId: string;
  /** Optional override: if provided, skips internal useBoard fetch. */
  stages?: Stage[];
  leads?: Lead[];
  pipeline?: Pipeline;
  selectedIds?: string[];
  /**
   * Ids que chegaram por evento remoto, quando o board recebe os dados de fora.
   *
   * Quem assina o realtime é quem chama `useBoard` com o pipeline — e nesta
   * página é o _client, não este componente (aqui `useBoard(null)` fica
   * desligado por causa do `useExternal`). Sem esta prop o pulso nasce no lugar
   * certo e morre na fronteira: o dado vem por prop e o sinal ficava para trás.
   */
  pulses?: Map<string, number>;
  onSelectionChange?: (ids: string[]) => void;
  /** Lead a abrir já na montagem (deep link `?lead=` — ver o dossiê abaixo). */
  leadInicial?: string | null;
  /**
   * O ENDEREÇO DA PÁGINA INTEIRA (#4151) — montado pela página do funil, que é
   * quem tem `pathname`/`searchParams` na mão e sabe qual filtro está na URL.
   * Presente, o dossiê ganha o botão "Expandir"; ausente (lista, calendário,
   * quadro embutido), continua só o painel.
   */
  hrefDoNegocio?: (leadId: string) => string;
  /**
   * `manager`+ pode renomear a etapa direto no cabeçalho da coluna — mesmo
   * corte de papel da rota (`PATCH .../stages/:stageId`, `requireRole("manager")`).
   * `viewer`/`agent` também abrem este board (ele não é rota manager-only),
   * então o cabeçalho fica só leitura para eles.
   */
  podeRenomearEtapa?: boolean;
  /** "Mostrar detalhes no cartão", escolhido na página. */
  detalhes?: boolean;
  /** A cor da etapa pinta a coluna inteira (preferência de quem olha). */
  corNaColuna?: boolean;
  /**
   * Quadro de funil ARQUIVADO (#1298): abre para OLHAR, e nada aqui grava —
   * sem arrastar card, sem menu de ações, sem seleção em lote e sem dossiê.
   * É a razão de o funil arquivado ser abrível sem desarquivar.
   */
  somenteLeitura?: boolean;
  /** "Selecionar" ligado na página (no celular mostra a caixa de cada cartão). */
  modoSelecao?: boolean;
}

function groupLeadsByStage(stages: Stage[], leads: Lead[]): Map<string, Lead[]> {
  const map = new Map<string, Lead[]>();
  for (const stage of stages) map.set(stage.id, []);
  for (const lead of leads) {
    const bucket = map.get(lead.stage_id);
    if (bucket) bucket.push(lead);
  }
  // A rota já devolve `position_in_stage, id` — este sort repete a MESMA régua
  // (com o desempate por `id`) para a tela não depender da ordem de chegada:
  // sem o desempate, dois cards empatados trocavam de lugar a cada render
  // (#3461).
  for (const list of map.values()) {
    list.sort(compararNaEtapa);
  }
  return map;
}

export function BoardSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-hidden">
      <Skeleton className="h-[76px] w-full rounded-[76px_4px_76px_4px] max-lg:hidden" />
      <div className="grid gap-3.5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((c) => (
          <div key={c} className="grid gap-2.5 max-lg:not-first:hidden">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="quina h-32 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Vão entre as colunas e o menor tamanho de cada uma, em px. */
const VAO = 14;
const MENOR_COLUNA = 204;

export function KanbanBoard({
  pipelineId,
  stages: stagesProp,
  leads: leadsProp,
  pipeline: pipelineProp,
  selectedIds,
  pulses: pulsesProp,
  onSelectionChange,
  leadInicial,
  hrefDoNegocio,
  podeRenomearEtapa = false,
  detalhes = false,
  corNaColuna = false,
  somenteLeitura = false,
  modoSelecao = false,
}: KanbanBoardProps) {
  const t = useT();
  const celular = useTelaDeCelular();
  const useExternal = stagesProp !== undefined && leadsProp !== undefined;
  const queryResult = useBoard(useExternal ? null : pipelineId);
  // O funil INTEIRO, sem o filtro da página: com `leads` vindo de fora esse
  // `data.leads` é a lista já filtrada, e é do cache `chaveDoQuadro(pipelineId)`
  // — preenchido pela página sem filtro — que o `after` do arrasto é lido.
  const qc = useQueryClient();
  const renameStage = useRenameStage(pipelineId);
  // A RECUSA DE CAMPOS ABRE DIÁLOGO, não toast (issue #1536): o 422 traz em
  // `details.faltando` o que falta, o diálogo coleta, e o reenvio leva os
  // valores NA MESMA escrita que muda a etapa. O hook é o MESMO de antes —
  // esta opção só troca o destino do erro.
  const [recusaDeCampos, setRecusaDeCampos] = useState<RecusaDeCampos | null>(null);
  const [retomada, setRetomada] = useState<RetomadaPendente | null>(null);
  const [perdaPendente, setPerdaPendente] = useState<MoveArgs | null>(null);
  const moveCard = useMoveCard(pipelineId, {
    onCamposFaltando: setRecusaDeCampos,
    onRetomada: setRetomada,
  });
  // `mutate` é estável; o objeto `moveCard` muda a cada render (#4788).
  const mutarMove = moveCard.mutate;
  const { data: members } = useAssignableMembers(true);
  const ownerNames = useMemo(
    () => new Map((members ?? []).map((m) => [m.user_id, m.full_name])),
    [members],
  );
  // Esfriando vem do MESMO radar que alimenta /app/radar — o board não
  // reclassifica nada (contrato §3.3). `em_voo` fica de fora: a IA já prometeu
  // voltar, então não há decisão pendente para o humano.
  const { data: atRisk } = useAtRiskLeads();
  // As propostas vivas vêm da MESMA forma que o risco: uma lista por org, que o
  // card consome sem saber de onde veio. Ver o cabeçalho da rota.
  const { data: propostasVivas } = useReactivations();
  const reactivations = useMemo(() => {
    const m = new Map<string, { proposalId: string; expiresAt: string }>();
    for (const p of propostasVivas ?? []) {
      m.set(p.lead_id, { proposalId: p.proposal_id, expiresAt: p.expires_at });
    }
    return m;
  }, [propostasVivas]);
  const coolingIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of atRisk?.items ?? []) {
      if (item.pipeline_id !== pipelineId) continue;
      if (item.risk === "em_risco" || item.risk === "critico") ids.add(item.id);
    }
    return ids;
  }, [atRisk, pipelineId]);
  // A tag canônica do pipeline é a ÚNICA que fica no card (como ponto de 6px);
  // as outras saem para o hover. Já existe em settings — não inventa campo.
  const canonicalTags = useMemo(() => {
    const raw = (pipelineProp ?? queryResult.data?.pipeline)?.settings?.canonical_tags;
    return Array.isArray(raw) ? raw.filter((t): t is string => typeof t === "string") : [];
  }, [pipelineProp, queryResult.data?.pipeline]);

  const abrirNegocio = useAbrirNegocio();
  const [internalSelected, setInternalSelected] = useState<Set<string>>(new Set());
  const selectedLeadIds = useMemo(
    () => (selectedIds ? new Set(selectedIds) : internalSelected),
    [selectedIds, internalSelected],
  );

  // `useMemo` (#4788): um objeto novo a cada render invalidava o `grouped` e os
  // callbacks que chegam aos cards — o quadro inteiro redesenhava.
  const data = useMemo(
    () =>
      useExternal
        ? {
            pipeline: pipelineProp ?? ({} as Pipeline),
            stages: stagesProp,
            leads: leadsProp,
          }
        : queryResult.data,
    [useExternal, pipelineProp, stagesProp, leadsProp, queryResult.data],
  );
  // Endereço antigo com `?lead=`: abre a página do negócio no lugar do quadro.
  const router = useRouter();
  const achou = Boolean(leadInicial && !somenteLeitura && data?.leads.some((l) => l.id === leadInicial));
  useEffect(() => {
    if (achou) router.replace(`/app/leads/${leadInicial}/pagina`);
  }, [achou, leadInicial, router]);
  // Os callbacks que atravessam até os cards leem `data` e a seleção por ref
  // (#4788): com eles nas dependências, cada move, evento de realtime ou clique
  // de seleção trocava a função de todos os cards e redesenhava o quadro.
  const dataAtual = useRef(data);
  const selecaoAtual = useRef(selectedLeadIds);
  useEffect(() => {
    dataAtual.current = data;
    selecaoAtual.current = selectedLeadIds;
  }, [data, selectedLeadIds]);
  // O último card solto pelo arraste fica visível mesmo além do corte da
  // coluna (`lib/kanban/limite-da-coluna.ts`).
  const [soltoId, setSoltoId] = useState<string | null>(null);

  /**
   * As colunas do quadro, na ordem do funil (#3874).
   *
   * A rota já devolve `position` ascendente, e este `sort` NÃO é redundante: é
   * a régua ÚNICA (`ordenarEtapasDoFunil`) que o seletor de etapa do card usa
   * também. Enquanto a ordem era só a do array, o quadro e o seletor só
   * concordavam por coincidência — bastava uma prop vinda de deep link, de
   * cache antigo ou de outra leitura para o dono reordenar em Configurações e
   * ver o seletor na ordem velha. Etapa ARQUIVADA fica de fora: ela é
   * histórico, e o quadro nunca a mostrou (a rota já a filtra).
   */
  const etapasDoQuadro = useMemo(
    () => ordenarEtapasDoFunil(data?.stages ?? []).filter((e) => !e.is_archived),
    [data?.stages],
  );
  /**
   * A ETAPA À VISTA NO CELULAR (uma por vez). Abre na etapa do lead pedido no
   * endereço (`?lead=`), senão na primeira. Guardada por id: a etapa continua a
   * mesma quando o funil recarrega ou uma etapa nova entra antes dela.
   */
  const [etapaNoCelular, setEtapaNoCelular] = useState<string | null>(() =>
    leadInicial ? (data?.leads.find((l) => l.id === leadInicial)?.stage_id ?? null) : null,
  );
  const indiceNoCelular = Math.max(
    0,
    etapasDoQuadro.findIndex((e) => e.id === etapaNoCelular),
  );
  const irParaEtapa = useCallback(
    (k: number) => setEtapaNoCelular(etapasDoQuadro[k]?.id ?? null),
    [etapasDoQuadro],
  );
  const toqueInicial = useRef<{ x: number; y: number } | null>(null);
  const isLoading = useExternal ? false : queryResult.isLoading;
  const isError = useExternal ? false : queryResult.isError;
  const error = useExternal ? null : queryResult.error;

  // Funil arquivado (#1298): o deep link `?lead=` também não abre o dossiê —
  // ele tem ações de escrita, e o quadro em leitura não as oferece.

  const grouped = useMemo(() => {
    if (!data) return null;
    return groupLeadsByStage(etapasDoQuadro, data.leads);
  }, [data, etapasDoQuadro]);

  // A fita e as colunas têm as mesmas larguras: a etapa com mais dinheiro é a mais
  // larga. Com mais de uma moeda, compara na que mais aparece, sem converter.
  const tons = useMemo(() => tonsDasEtapas(etapasDoQuadro), [etapasDoQuadro]);
  const grade = useMemo(() => {
    const moeda = (l: Lead) => l.currency ?? MOEDA_PADRAO;
    const vezes = [...somaPorMoeda(data?.leads ?? [], (l) => (l.value_cents == null ? null : 1), moeda)];
    const principal = vezes.sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0]?.[0] ?? MOEDA_PADRAO;
    const somas = etapasDoQuadro.map(
      (e) => somaPorMoeda(grouped?.get(e.id) ?? [], (l) => l.value_cents, moeda).get(principal) ?? 0,
    );
    const maior = Math.max(0, ...somas);
    return {
      gridTemplateColumns: etapasDoQuadro
        .map((e, i) => `minmax(${MENOR_COLUNA}px, ${(e.is_lost ? 2.6 : larguraDaEtapa(somas[i] ?? 0, maior)).toFixed(2)}fr)`)
        .join(" "),
      columnGap: VAO,
      minWidth: etapasDoQuadro.length * MENOR_COLUNA + (etapasDoQuadro.length - 1) * VAO,
    };
  }, [data?.leads, etapasDoQuadro, grouped]);

  // Um conjunto por vez, e não um card por vez: o board recebe o resultado do
  // gesto já resolvido pela coluna (um card, um intervalo, a etapa inteira). A
  // versão anterior só sabia alternar UM id, e é por isso que "selecionar tudo"
  // não existia — cada card exigia uma volta pelo estado.
  const handleSelectMany = useCallback(
    (leadIds: string[], marcar: boolean) => {
      const apply = (prev: Set<string>): Set<string> => {
        const next = new Set(prev);
        for (const id of leadIds) {
          if (marcar) next.add(id);
          else next.delete(id);
        }
        return next;
      };
      if (onSelectionChange) {
        onSelectionChange(Array.from(apply(selecaoAtual.current)));
      } else {
        setInternalSelected((prev) => apply(prev));
      }
    },
    [onSelectionChange],
  );

  // Arrastar e "Mover para…" passam por aqui. A etapa de perda sem motivo abre a
  // janela do motivo ANTES do move, com a mesma regra que a rota aplica: sem
  // isso o move ia sem `lost_reason` e voltava como toast.
  const moverPara = useCallback(
    (args: MoveArgs) => {
      const etapa = dataAtual.current?.stages.find((s) => s.id === args.stageId);
      const lead = dataAtual.current?.leads.find((l) => l.id === args.leadId);
      // O motivo na linha só vale para o card que JÁ está perdido (reordenar na
      // coluna de perda). O reaberto volta a `open` com o `lost_reason` da perda
      // anterior — `fn_crm_lead_close_on_stage` não o limpa —, e reaproveitá-lo
      // gravaria a perda nova com a causa da antiga.
      const motivoAtual =
        lead && (lead.status === "lost" || lead.stage_id === args.stageId) ? lead.lost_reason : null;
      if (!decideMotivoDaPerda({ etapaDeDestino: etapa, motivoAtual }).ok) {
        setPerdaPendente(args);
        return;
      }
      mutarMove(args);
    },
    [mutarMove],
  );

  // O menu não tem ponto de soltura. Quem CHEGA a outra etapa entra no TOPO,
  // a mesma regra do `moveLeadHandler` sem posição (#3461); a mesma etapa é
  // reordenação e segue para o fim. As duas pontas leem a etapa INTEIRA (cache
  // do quadro, sem o filtro da página — #2545).
  const aoMoverPelaLista = useCallback(
    (lead: Lead, stageId: string) => {
      const funil =
        qc.getQueryData<BoardData>(chaveDoQuadro(pipelineId))?.leads ?? dataAtual.current?.leads ?? [];
      const etapa = funil.filter((l) => l.stage_id === stageId);
      moverPara({
        leadId: lead.id,
        stageId,
        positionInStage:
          stageId === lead.stage_id ? posicaoNoFimDaEtapa(etapa, lead.id) : posicaoNoTopoDaEtapa(etapa, lead.id),
        expectedUpdatedAt: lead.updated_at,
      });
    },
    [qc, pipelineId, moverPara],
  );

  const handleDragEnd = useCallback(
    (result: DropResult) => {
      // Funil arquivado é leitura: soltar um card não move nada (#1298).
      if (somenteLeitura) return;
      if (!data || !grouped) return;
      const { source, destination, draggableId } = result;
      if (!destination) return;
      if (
        source.droppableId === destination.droppableId &&
        source.index === destination.index
      ) {
        return;
      }

      const lead = data.leads.find((l) => l.id === draggableId);
      if (!lead) return;

      const destStageId = destination.droppableId;
      const destList = (grouped.get(destStageId) ?? []).filter(
        (l) => l.id !== draggableId,
      );

      const before = destination.index > 0 ? destList[destination.index - 1] : null;
      // `destList` sai do `grouped`, que a página já FILTROU. O de cima fica
      // sendo o vizinho visível — foi o que o operador escolheu ao soltar; o de
      // baixo, porém, tem de ser o próximo card da etapa INTEIRA depois dele.
      // Tirado da lista filtrada, `midpoint` devolvia `último + 1000` no fim da
      // coluna visível (a posição nascida do card escondido) e, entre dois
      // visíveis, a média caía em cima do escondido do meio — os dois cards
      // ficavam com a MESMA `position_in_stage` e o arrasto seguinte entre eles
      // era cancelado em silêncio (issue #2545). O funil sem filtro mora no
      // cache do quadro, que a página preenche inteiro.
      const etapaInteira =
        qc
          .getQueryData<BoardData>(chaveDoQuadro(pipelineId))
          ?.leads.filter((l) => l.stage_id === destStageId) ?? null;
      const after = proximoNaEtapaInteira(
        before ?? null,
        destList[destination.index] ?? null,
        etapaInteira,
        draggableId,
      );

      const newPosition = midpoint(
        before?.position_in_stage ?? null,
        after?.position_in_stage ?? null,
      );

      if (Number.isNaN(newPosition)) {
        // Collision — Wave 8 will handle global rebalance. For now, abort silently.
        return;
      }

      setSoltoId(lead.id);
      moverPara({
        leadId: lead.id,
        stageId: destStageId,
        positionInStage: newPosition,
        expectedUpdatedAt: lead.updated_at,
      });
    },
    [data, grouped, moverPara, qc, pipelineId, somenteLeitura],
  );

  if (isLoading) {
    return <BoardSkeleton />;
  }

  if (isError) {
    return (
      <Card className="m-4 p-6 text-sm text-text-muted">
        {t("Falha ao carregar o board.")}
        {error instanceof Error ? ` ${error.message}` : null}
      </Card>
    );
  }

  if (!data || !grouped) {
    return null;
  }

  if (etapasDoQuadro.length === 0) {
    return (
      <Card className="m-4 p-6 text-sm text-text-muted">
        {t("Nenhum negócio neste funil ainda.")}
      </Card>
    );
  }

  const etapaAtivaNoCelular = etapasDoQuadro[indiceNoCelular];
  const idsDaEtapaAtiva = (etapaAtivaNoCelular ? grouped.get(etapaAtivaNoCelular.id) : null)?.map((l) => l.id) ?? [];
  const todosDaEtapaAtiva =
    idsDaEtapaAtiva.length > 0 && idsDaEtapaAtiva.every((id) => selectedLeadIds.has(id));

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      {celular && (
        <NavegacaoDasEtapas
          etapas={etapasDoQuadro}
          leadsPorEtapa={grouped}
          indice={indiceNoCelular}
          onIr={irParaEtapa}
          podeRenomear={podeRenomearEtapa && !somenteLeitura}
          onRenomear={(stageId, nome) => renameStage.mutate({ stageId, name: nome })}
          emSelecao={!somenteLeitura && (modoSelecao || selectedLeadIds.size > 0)}
          todosSelecionados={todosDaEtapaAtiva}
          onAlternarTodos={() => handleSelectMany(idsDaEtapaAtiva, !todosDaEtapaAtiva)}
        />
      )}
      {/* UM contêiner de rolagem só, nos dois eixos. Rolar cada coluna por
          conta própria seria o desenho "Trello", mas o @hello-pangea/dnd não
          suporta Droppable rolável dentro de outro contêiner rolável ("nested
          scroll containers are currently not supported") — o arraste perderia
          a rolagem automática. Com o quadro como único pai rolável, o arraste
          continua inteiro, e o cabeçalho de cada etapa fica preso em cima
          (`sticky` em StageColumn). `items-start` no quadro + a faixa de dentro
          com `min-h-full`/`items-stretch`: a coluna curta ocupa a altura toda
          — inclusive depois de rolar além da tela (#3030) — e a comprida
          cresce com os cards, com o fundo acompanhando.
          Sem padding no ALTO: o `sticky` prende a fita na borda do conteúdo, e um
          `pt` deixava uma faixa acima dela por onde os cartões apareciam rolando. */}
      <div
        className={
          celular
            ? "flex min-h-0 flex-1 flex-col pb-6"
            : "-mx-(--respiro-da-pagina-lado) flex min-h-0 flex-1 items-start overflow-auto px-(--respiro-da-pagina-lado)"
        }
        data-quadro-do-funil
        aria-label={celular && etapaAtivaNoCelular ? `${t("Negócios em")} ${etapaAtivaNoCelular.name}` : undefined}
        onTouchStart={
          celular
            ? (e) => {
                const ini = e.touches[0];
                toqueInicial.current = ini ? { x: ini.clientX, y: ini.clientY } : null;
              }
            : undefined
        }
        onTouchEnd={
          celular
            ? (e) => {
                const ini = toqueInicial.current;
                toqueInicial.current = null;
                const fim = e.changedTouches[0];
                if (!ini || !fim) return;
                const dx = fim.clientX - ini.x;
                const dy = fim.clientY - ini.y;
                // Mesma régua do protótipo: 70px de lado e bem mais lado que altura.
                if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                  irParaEtapa(
                    Math.max(0, Math.min(etapasDoQuadro.length - 1, indiceNoCelular + (dx < 0 ? 1 : -1))),
                  );
                }
              }
            : undefined
        }
      >
        {/* A FAIXA entre o rolo e as colunas (#3030). O contêiner de fora é o
            único que rola; esta faixa é quem dá altura às colunas. Com o
            `min-h-full` da coluna medido contra a ALTURA VISÍVEL do quadro, a
            coluna vazia parava onde a tela terminava — e a área de soltar card
            com ela. Aqui a faixa tem `min-h-full` (nunca menos que a tela) e
            `items-stretch` (a mais comprida manda): todas as colunas ficam com
            a altura da mais comprida, e `w-max` mantém a largura do quadro.
            Não é um contêiner rolável novo — o de fora continua sendo o único —
            então o `@hello-pangea/dnd` segue com a rolagem automática do
            arraste (Droppable dentro de outro rolável ele não suporta). */}
        <div
          className={celular ? "flex w-full flex-col" : "grid min-h-full w-full items-stretch"}
          style={celular ? undefined : grade}
          data-faixa-das-etapas
        >
          {!celular && (
            // O fundo branco da fita, de ponta a ponta da tela.
            <div
              aria-hidden
              className="sticky top-0 z-[9] col-span-full row-start-1 -mx-(--respiro-da-pagina-lado) h-[76px] self-start bg-surface"
            />
          )}
          {etapasDoQuadro.map((stage, k) => (
            <StageColumn
              key={stage.id}
              stage={stage}
              leads={grouped.get(stage.id) ?? []}
              pipelineId={pipelineId}
              ownerNames={ownerNames}
              coolingIds={coolingIds}
              reactivations={reactivations}
              pulses={pulsesProp ?? queryResult.pulses}
              canonicalTags={canonicalTags}
              selectedLeadIds={selectedLeadIds}
              onSelectMany={handleSelectMany}
              onOpen={abrirNegocio}
              etapas={etapasDoQuadro}
              onMoverPara={aoMoverPelaLista}
              podeRenomear={podeRenomearEtapa}
              onRenomear={(nome) => renameStage.mutate({ stageId: stage.id, name: nome })}
              soltoId={soltoId}
              detalhes={detalhes}
              tom={tons.get(stage.id)}
              coluna={k + 1}
              primeira={k === 0}
              ultima={k === etapasDoQuadro.length - 1}
              corNaColuna={corNaColuna}
              somenteLeitura={somenteLeitura}
              noCelular={celular ? (k === indiceNoCelular ? "ativa" : "oculta") : undefined}
              emSelecao={modoSelecao}
            />
          ))}
        </div>
      </div>

      <CamposObrigatoriosDialog
        open={recusaDeCampos !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setRecusaDeCampos(null);
        }}
        recusa={recusaDeCampos}
        isPending={moveCard.isPending}
        wonReasons={motivosDeGanhoDoFunil(data.pipeline.settings ?? null)}
        onConfirmar={({ customFields, wonReason }) => {
          if (!recusaDeCampos) return;
          const { args } = recusaDeCampos;
          setRecusaDeCampos(null);
          moveCard.mutate({
            ...args,
            customFields,
            ...(wonReason !== undefined ? { wonReason } : {}),
          });
        }}
      />
      {/* Uma instância para o quadro todo: a `key` a remonta a cada pendência,
          senão o motivo escolhido e cancelado num negócio voltava marcado no próximo. */}
      <LoseLeadDialog
        key={perdaPendente?.leadId ?? "fechado"}
        open={perdaPendente !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setPerdaPendente(null);
        }}
        pipelineId={pipelineId}
        submitting={moveCard.isPending}
        onConfirm={(lostReason) => {
          if (!perdaPendente) return;
          setPerdaPendente(null);
          moveCard.mutate({ ...perdaPendente, lostReason });
        }}
      />
      {retomada && (
        <RetomarComoNovoNegocioDialog
          open
          onOpenChange={(v: boolean) => !v && setRetomada(null)}
          leadId={retomada.leadId}
          stageId={retomada.stageId}
          pipelineId={pipelineId}
        />
      )}
    </DragDropContext>
  );
}

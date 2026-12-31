"use client";
import { Draggable } from "@hello-pangea/dnd";
import { memo, useRef } from "react";
import { Fita, type PedacoDaFitaVisual } from "@/components/marca/Fita";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";
import { formatValorDoNegocio, MOEDA_PADRAO } from "@/lib/money";
import { rotuloDaRecorrencia } from "@/lib/leads/valor-recorrente";
import type { Lead } from "@/lib/types/leads";
import type { Stage } from "@/lib/kanban/types";
import { resolveCardState, stageAgeLabel, type CardInput } from "@/lib/kanban/card-state";
import { textoDaIdentidade } from "@/lib/kanban/identidade-do-card";
import { CaixaDeEscolha } from "./CaixaDeEscolha";
import { KanbanCardActions } from "./KanbanCardActions";
import { NextActionSlot } from "./NextActionSlot";
import { ReactivationSlot } from "./ReactivationSlot";
import { ScoreSlot } from "./ScoreSlot";
import { LinhaDoCard, MetaDoCard } from "./CorpoDoCard";

/** Os dois gestos de seleção que o card sabe relatar. */
export type GestoDeSelecao = "alterna" | "intervalo";

interface KanbanCardProps {
  /** O que o card mostra — explicitamente NÃO é a linha do banco. */
  card: CardInput;
  /** A linha do lead, para a fita, a linha do que falta e o menu de ações. */
  lead: Lead;
  index: number;
  pipelineId: string;
  isSelected?: boolean;
  /** "Selecionar vários" ligado, ou já há negócio marcado: a caixa fica à vista e o clique marca. */
  isSelecting?: boolean;
  /**
   * Contador de pulsos deste card (evento REMOTO). Muda a cada evento novo — é
   * a MUDANÇA que remonta o overlay e reinicia a animação; um booleano deixaria
   * o segundo evento dentro da janela passar despercebido.
   */
  pulseCount?: number;
  /**
   * `alterna` = um card entra/sai da seleção. `intervalo` = daqui até a âncora
   * (shift). Quem resolve o intervalo é a COLUNA, que é a única que conhece a
   * ordem visível dos cards — o card só relata o gesto.
   */
  onSelect?: (leadId: string, gesto: GestoDeSelecao) => void;
  /** Abrir o negócio. Separado de `onSelect`: são gestos e intenções diferentes. */
  onOpen?: (leadId: string) => void;
  /** Repassados ao menu de ações ("Mover para…"). */
  etapas?: Stage[];
  onMoverPara?: (lead: Lead, stageId: string) => void;
  /**
   * "Mostrar detalhes no cartão": o título do negócio, a descrição, as contagens
   * e a chance de fechar entram embaixo. Desligado, o cartão é nome, valor, a
   * fita de quem cuidou e o que falta fazer.
   */
  detalhes?: boolean;
  /** Quadro de funil arquivado (#1298): sem arraste, sem menu, sem caixa e sem abrir. */
  somenteLeitura?: boolean;
  /** A coluna já diz o nome da etapa; fora dela, o cartão diz. */
  naColuna?: boolean;
  /** No celular não se arrasta: segurar o cartão liga a seleção. */
  celular?: boolean;
}

function formatValor(cents: number | null, currency: string | null): string | null {
  if (cents == null) return null;
  return formatValorDoNegocio(cents, currency ?? MOEDA_PADRAO, { semCentavos: true });
}

/** Tempo de segurar o cartão para ligar a seleção. */
const TOQUE_LONGO_MS = 500;

/** Quem cuidou, da conversa gravada. Sem conversa, quem é o responsável; sem ninguém, a fita fica vazia. */
function fitaDoNegocio(lead: Lead): PedacoDaFitaVisual[] {
  const pedacos: PedacoDaFitaVisual[] = [...(lead.conversa?.fita ?? [])];
  if (pedacos.length === 0) {
    pedacos.push({
      cor: lead.owner_kind === "ai" ? "ia" : lead.owner_kind === "user" ? "equipe" : "vazio",
      peso: lead.status === "won" ? 7 : 1,
    });
  }
  // Negócio encerrado não tem mais ninguém esperando nele.
  const vivos = lead.status === "open" ? pedacos : pedacos.filter((p) => p.cor !== "esperando" && p.cor !== "fechado");
  if (lead.status !== "won") return vivos.length > 0 ? vivos : [{ cor: "vazio", peso: 1 }];
  const total = vivos.reduce((soma, p) => soma + p.peso, 0);
  return [...vivos, { cor: "fechado", peso: Math.max(1, total * 0.34) }];
}

/**
 * O cartão do funil: o nome do cliente, o valor, a fita de quem cuidou da conversa
 * e o que falta fazer.
 *
 * `memo` (#4788): com props iguais o card não redesenha — marcar, pulsar ou
 * mover um card redesenha só ele, não a coluna inteira.
 */
export const KanbanCard = memo(function KanbanCard({
  card,
  lead,
  index,
  pipelineId,
  isSelected = false,
  isSelecting = false,
  pulseCount = 0,
  onSelect,
  onOpen,
  etapas,
  onMoverPara,
  detalhes = false,
  somenteLeitura = false,
  naColuna = true,
  celular = false,
}: KanbanCardProps) {
  const t = useT();
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const segurou = useRef(false);
  const soltar = () => {
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = null;
  };

  const value = formatValor(card.valueCents, card.currency);
  // A mensalidade ao lado do valor único (#3602): os dois números aparecem, nunca a soma.
  const recorrente = rotuloDaRecorrencia(
    card.recurringValueCents,
    card.recurringPeriod,
    card.currency ?? MOEDA_PADRAO,
    { semCentavos: true, sufixo: t("/mês") },
  );
  const state = resolveCardState(card, t);
  const age = stageAgeLabel(card.hoursInStage, t);

  // Clique ABRE; ctrl/cmd+clique marca; shift+clique marca até a âncora. Com a
  // seleção ligada, o clique marca. Uma função só para o cartão e para o nome:
  // o nome é um botão com `stopPropagation`, e duplicar a decisão já fez o
  // shift+clique no alvo mais natural abrir o negócio em vez de marcar.
  const decidirClique = (e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }): void => {
    if (segurou.current) {
      segurou.current = false;
      return;
    }
    if (e.shiftKey) onSelect?.(card.id, "intervalo");
    else if (e.metaKey || e.ctrlKey || (isSelecting && !somenteLeitura)) onSelect?.(card.id, "alterna");
    else onOpen?.(card.id);
  };

  const identidade = card.identidade ?? null;
  const textoId = textoDaIdentidade(identidade).replaceAll(" · ", ", ");
  // O nome em destaque é o do cliente; o título do negócio vai para os detalhes.
  const nome = identidade?.contato ?? card.title;
  const sub = [identidade?.contato && identidade.contato !== card.title ? card.title : null, identidade?.empresa ?? null]
    .filter((p): p is string => !!p)
    .join(", ");
  const escolhe = !somenteLeitura && Boolean(onSelect);
  const parado = state.slot.type === "cooling" ? state.slot.label : null;

  return (
    <Draggable draggableId={card.id} index={index} isDragDisabled={somenteLeitura || celular}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          // O dnd marca o handle como role="button"; com o menu de ações dentro,
          // isso vira nested-interactive no axe. "group" mantém o foco e o
          // teclado do dnd sem aninhar dois controles.
          role="group"
          aria-label={`${t("Negócio")}: ${card.title}${textoId ? `, ${textoId}` : ""}`}
          title={[sub, card.tags.length > 0 ? `${t("Etiquetas")}: ${card.tags.join(", ")}` : ""].filter(Boolean).join("\n") || undefined}
          onClick={decidirClique}
          onPointerDown={() => {
            if (!celular || !escolhe) return;
            segurou.current = false;
            relogio.current = setTimeout(() => {
              segurou.current = true;
              onSelect?.(card.id, "alterna");
            }, TOQUE_LONGO_MS);
          }}
          onPointerUp={soltar}
          onPointerLeave={soltar}
          onPointerCancel={soltar}
          onContextMenu={(e) => {
            if (celular && escolhe) e.preventDefault();
          }}
          data-cartao-do-funil=""
          data-detalhes={detalhes ? "" : undefined}
          className={cn(
            "group relative mb-2.5 rounded-[4px_16px_4px_16px] border px-4 py-[15px] shadow-sm transition-[translate,border-color] duration-150",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
            isSelected
              ? "border-cta bg-[#eaf0ff] dark:bg-[#1d2b5f]"
              : "border-border bg-surface",
            isSelecting && !somenteLeitura && "pr-[46px]",
            !somenteLeitura && "cursor-pointer hover:border-cta",
            !somenteLeitura && !snapshot.isDragging && "motion-safe:hover:-translate-y-0.5",
            snapshot.isDragging && "border-cta shadow-lg",
            celular && "select-none [-webkit-touch-callout:none]",
          )}
        >
          {/* key = contador: cada evento remoto monta um overlay NOVO, e é isso
              que reinicia a animação. Fica no elemento interno — pôr no wrapper
              remontaria o draggable e quebraria o arrasto. */}
          {pulseCount > 0 && (
            <span
              key={pulseCount}
              aria-hidden
              data-pulse={pulseCount}
              className="card-pulse pointer-events-none absolute inset-0 rounded-[inherit]"
            />
          )}

          {!somenteLeitura && (
            <div
              data-testid="lado-do-cartao"
              className={cn(
                "absolute top-2 right-2 z-[1] flex items-center gap-1 rounded-[3px_12px_3px_12px]",
                isSelecting
                  ? "top-3 right-3"
                  : celular
                    ? ""
                    : "bg-surface opacity-0 group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 pointer-coarse:opacity-100",
              )}
            >
              {escolhe && (!celular || isSelecting) && (
                <CaixaDeEscolha
                  marcada={isSelected}
                  rotulo={`${t("Selecionar")}: ${card.title}`}
                  aoClicar={(e) => {
                    // O cartão inteiro tem onClick: sem parar aqui, marcar a caixa contaria duas vezes.
                    e.stopPropagation();
                    onSelect?.(card.id, e.shiftKey ? "intervalo" : "alterna");
                  }}
                />
              )}
              {!isSelecting && (
                <KanbanCardActions
                  lead={lead}
                  pipelineId={pipelineId}
                  etapas={etapas}
                  onMoverPara={onMoverPara}
                  onAbrirDossie={onOpen ? () => onOpen(card.id) : undefined}
                  celular={celular}
                />
              )}
            </div>
          )}

          <h3
            className={cn(
              "font-sans text-base leading-snug font-[650] tracking-normal text-text",
              celular && !isSelecting && !somenteLeitura && "pr-9",
            )}
          >
            <button
              type="button"
              onClick={(e) => {
                // Sem isto o cartão rodaria a mesma decisão de novo.
                e.stopPropagation();
                decidirClique(e);
              }}
              className="line-clamp-2 max-w-full rounded-sm text-left wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              {nome}
            </button>
          </h3>
          {detalhes && sub && (
            <p data-testid="identidade-do-card" title={sub} className="truncate text-sm text-text-muted">
              {sub}
            </p>
          )}

          {/* O MESMO elemento carrega o valor único e a mensalidade. */}
          <p data-testid="card-valor" className="mt-px mb-[7px] font-display text-2xl leading-tight font-semibold tabular-nums">
            {value ?? (recorrente ? null : t("Sem valor"))}
            {recorrente && (
              <span className={value ? "text-[15px] text-text-muted" : undefined}>
                {value ? " + " : ""}
                {recorrente}
              </span>
            )}
          </p>

          <Fita pedacos={fitaDoNegocio(lead)} descricao={t("Quem cuidou deste negócio")} className="[--fita-h:8px]" />

          {!somenteLeitura && state.slot.type === "awaiting" ? (
            // A proposta do agente é a linha do card com ação: é onde a decisão da pessoa entra.
            <div className="mt-[7px] text-[13.5px]">
              <NextActionSlot
                label={state.slot.label}
                leadId={card.id}
                approvedSeq={lead.next_action?.seq ?? -1}
                pipelineId={pipelineId}
              />
            </div>
          ) : !somenteLeitura && state.slot.type === "reactivation" ? (
            <div className="mt-[7px] text-[13.5px]">
              <ReactivationSlot
                leadId={card.id}
                proposalId={state.slot.proposalId}
                expiresAt={state.slot.expiresAt}
                pipelineId={pipelineId}
              />
            </div>
          ) : (
            <LinhaDoCard lead={lead} parado={parado} agora={new Date()} />
          )}

          {detalhes && (
            <>
              {card.description && (
                <p
                  data-testid="card-descricao"
                  title={card.description}
                  className="mt-1.5 line-clamp-2 text-[13.5px] leading-snug wrap-anywhere whitespace-pre-line text-text-muted"
                >
                  {card.description}
                </p>
              )}
              {state.slot.type === "meter" && (
                <div className="mt-1.5 flex min-h-6 items-center gap-2 text-[13px]">
                  <ScoreSlot
                    probability={state.slot.probability}
                    band={state.slot.band}
                    reason={state.slot.reason}
                    factors={state.slot.factors}
                  />
                </div>
              )}
              <MetaDoCard lead={lead} />
            </>
          )}
          {!naColuna && (
            <p className="mt-1 truncate text-[13px] text-text-muted" data-testid="etapa-fora-da-coluna" title={card.stageName}>
              {state.showStageAge && age ? `${age} ${t("em")} ${card.stageName}` : `${t("em")} ${card.stageName}`}
            </p>
          )}
        </div>
      )}
    </Draggable>
  );
});

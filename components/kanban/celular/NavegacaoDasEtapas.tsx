"use client";

import { useState } from "react";

import { Folha } from "@/components/crm-celular/Folha";
import { CaixaDeEscolha } from "@/components/kanban/CaixaDeEscolha";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import type { Stage } from "@/lib/kanban/types";
import type { Lead } from "@/lib/types/leads";
import { formatSomaPorMoeda, formatValorDoNegocio, MOEDA_PADRAO, somaPorMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

const semCentavos = (centavos: number, moeda: string) =>
  formatValorDoNegocio(centavos, moeda, { semCentavos: true });

const trazerParaAVista = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: "nearest", inline: "center" });

/**
 * AS ETAPAS DO FUNIL NO CELULAR: no lugar das colunas lado a lado, uma etapa por
 * vez. Em cima, as etapas com a contagem, que rolam de lado; embaixo, o nome da
 * etapa à vista (que renomeia, para quem pode) e o total dela. Deslizar o dedo na
 * lista troca de etapa (quem escuta é o quadro).
 */
export function NavegacaoDasEtapas({
  etapas,
  leadsPorEtapa,
  indice,
  onIr,
  podeRenomear,
  onRenomear,
  emSelecao,
  todosSelecionados,
  onAlternarTodos,
}: {
  etapas: Stage[];
  leadsPorEtapa: Map<string, Lead[]>;
  indice: number;
  onIr: (indice: number) => void;
  podeRenomear: boolean;
  onRenomear: (stageId: string, nome: string) => void;
  emSelecao: boolean;
  todosSelecionados: boolean;
  onAlternarTodos: () => void;
}) {
  const t = useT();
  const [renomeando, setRenomeando] = useState(false);
  const etapa = etapas[indice];
  const [rascunho, setRascunho] = useState(etapa?.name ?? "");
  if (!etapa) return null;

  const leads = leadsPorEtapa.get(etapa.id) ?? [];
  const moeda = (l: Lead) => l.currency ?? MOEDA_PADRAO;
  const total = somaPorMoeda(leads, (l) => l.value_cents, moeda);
  const prob = etapa.is_won ? 100 : etapa.is_lost ? 0 : (etapa.win_probability ?? null);
  const ponderado =
    prob === null
      ? null
      : somaPorMoeda(
          leads,
          (l) => (l.value_cents == null ? null : Math.round((l.value_cents * prob) / 100)),
          moeda,
        );
  const temTotal = [...total.values()].some((c) => c > 0);
  const n = leads.length;

  return (
    <div data-testid="etapas-no-celular">
      <div className="-mx-4 bg-surface pt-0.5 pb-3">
        <div
          role="tablist"
          aria-label={t("Etapas")}
          className="flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {etapas.map((e, k) => {
            const qtd = (leadsPorEtapa.get(e.id) ?? []).length;
            return (
              <button
                key={e.id}
                type="button"
                role="tab"
                aria-selected={k === indice}
                aria-label={`${e.name}, ${qtd === 1 ? t("1 negócio") : t("{n} negócios").replace("{n}", String(qtd))}`}
                ref={k === indice ? trazerParaAVista : undefined}
                onClick={() => onIr(k)}
                className={cn(FILTRO, k === indice && FILTRO_LIGADO)}
              >
                {e.name} <span className="tabular-nums">{qtd}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex min-h-11 items-center justify-between gap-3 pt-4 pb-2">
        <h2 className="min-w-0 font-display text-xl leading-tight font-semibold">
          {podeRenomear ? (
            <button
              type="button"
              title={t("Renomear etapa")}
              data-testid="renomear-etapa-no-celular"
              onClick={() => {
                setRascunho(etapa.name);
                setRenomeando(true);
              }}
              className="max-w-full truncate rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              {etapa.name}
            </button>
          ) : (
            etapa.name
          )}
        </h2>
        <span className="flex flex-none items-center gap-3">
          {temTotal && (
            <span className="text-right font-display text-xl leading-tight font-semibold tabular-nums">
              {formatSomaPorMoeda(total, semCentavos)}
              {ponderado !== null && !etapa.is_won && !etapa.is_lost && (
                <small className="block text-sm font-normal text-text-muted">
                  {t("provável")} {formatSomaPorMoeda(ponderado, semCentavos)}
                </small>
              )}
            </span>
          )}
          {emSelecao && n > 0 && (
            <CaixaDeEscolha
              marcada={todosSelecionados}
              rotulo={`${todosSelecionados ? t("Desmarcar todos em") : t("Selecionar todos em")} ${etapa.name}`}
              aoClicar={onAlternarTodos}
            />
          )}
        </span>
      </div>

      {podeRenomear && (
        <Folha
          aberta={renomeando}
          aoMudar={setRenomeando}
          titulo={t("Renomear etapa")}
          rodape={
            <Button
              variant="primary"
              disabled={!rascunho.trim() || rascunho.trim() === etapa.name}
              onClick={() => {
                onRenomear(etapa.id, rascunho.trim());
                setRenomeando(false);
              }}
            >
              {t("Salvar")}
            </Button>
          }
        >
          <label className="grid gap-1.5 px-3 pt-1 text-sm font-medium">
            {t("Nome da etapa")}
            <Input
              value={rascunho}
              maxLength={80}
              onChange={(e) => setRascunho(e.target.value)}
              className="h-11 text-base"
            />
          </label>
        </Folha>
      )}
    </div>
  );
}

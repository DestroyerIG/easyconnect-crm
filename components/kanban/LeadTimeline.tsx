"use client";

import { useState } from "react";

import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { LinhaDaLista } from "@/components/tela/QuadroDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { activityLabel, actorName } from "@/lib/leads/activity-vocabulary";
import { agrupaTimeline, ehBlocoColapsavel, ehBlocoDeDia } from "@/lib/leads/timeline-grouping";
import type { TimelineItemView } from "@/lib/types/contacts";

const TOM_DE_QUEM_FEZ: Record<string, TomDoSelo> = { ai: "ia", user: "equipe" };

function useQuemFez() {
  const t = useT();
  return (item: TimelineItemView) => ({
    tom: TOM_DE_QUEM_FEZ[item.actor_kind ?? ""] ?? ("neutro" as const),
    nome: actorName(
      item.actor_kind ?? null,
      { agente: item.actor_agent_name ?? null, usuario: item.actor_user_name ?? null },
      t,
    ),
  });
}

function QuemFez({ item }: { item: TimelineItemView }) {
  const { tom, nome } = useQuemFez()(item);
  return (
    <Selo tom={tom} className="max-w-[45%] overflow-hidden">
      <span className="truncate">{nome}</span>
    </Selo>
  );
}

function Linha({ item, aoVivo }: { item: TimelineItemView; aoVivo?: boolean }) {
  const t = useT();
  const escrever = useDataEscrita();
  const motivo = item.reason?.trim();
  return (
    <LinhaDaLista
      titulo={
        <>
          {t(activityLabel(item.type))}
          {/* O que chegou agora fica marcado, senão se confunde com o que já estava. */}
          {aoVivo && <span className="ml-2 text-sm text-cta-forte">{t("agora")}</span>}
        </>
      }
      detalhe={
        <>
          {motivo ? <span className="block whitespace-pre-line text-text">{t(motivo)}</span> : null}
          <time dateTime={item.performed_at}>{escrever(item.performed_at, { hora: true, perto: true })}</time>
        </>
      }
    >
      <QuemFez item={item} />
    </LinhaDaLista>
  );
}

/**
 * "O que aconteceu". Quem junta as linhas repetidas é `agrupaTimeline`: decisão de gente
 * nunca é escondida, e o que chegou com a tela aberta fica fora do grupo.
 */
export function LeadTimeline({
  itens,
  chegouAoVivo,
  isLoading,
  isError,
  aoTentarDeNovo,
}: {
  itens: TimelineItemView[];
  /** Os que chegaram com a tela aberta. */
  chegouAoVivo: Set<string>;
  isLoading: boolean;
  isError: boolean;
  aoTentarDeNovo?: () => void;
}) {
  const t = useT();
  const escrever = useDataEscrita();
  const quemFez = useQuemFez();
  const [abertos, setAbertos] = useState<Set<string>>(new Set());

  if (isLoading) {
    return (
      <div className="grid gap-3 py-2" aria-busy>
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }
  // "Não consegui ler" não é "não há nada": lista vazia diria que o negócio não tem história.
  if (isError) {
    return (
      <div className="grid justify-items-start gap-2.5 py-2">
        <p className="text-error-fg">{t("Não consegui ler o histórico.")}</p>
        {aoTentarDeNovo ? (
          <Button size="sm" variant="outline" onClick={aoTentarDeNovo}>
            {t("Tentar de novo")}
          </Button>
        ) : null}
      </div>
    );
  }
  if (itens.length === 0) {
    return <p className="py-2 text-text-muted">{t("Nada aconteceu com este negócio ainda.")}</p>;
  }

  function alternar(chave: string) {
    setAbertos((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(chave)) novo.add(chave);
      return novo;
    });
  }

  return (
    <ul className="m-0 list-none p-0" data-testid="historico-do-negocio">
      {agrupaTimeline(itens, chegouAoVivo).map((b) => {
        if (b.tipo === "item") return <Linha key={b.item.id} item={b.item} aoVivo={b.aoVivo} />;
        const primeiro = b.itens[0]!;
        const junta = b.tipo === "dia" ? ehBlocoDeDia(b) : ehBlocoColapsavel(b);
        if (!junta) return <Linha key={primeiro.id} item={primeiro} />;
        const aberto = abertos.has(primeiro.id);
        const quantas = t("{n} ações").replace("{n}", String(b.itens.length));
        return (
          <li key={primeiro.id} className="border-b border-border last:border-b-0">
            <button
              type="button"
              aria-expanded={aberto}
              onClick={() => alternar(primeiro.id)}
              className="flex min-h-[60px] w-full items-center gap-3 rounded-sm py-2.5 text-left hover:bg-accent-soft/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold first-letter:uppercase">
                  {b.tipo === "dia" ? b.rotulo : quantas}
                </span>
                <span className="block text-sm text-text-muted">
                  {b.tipo === "dia" ? quantas : escrever(primeiro.performed_at, { hora: true, perto: true })}
                </span>
              </span>
              {b.tipo !== "dia" && <Selo tom={quemFez(primeiro).tom}>{quemFez(primeiro).nome}</Selo>}
              <span aria-hidden className="font-display text-[22px] leading-none text-cta-forte">
                {aberto ? "–" : "+"}
              </span>
            </button>
            {aberto && (
              <ul className="m-0 list-none border-t border-border p-0 pl-4">
                {b.itens.map((it) => (
                  <Linha key={it.id} item={it} />
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

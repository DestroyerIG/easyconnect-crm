"use client";

import { Fragment, type ReactNode } from "react";

import { Fita, type CorDaFita } from "@/components/marca/Fita";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

import type { ContaDaCampanha } from "./regras";

/** Uma faixa de aviso em cima da tela: o que aconteceu, por quê e o que fazer. */
export function Faixa({
  tom = "neutro",
  titulo,
  children,
  acoes,
  papel,
  testId,
}: {
  tom?: "neutro" | "ok" | "espera";
  titulo?: ReactNode;
  children?: ReactNode;
  acoes?: ReactNode;
  papel?: "alert" | "status" | "note";
  testId?: string;
}) {
  return (
    <div
      role={papel}
      data-testid={testId}
      className={cn(
        "flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-[3px_18px_3px_3px] border-l-[6px] px-5 py-3.5 shadow-sm",
        tom === "espera"
          ? "border-espera bg-[color-mix(in_srgb,var(--color-espera)_9%,var(--color-surface))]"
          : tom === "ok"
            ? "border-success bg-surface"
            : "border-border-control bg-surface",
      )}
    >
      {titulo ? <b className="font-display text-[19px] leading-tight font-semibold">{titulo}</b> : null}
      {children ? <div className="min-w-0 text-text-muted">{children}</div> : null}
      {acoes ? <div className="flex flex-wrap gap-2.5 max-md:mt-2 max-md:w-full">{acoes}</div> : null}
    </div>
  );
}

const PONTO: Record<CorDaFita, string> = {
  ia: "bg-[linear-gradient(100deg,#7be7ff,#38bdfb)]",
  equipe: "bg-cta",
  esperando: "bg-espera",
  fechado: "bg-accent-900 dark:bg-accent-300",
  vazio: "bg-accent-200 dark:bg-accent-soft",
};

export interface PedacoDaConta {
  cor: CorDaFita;
  quantos: number;
  /** "na fila", já no número certo. */
  nome: string;
}

/** A fita com quantas empresas há em cada ponto e, embaixo, a legenda. */
export function Conta({ pedacos, className }: { pedacos: readonly PedacoDaConta[]; className?: string }) {
  const visiveis = pedacos.filter((p) => p.quantos > 0);
  if (visiveis.length === 0) return null;
  const frases = visiveis.map((p) => `${p.quantos} ${p.nome}`);
  return (
    <div className={className} data-testid="conta-da-campanha">
      <Fita
        className="[--fita-h:52px]"
        descricao={frases.join(", ")}
        pedacos={visiveis.map((p) => ({ cor: p.cor, peso: p.quantos, texto: String(p.quantos) }))}
      />
      <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px] text-text-muted">
        {visiveis.map((p, i) => (
          <li key={p.nome} className="flex items-center gap-2">
            <i aria-hidden className={cn("h-2.5 w-4 -skew-x-24", PONTO[p.cor])} />
            {frases[i]}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Os pedaços da campanha em andamento: fila, abordadas, responderam e querem conversar. */
export function usePedacosDaConta() {
  const t = useT();
  return (c: ContaDaCampanha, encerrada = false): PedacoDaConta[] => {
    const pedacos: PedacoDaConta[] = [
      { cor: "vazio", quantos: c.fila, nome: t("na fila") },
      {
        cor: "ia",
        quantos: c.abordadas,
        nome: encerrada ? t("sem resposta") : c.abordadas === 1 ? t("abordada") : t("abordadas"),
      },
      { cor: "esperando", quantos: c.responderam, nome: c.responderam === 1 ? t("respondeu") : t("responderam") },
      { cor: "fechado", quantos: c.querem, nome: c.querem === 1 ? t("quer conversar") : t("querem conversar") },
    ];
    if (encerrada)
      pedacos.push({ cor: "vazio", quantos: c.pararam, nome: c.pararam === 1 ? t("pediu para parar") : t("pediram para parar") });
    return pedacos;
  };
}

/** A primeira mensagem, como chega no WhatsApp da empresa. */
export function Mensagem({ children }: { children: ReactNode }) {
  return (
    <div className="quina bg-[color-mix(in_srgb,var(--color-accent-100)_62%,var(--color-accent-50))] px-4 py-5 md:px-6 dark:bg-accent-soft">
      <p className="rounded-[4px_18px_18px_18px] bg-surface px-[15px] py-2.5 leading-[1.45] wrap-anywhere whitespace-pre-wrap">
        {children}
      </p>
    </div>
  );
}

/** Um link em negrito, sem caixa. */
export const LIGACAO =
  "inline-flex min-h-8 items-center rounded-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-not-allowed disabled:text-text-subtle disabled:no-underline max-md:min-h-11";

/** Frases soltas, uma embaixo da outra. */
export function Frases({ frases }: { frases: readonly (string | false | null | undefined)[] }) {
  const cheias = frases.filter(Boolean);
  if (cheias.length === 0) return null;
  return (
    <p className="text-[15px] text-text-muted">
      {cheias.map((f, i) => (
        <Fragment key={i}>
          {i > 0 ? " " : null}
          {f}
        </Fragment>
      ))}
    </p>
  );
}

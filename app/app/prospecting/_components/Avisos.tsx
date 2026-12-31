"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";

import { Faixa } from "./Partes";
import type { Prospeccao } from "./useProspeccao";

/** O que deu errado ou acabou de ser feito, com o caminho para resolver. */
export function Avisos({ p }: { p: Prospeccao }) {
  const t = useT();
  const erro =
    p.error ??
    (p.query.error
      ? p.query.error instanceof Error
        ? p.query.error.message
        : t("Falha ao carregar a prospecção.")
      : null);
  const agente = p.agenteDoAviso;
  return (
    <>
      {erro ? (
        <Faixa
          tom="espera"
          papel="alert"
          acoes={
            p.query.error && !p.error ? (
              <Button variant="outline" size="sm" onClick={() => void p.refetch()}>
                {t("Tentar de novo")}
              </Button>
            ) : agente && agente.aviso === p.error ? (
              /* O CAMINHO, não só a frase: a correção fica na tela do agente (#4118). */
              <Button variant="outline" size="sm" asChild>
                <Link href={`/app/ai/agents/${agente.id}`} data-testid="abrir-o-agente">
                  {t("Abrir o agente")}
                </Link>
              </Button>
            ) : null
          }
        >
          <span className="text-text">{erro}</span>
        </Faixa>
      ) : null}
      {p.notice ? (
        <Faixa tom="ok" papel="status">
          <span className="text-text">{p.notice}</span>
        </Faixa>
      ) : null}
    </>
  );
}

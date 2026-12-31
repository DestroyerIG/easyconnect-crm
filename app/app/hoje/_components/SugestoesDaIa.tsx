"use client";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { useDecidirProposta, useProposals } from "@/hooks/leads/useProposals";

/** As sugestões da IA esperando decisão: as mesmas da tela "Propostas da IA", pela mesma rota. */
export function SugestoesDaIa({
  podeDecidir,
  cartao,
  titulo,
  link,
}: {
  podeDecidir: boolean;
  cartao: string;
  titulo: string;
  link: string;
}) {
  const t = useT();
  const { data, isLoading, isError } = useProposals();
  const decidir = useDecidirProposta();
  const itens = data?.pending ?? [];
  return (
    <section aria-labelledby="hoje-ia" className={cartao} data-testid="hoje-ia">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="hoje-ia" className={titulo}>
          {t("A IA pede sua decisão")}
        </h2>
        {itens.length > 3 ? (
          <Link href="/app/ai/proposals" prefetch={false} className={link}>
            {t("Ver as {n} sugestões").replace("{n}", String(itens.length))}
          </Link>
        ) : null}
      </div>
      {isLoading ? (
        <Skeleton className="mt-4 h-16 w-full" />
      ) : isError ? (
        <p className="mt-3 text-text-muted">{t("Não deu para ler as sugestões da IA. Atualize a página.")}</p>
      ) : itens.length === 0 ? (
        <p className="mt-3 text-text-muted">{t("Nenhuma sugestão esperando você")}.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {itens.slice(0, 3).map((p) => (
            <li key={`${p.lead_id}-${p.seq}`} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
              <div className="min-w-0 flex-[1_1_18rem]">
                <p className="font-semibold">{p.contact_name ?? p.lead_title}</p>
                <p className="text-[15px] text-text-muted">{p.next_action}</p>
              </div>
              <div className="flex gap-2">
                <Button
                  disabled={!podeDecidir || decidir.isPending}
                  onClick={() => decidir.mutate({ leadId: p.lead_id, decision: "approve", seq: p.seq })}
                  aria-label={`${t("Aprovar")}: ${p.next_action}`}
                >
                  {t("Aprovar")}
                </Button>
                <Button
                  variant="outline"
                  disabled={!podeDecidir || decidir.isPending}
                  onClick={() => decidir.mutate({ leadId: p.lead_id, decision: "dismiss", seq: p.seq })}
                  aria-label={`${t("Ignorar")}: ${p.next_action}`}
                >
                  {t("Ignorar")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

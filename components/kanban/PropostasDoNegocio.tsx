"use client";

import { useRouter } from "next/navigation";

import { LinhaDaLista, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { usePropostasDoLead } from "@/hooks/kanban/usePropostasDoLead";
import { formatValorDoNegocio } from "@/lib/money";

const SITUACAO: Record<string, { nome: string; tom: TomDoSelo }> = {
  rascunho: { nome: "Rascunho", tom: "neutro" },
  enviando: { nome: "Enviando", tom: "neutro" },
  enviada: { nome: "Enviada", tom: "equipe" },
  aceita: { nome: "Aceita", tom: "ok" },
  recusada: { nome: "Recusada", tom: "neutro" },
  vencida: { nome: "Vencida", tom: "espera" },
  cancelada: { nome: "Cancelada", tom: "neutro" },
  substituida: { nome: "Substituída", tom: "neutro" },
};

/** As propostas do negócio. Com o recurso desligado a leitura falha, e o quadro não aparece. */
export function PropostasDoNegocio({ leadId, podeCriar = false }: { leadId: string; podeCriar?: boolean }) {
  const t = useT();
  const router = useRouter();
  const { data: propostas, isLoading, isError } = usePropostasDoLead(leadId);
  if (isError) return null;

  return (
    <QuadroDaTela titulo={t("Propostas")} data-testid="propostas-do-negocio">
      {isLoading ? (
        <p className="text-text-muted">{t("Carregando…")}</p>
      ) : (propostas?.length ?? 0) === 0 ? (
        <p className="text-text-muted">{t("Nenhuma proposta ainda.")}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {propostas!.map((p) => {
            const numero = p.numero ? t("Nº {n}").replace("{n}", () => `${p.numero}/${p.ano}`) : t("Rascunho");
            // Sem itens ou com preço a definir, o total não é preço: R$ 0 se leria como grátis.
            const valor = p.pricing_status !== "missing" ? formatValorDoNegocio(p.total_cents, p.moeda) : null;
            const s = SITUACAO[p.status] ?? { nome: p.status, tom: "neutro" as const };
            return (
              <LinhaDaLista
                key={p.id}
                titulo={[numero, valor].filter(Boolean).join(", ")}
                detalhe={p.versao > 1 ? t("Versão {n}").replace("{n}", String(p.versao)) : undefined}
                aoAbrir={() => router.push(`/app/proposals/${p.id}`)}
              >
                <Selo tom={s.tom}>{t(s.nome)}</Selo>
              </LinhaDaLista>
            );
          })}
        </ul>
      )}
      {podeCriar && (
        <Button className="mt-3.5" onClick={() => router.push(`/app/proposals/novo?lead_id=${leadId}`)}>
          {t("Nova proposta")}
        </Button>
      )}
    </QuadroDaTela>
  );
}

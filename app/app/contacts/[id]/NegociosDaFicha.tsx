"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { NewLeadDialog } from "@/components/kanban/NewLeadDialog";
import { NumerosDaTela, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRelacaoDoContato } from "@/hooks/contacts/useRelacaoDoContato";
import { useUltimasCompras } from "@/hooks/contacts/useUltimasCompras";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import type { NegocioDoContato } from "@/lib/contacts/relacao-do-contato";
import type { DefaultPipelineData } from "@/hooks/pipelines/useDefaultPipeline";
import { rotuloDaRecorrencia } from "@/lib/leads/valor-recorrente";
import { formatSomaDeNegocios, MOEDA_PADRAO } from "@/lib/money";

/** O que está aberto, o que já foi pago e de quanto em quanto tempo a pessoa volta. */
export function NegociosDaFicha({
  contactId,
  funil,
  podeCriar,
  children,
}: {
  contactId: string;
  funil?: DefaultPipelineData | null;
  podeCriar: boolean;
  children?: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const escrever = useDataEscrita();
  const q = useRelacaoDoContato(contactId);
  // Os campos do negócio que a empresa escolheu mostrar em cada compra.
  const detalhes = new Map(
    (useUltimasCompras(contactId).data ?? []).map((c) => [
      c.id,
      c.campos.map((campo) => `${campo.rotulo}: ${campo.valor}`).join(", "),
    ]),
  );
  const [criando, setCriando] = useState(false);

  if (q.isLoading) return <Skeleton className="h-48 w-full" />;
  if (q.isError || !q.data) {
    return (
      <QuadroDaTela>
        <p className="mb-3 text-error-fg">{t("Não consegui ler os negócios.")}</p>
        <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
          {t("Tentar de novo")}
        </Button>
      </QuadroDaTela>
    );
  }

  const { negocios, compras } = q.data;
  const valor = (n: NegocioDoContato) => {
    const moeda = n.currency ?? MOEDA_PADRAO;
    const recorrente = rotuloDaRecorrencia(n.recurring_value_cents, n.recurring_period, moeda, { sufixo: t("/mês") });
    return [n.value_cents ? formatSomaDeNegocios([{ cents: n.value_cents, currency: moeda }]) : null, recorrente].filter(Boolean).join(" + ");
  };

  return (
    <div className="grid gap-4 md:gap-5" data-testid="negocios-da-ficha">
      {compras.quantidade > 0 && (
        <NumerosDaTela
          numeros={[
            {
              nome: t("Já comprou"),
              valor: formatSomaDeNegocios(compras.totais),
              detalhe:
                compras.quantidade === 1 ? t("1 compra") : t("{n} compras").replace("{n}", String(compras.quantidade)),
            },
            ...(compras.ultima
              ? [
                  {
                    nome: t("Última compra"),
                    valor: escrever(compras.ultima.quando),
                    detalhe: compras.ultima.cents
                      ? formatSomaDeNegocios([{ cents: compras.ultima.cents, currency: compras.ultima.currency }])
                      : null,
                  },
                ]
              : []),
            ...(compras.intervalo_dias
              ? [
                  {
                    nome: t("Costuma voltar a cada"),
                    valor: t("{n} dias").replace("{n}", String(compras.intervalo_dias)),
                  },
                ]
              : []),
          ]}
        />
      )}
      {negocios.length > 0 ? (
        <TabelaDaTela
          rotulo={t("Negócios")}
          linhas={negocios}
          chave={(n) => n.id}
          testIdDaLinha={(n) => `negocio-${n.id}`}
          aoAbrir={(n) => router.push(`/app/leads/${n.id}`)}
          colunas={[
            {
              nome: t("Negócio"),
              celula: (n) => (
                <span className="block min-w-0">
                  <Link
                    href={`/app/leads/${n.id}`}
                    className="rounded-sm wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:font-semibold"
                  >
                    {n.title}
                  </Link>
                  {detalhes.get(n.id) ? (
                    <span className="block text-sm text-text-muted">{detalhes.get(n.id)}</span>
                  ) : null}
                </span>
              ),
            },
            {
              nome: t("Situação"),
              celula: (n) =>
                n.status === "won" ? (
                  <Selo tom="ok">{t("Ganho")}</Selo>
                ) : n.status === "lost" ? (
                  <Selo>{t("Perdido")}</Selo>
                ) : (
                  <Selo tom="equipe">{n.etapa ?? t("Aberto")}</Selo>
                ),
            },
            { nome: t("Quando"), celula: (n) => escrever(n.quando) },
            { nome: t("Valor"), numero: true, celula: valor },
          ]}
        />
      ) : (
        <QuadroDaTela titulo={t("Nenhum negócio ainda")} frase={t("O que esta pessoa comprar ou pedir aparece aqui.")} />
      )}
      {podeCriar && funil && (
        <div>
          <Button onClick={() => setCriando(true)} data-testid="ficha-novo-negocio" className="max-md:w-full">
            {t("Novo negócio")}
          </Button>
          <NewLeadDialog
            open={criando}
            onOpenChange={setCriando}
            pipelineId={funil.pipeline.id}
            stages={funil.stages}
            settings={funil.pipeline.settings}
            contactId={contactId}
            onCreated={() => void qc.invalidateQueries({ queryKey: ["contact", contactId] })}
          />
        </div>
      )}
      {children}
    </div>
  );
}

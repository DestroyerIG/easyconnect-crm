"use client";
import Link from "next/link";
import { useMemo } from "react";

import { Fita } from "@/components/marca/Fita";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { useMetasDoMes, type MetaDoMes } from "@/hooks/metrics/useMetasDoMes";
import { useDepoisDeMontar } from "@/hooks/ui/useDepoisDeMontar";
import { janelaDoMes, mesLocal } from "@/lib/metas/periodo";
import { MOEDA_PADRAO, formatValorDoNegocio } from "@/lib/money";

const LARGURA: Record<MetaDoMes["escopo"], number> = { empresa: 0, funil: 1, vendedor: 2 };

/** A meta do mês mais larga (empresa, senão funil, senão vendedor), como no Desempenho. */
function MetaCarregada({ podeDefinir, titulo, link }: { podeDefinir: boolean; titulo: string; link: string }) {
  const t = useT();
  const janela = useMemo(() => janelaDoMes(mesLocal()), []);
  const { data, isLoading, isError } = useMetasDoMes(janela);
  const meta = [...(data?.data.metas ?? [])].sort((a, b) => LARGURA[a.escopo] - LARGURA[b.escopo])[0];
  // Sem meta e sem poder criar uma, o quadro não teria o que oferecer.
  if (!isLoading && !isError && !meta && !podeDefinir) return null;
  const valor = (v: number) =>
    meta?.indicador === "valor_vendido"
      ? formatValorDoNegocio(v, meta.moeda ?? MOEDA_PADRAO)
      : `${v} ${t(v === 1 ? "venda" : "vendas")}`;
  return (
    <section aria-labelledby="hoje-meta" className="quina bg-cta-leve p-5 lg:p-6" data-testid="hoje-meta">
      <h2 id="hoje-meta" className={titulo}>
        {t("Meta do mês")}
        {meta?.pipeline_nome ? `: ${meta.pipeline_nome}` : ""}
      </h2>
      {isLoading ? (
        <Skeleton className="mt-4 h-20 w-full" />
      ) : isError ? (
        <p className="mt-3 text-text-muted">{t("Não deu para ler a meta do mês. Atualize a página.")}</p>
      ) : !meta ? (
        <p className="mt-3 text-text-muted">
          {t("Este mês ainda não tem meta de vendas.")}{" "}
          <Link href="/app/settings/metas" prefetch={false} className={link}>
            {t("Definir a meta")}
          </Link>
        </p>
      ) : (
        <>
          <p className="mt-3 font-display text-[38px] leading-none font-bold tabular-nums">
            {valor(meta.realizado)}
            {meta.realizado_truncado ? "+" : ""}
          </p>
          <p className="mt-1 text-text-muted">
            {t("de")} {valor(meta.alvo)}
          </p>
          <Fita
            className="mt-4 [--fita-h:26px]"
            descricao={`${Math.round(meta.percentual)}% ${t("da meta")}`}
            pedacos={[
              { cor: "equipe", peso: Math.min(100, meta.percentual) },
              { cor: "vazio", peso: Math.max(0, 100 - meta.percentual) },
            ]}
          />
          <p className="mt-3 font-semibold">
            {meta.atingida ? t("Meta batida.") : `${t(meta.falta === 1 ? "Falta" : "Faltam")} ${valor(meta.falta)}`}
          </p>
        </>
      )}
    </section>
  );
}

/** O mês é o do relógio de quem lê: só depois de montar, para o servidor não escolher outro. */
export function MetaDeHoje(props: { podeDefinir: boolean; titulo: string; link: string }) {
  return useDepoisDeMontar() ? <MetaCarregada {...props} /> : null;
}

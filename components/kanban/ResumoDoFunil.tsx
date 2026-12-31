"use client";

import { useMemo } from "react";

import { NumerosDaTela, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { useT } from "@/hooks/i18n/useT";
import type { Stage } from "@/lib/kanban/types";
import { MOEDA_PADRAO, formatSomaDeNegocios, somaPorMoeda } from "@/lib/money";
import { rotuloDoMotivoDePerda } from "@/lib/schemas/leads";
import type { Lead } from "@/lib/types/leads";

const DIA = 86_400_000;

/** Barras deitadas: o nome, a barra na proporção do maior e o número. */
function Barras({ itens }: { itens: { nome: string; valor: number; texto: string }[] }) {
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <ul className="grid gap-[9px]">
      {itens.map((i) => (
        <li key={i.nome} className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,2.4fr)_auto] items-center gap-3.5 max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-y-1">
          <span className="min-w-0 text-[15px] wrap-anywhere">{i.nome}</span>
          <span aria-hidden className="h-[22px] max-md:order-last max-md:col-span-full max-md:h-3.5">
            <span
              className="block h-full rounded-[2px_2px_8px_2px] bg-cta"
              style={{ width: i.valor > 0 ? `max(3px, ${(i.valor / maior) * 100}%)` : 0 }}
            />
          </span>
          <b className="font-display text-base font-semibold whitespace-nowrap tabular-nums">{i.texto}</b>
        </li>
      ))}
    </ul>
  );
}

/** O resumo do funil, calculado dos negócios que o quadro já leu. */
export function ResumoDoFunil({ leads, etapas }: { leads: readonly Lead[]; etapas: readonly Stage[] }) {
  const t = useT();
  const agora = new Date();
  const r = useMemo(() => {
    const hoje = new Date();
    const noMes = (iso: string | null) => {
      if (!iso) return false;
      const d = new Date(iso);
      return d.getFullYear() === hoje.getFullYear() && d.getMonth() === hoje.getMonth();
    };
    const somar = (ls: Lead[]) => {
      const soma = [...somaPorMoeda(ls, (l) => l.value_cents, (l) => l.currency ?? MOEDA_PADRAO)];
      return soma.length > 0
        ? soma.map(([currency, cents]) => ({ currency, cents }))
        : [{ currency: MOEDA_PADRAO, cents: 0 }];
    };
    const abertos = leads.filter((l) => l.status === "open");
    const ganhos = leads.filter((l) => l.status === "won" && noMes(l.closed_at));
    const tempos = ganhos.map((l) => (Date.parse(l.closed_at!) - Date.parse(l.created_at)) / DIA);
    const motivos = new Map<string, number>();
    for (const l of leads)
      if (l.status === "lost") motivos.set(l.lost_reason ?? "", (motivos.get(l.lost_reason ?? "") ?? 0) + 1);
    return {
      abertos: somar(abertos),
      ganhos: somar(ganhos),
      quantosGanhos: ganhos.length,
      tempo: tempos.length > 0 ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null,
      motivos: [...motivos].sort(([, a], [, b]) => b - a),
      porEtapa: abertos,
    };
  }, [leads]);

  const negocios = (n: number) => (n === 1 ? t("1 negócio") : t("{n} negócios").replace("{n}", String(n)));
  const dias = (n: number) => {
    const d = Math.round(n);
    return d === 1 ? t("1 dia") : t("{n} dias").replace("{n}", String(d));
  };
  const motivo = (m: string) => {
    if (!m) return t("Sem motivo");
    const rotulo = rotuloDoMotivoDePerda(m);
    return rotulo === m ? m : t(rotulo);
  };

  const parados = etapas
    .filter((e) => !e.is_won && !e.is_lost)
    .map((e) => {
      const daqui = r.porEtapa.filter((l) => l.stage_id === e.id);
      const soma = daqui.reduce(
        (s, l) => s + Math.max(0, agora.getTime() - Date.parse(l.stage_changed_at ?? l.created_at)) / DIA,
        0,
      );
      const media = daqui.length > 0 ? soma / daqui.length : 0;
      return { nome: e.name, valor: media, texto: daqui.length > 0 ? dias(media) : t("Vazia") };
    });

  return (
    <div className="grid gap-[26px]" data-testid="resumo-do-funil">
      <NumerosDaTela
        numeros={[
          { nome: t("Em aberto"), valor: formatSomaDeNegocios(r.abertos), detalhe: negocios(r.porEtapa.length) },
          { nome: t("Ganhos no mês"), valor: formatSomaDeNegocios(r.ganhos), detalhe: negocios(r.quantosGanhos) },
          {
            nome: t("Tempo até ganhar"),
            valor: r.tempo === null ? t("Sem dados") : dias(r.tempo),
            detalhe: r.tempo === null ? t("Nenhum negócio ganho neste mês") : t("média do mês"),
          },
        ]}
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <QuadroDaTela titulo={t("Dias parado em cada etapa")}>
          <Barras itens={parados} />
        </QuadroDaTela>
        <QuadroDaTela titulo={t("Por que perdemos")}>
          {r.motivos.length > 0 ? (
            <Barras itens={r.motivos.map(([m, n]) => ({ nome: motivo(m), valor: n, texto: String(n) }))} />
          ) : (
            <p className="text-text-muted">{t("Nenhum negócio perdido neste funil.")}</p>
          )}
        </QuadroDaTela>
      </div>
    </div>
  );
}

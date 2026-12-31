import type { createClient } from "@/lib/supabase/server";
import { lerPaginado } from "@/lib/supabase/pagina";
import { MOEDA_PADRAO, somaPorMoeda } from "@/lib/money";

export interface ResumoDoFunilNaLista {
  abertos: number;
  /** O que está em aberto, uma soma por moeda. */
  somas: { currency: string; cents: number }[];
  /** As etapas abertas, na ordem do quadro, com quantos negócios há em cada uma. */
  etapas: { nome: string; quantos: number }[];
}

/**
 * Quantos negócios abertos, quanto valem e onde estão, por funil.
 *
 * A soma só vale inteira: se a leitura falhar ou não chegar ao fim, volta `null` e a
 * tela mostra os funis sem número, em vez de um total menor do que o de verdade.
 */
export async function resumoDosFunis(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  funis: readonly string[],
): Promise<Record<string, ResumoDoFunilNaLista> | null> {
  if (funis.length === 0) return {};
  try {
    const [etapas, negocios] = await Promise.all([
      supabase
        .from("crm_stages")
        .select("id, name, pipeline_id, is_won, is_lost")
        .eq("organization_id", orgId)
        .eq("is_archived", false)
        .in("pipeline_id", [...funis])
        .order("position"),
      lerPaginado<{ pipeline_id: string; stage_id: string; value_cents: number | null; currency: string | null }>(
        (inicio, fim, contar) =>
          supabase
            .from("crm_leads")
            .select("pipeline_id, stage_id, value_cents, currency", contar ? { count: "exact" } : undefined)
            .eq("organization_id", orgId)
            .eq("status", "open")
            .in("pipeline_id", [...funis])
            .order("id")
            .range(inicio, fim),
      ),
    ]);
    if (etapas.error || negocios.erro || negocios.truncado) return null;

    const resumos: Record<string, ResumoDoFunilNaLista> = {};
    for (const id of funis) {
      const daqui = negocios.linhas.filter((l) => l.pipeline_id === id);
      const soma = somaPorMoeda(daqui, (l) => l.value_cents, (l) => l.currency ?? MOEDA_PADRAO);
      resumos[id] = {
        abertos: daqui.length,
        somas: soma.size > 0 ? [...soma].map(([currency, cents]) => ({ currency, cents })) : [{ currency: MOEDA_PADRAO, cents: 0 }],
        etapas: (etapas.data ?? [])
          .filter((e) => e.pipeline_id === id && !e.is_won && !e.is_lost)
          .map((e) => ({ nome: e.name, quantos: daqui.filter((l) => l.stage_id === e.id).length })),
      };
    }
    return resumos;
  } catch {
    return null;
  }
}

/**
 * A FITA DO DIA: em cada hora, quem mais respondeu (a IA ou a equipe), onde ficou
 * cliente esperando, e o que ainda falta do dia.
 *
 * A montagem (`montarFita`) é pura; a leitura (`lerRespostasDoDia`) usa o client
 * da SESSÃO: a RLS recorta o que cada pessoa enxerga.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type QuemNaFita = "ia" | "equipe" | "esperando" | "parado" | "a_seguir";

export interface RespostaLida {
  sent_at: string;
  sent_via: string;
}

export interface PedacoDaFita {
  quem: QuemNaFita;
  /** Quantas horas o pedaço ocupa. */
  horas: number;
  /** Respostas enviadas no pedaço (ou clientes esperando, no pedaço de espera). */
  quantidade: number;
}

export interface FitaDoDia {
  pedacos: PedacoDaFita[];
  /** Horas do dia (23 ou 25 na virada do horário de verão). */
  horas: number;
  /** Quanto do dia já passou, de 0 a 1. */
  agora: number;
  respostasDaIa: number;
  respostasDaEquipe: number;
  /** A leitura bateu no teto: as contagens são um piso. */
  parcial: boolean;
}

const HORA = 3_600_000;
const DA_IA = new Set(["ai", "automation"]);

export function montarFita(p: {
  inicio: string;
  fim: string;
  agora: Date;
  respostas: readonly RespostaLida[];
  /** `esperando_desde` de quem espera uma pessoa agora. */
  esperas: readonly string[];
  parcial?: boolean;
}): FitaDoDia {
  const ini = Date.parse(p.inicio);
  const fim = Date.parse(p.fim);
  const horas = Math.max(1, Math.round((fim - ini) / HORA));
  const conta = Array.from({ length: horas }, () => ({ ia: 0, equipe: 0, esperando: 0 }));
  const naHora = (iso: string) => conta[Math.floor((Date.parse(iso) - ini) / HORA)];
  let respostasDaIa = 0;
  let respostasDaEquipe = 0;
  for (const r of p.respostas) {
    const h = naHora(r.sent_at);
    if (!h || r.sent_via === "system") continue;
    if (DA_IA.has(r.sent_via)) {
      h.ia += 1;
      respostasDaIa += 1;
    } else {
      h.equipe += 1;
      respostasDaEquipe += 1;
    }
  }
  for (const e of p.esperas) {
    const h = naHora(e);
    if (h) h.esperando += 1;
  }

  const atual = Math.floor((p.agora.getTime() - ini) / HORA);
  const pedacos: PedacoDaFita[] = [];
  conta.forEach((h, i) => {
    let quem: QuemNaFita;
    let quantidade = 0;
    if (i > atual) quem = "a_seguir";
    else if (h.esperando > 0) [quem, quantidade] = ["esperando", h.esperando];
    else if (h.ia + h.equipe === 0) quem = "parado";
    else if (h.ia >= h.equipe) [quem, quantidade] = ["ia", h.ia];
    else [quem, quantidade] = ["equipe", h.equipe];
    const ultimo = pedacos.at(-1);
    if (ultimo?.quem === quem) {
      ultimo.horas += 1;
      ultimo.quantidade += quantidade;
    } else pedacos.push({ quem, horas: 1, quantidade });
  });
  return {
    pedacos,
    horas,
    agora: Math.min(1, Math.max(0, (p.agora.getTime() - ini) / (fim - ini))),
    respostasDaIa,
    respostasDaEquipe,
    parcial: p.parcial ?? false,
  };
}

const POR_PAGINA = 1000;
const PAGINAS = 5;

/** As respostas enviadas no dia, as mais recentes primeiro, até o teto. */
export async function lerRespostasDoDia(
  db: SupabaseClient,
  orgId: string,
  inicio: string,
  fim: string,
): Promise<{ respostas: RespostaLida[]; parcial: boolean }> {
  const respostas: RespostaLida[] = [];
  for (let pagina = 0; pagina < PAGINAS; pagina += 1) {
    const { data, error } = await db
      .from("messages")
      .select("id, sent_at, sent_via")
      .eq("organization_id", orgId)
      .eq("direction", "outbound")
      .neq("status", "failed")
      .gte("sent_at", inicio)
      .lt("sent_at", fim)
      .order("sent_at", { ascending: false })
      .order("id")
      .range(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA - 1);
    if (error) throw new Error(`respostas do dia: ${error.message}`);
    respostas.push(...((data ?? []) as RespostaLida[]));
    if ((data?.length ?? 0) < POR_PAGINA) return { respostas, parcial: false };
  }
  return { respostas, parcial: true };
}

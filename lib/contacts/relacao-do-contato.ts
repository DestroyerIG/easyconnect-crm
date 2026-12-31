/**
 * A relação com um contato, contada só com o que está gravado: os negócios dele,
 * quanto já comprou, de quanto em quanto tempo volta e quem cuidou das conversas.
 */
import type { CorDaFita } from "@/components/marca/Fita";
import { STATUS_ENCERRADOS, type Comando } from "@/lib/inbox/comando-da-conversa";
import { pedacosDaConversa, type FatosDaFita } from "@/lib/inbox/fita-da-conversa";

export interface NegocioDoContato {
  id: string;
  title: string;
  status: string;
  etapa: string | null;
  /** O dia do desfecho ou, se ainda está aberto, o dia em que nasceu. */
  quando: string;
  value_cents: number | null;
  recurring_value_cents: number | null;
  recurring_period: string | null;
  currency: string | null;
}

export interface ComprasDoContato {
  quantidade: number;
  /** Uma soma por moeda. */
  totais: { cents: number; currency: string }[];
  ultima: { quando: string; cents: number | null; currency: string } | null;
  /** Média de dias entre uma compra e a seguinte. Ausente com menos de três dias de compra. */
  intervalo_dias: number | null;
}

export interface PedacoDaRelacao {
  quem: "ia" | "equipe" | "esperando" | "fechado";
  cor: CorDaFita;
  peso: number;
  desde: string | null;
}

export interface RelacaoDoContato {
  negocios: NegocioDoContato[];
  compras: ComprasDoContato;
  fita: PedacoDaRelacao[];
}

export interface Compra {
  value_cents: number | null;
  currency: string | null;
  closed_at: string | null;
}

const DIA = 86_400_000;
/** Com dois dias de compra só existe um intervalo, e um intervalo não é costume. */
const DIAS_PARA_SER_COSTUME = 3;

export function resumirCompras(ganhos: readonly Compra[]): ComprasDoContato {
  const totais: ComprasDoContato["totais"] = [];
  for (const g of ganhos) {
    const currency = g.currency ?? "BRL";
    const daMoeda = totais.find((x) => x.currency === currency);
    if (daMoeda) daMoeda.cents += g.value_cents ?? 0;
    else totais.push({ cents: g.value_cents ?? 0, currency });
  }
  const datadas = ganhos
    .filter((g): g is Compra & { closed_at: string } => Boolean(g.closed_at))
    .sort((a, b) => a.closed_at.localeCompare(b.closed_at));
  const dias = [...new Set(datadas.map((g) => Math.floor(new Date(g.closed_at).getTime() / DIA)))];
  const ultima = datadas.at(-1);
  return {
    quantidade: ganhos.length,
    totais,
    ultima: ultima
      ? { quando: ultima.closed_at, cents: ultima.value_cents, currency: ultima.currency ?? "BRL" }
      : null,
    intervalo_dias:
      dias.length >= DIAS_PARA_SER_COSTUME
        ? Math.round((dias.at(-1)! - dias[0]!) / (dias.length - 1))
        : null,
  };
}

export type ConversaDaRelacao = FatosDaFita & { comando_da_conversa: Comando["quem"] | null };

const QUEM: Partial<Record<CorDaFita, PedacoDaRelacao["quem"]>> = {
  ia: "ia",
  equipe: "equipe",
  esperando: "esperando",
  fechado: "fechado",
};

/** As conversas em ordem, da mais antiga para a mais nova, numa fita só. */
export function fitaDaRelacao(conversas: readonly ConversaDaRelacao[], agora: Date): PedacoDaRelacao[] {
  return [...conversas]
    .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""))
    .flatMap((c) => {
      if (!c.comando_da_conversa) return [];
      const pedacos = pedacosDaConversa(c, c.comando_da_conversa, agora, true);
      // "Encerrada" só quando é tudo o que se sabe: a relação continua depois da conversa.
      const cuidados = pedacos.filter((p) => p.cor !== "vazio" && p.cor !== "fechado");
      return cuidados.length > 0 || !STATUS_ENCERRADOS.has(c.status)
        ? cuidados
        : pedacos.filter((p) => p.cor === "fechado");
    })
    .flatMap(({ cor, peso, desde }) => {
      const quem = QUEM[cor];
      return quem ? [{ quem, cor, peso, desde }] : [];
    });
}

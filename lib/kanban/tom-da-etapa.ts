import type { CorDaFita } from "@/components/marca/Fita";
import type { Stage } from "@/lib/kanban/types";

/**
 * A cor de cada etapa na fita do funil. Sai da posição, e não do nome: quem acabou
 * de chegar é claro, a segunda etapa é o ciano, as outras abertas são o azul, o ganho
 * é o azul fechado e a perda volta ao claro.
 */
export function tonsDasEtapas(etapas: readonly Pick<Stage, "id" | "is_won" | "is_lost">[]): Map<string, CorDaFita> {
  const tons = new Map<string, CorDaFita>();
  let abertas = 0;
  for (const e of etapas) {
    if (e.is_won) tons.set(e.id, "fechado");
    else if (e.is_lost) tons.set(e.id, "vazio");
    else {
      tons.set(e.id, abertas === 0 ? "vazio" : abertas === 1 ? "ia" : "equipe");
      abertas += 1;
    }
  }
  return tons;
}

/** A largura de cada etapa: a de maior valor é a mais larga, e nenhuma some. */
export function larguraDaEtapa(cents: number, maior: number): number {
  return maior > 0 ? 3 + (2 * Math.max(0, cents)) / maior : 3;
}

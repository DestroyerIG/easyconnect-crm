/** O item da proposta como a tela o edita: o mesmo desenho em "Nova proposta" e no rascunho. */
export interface ItemEditavel {
  id?: string;
  product_id: string | null;
  descricao: string;
  quantidade: number;
  preco_unitario_cents: number | null;
  desconto_cents: number;
  position: number;
  /** Preço ATUAL do catálogo (só quando `product_id` não é nulo). */
  preco_catalogo_atual_cents?: number | null;
  /** Custo ATUAL do catálogo, para a margem. Só chega a quem vê custo; ausente ou null = desconhecido, nunca zero. */
  custo_catalogo_cents?: number | null;
  /** O produto do catálogo está em outra moeda: o custo existe, mas não entra na conta (D11). */
  custo_catalogo_outra_moeda?: boolean;
}

/** O subtotal da linha; `null` quando o preço ainda está a definir. */
export function subtotalDoItem(it: Pick<ItemEditavel, "quantidade" | "preco_unitario_cents" | "desconto_cents">): number | null {
  if (it.preco_unitario_cents === null) return null;
  return Math.max(0, Math.round(it.quantidade * it.preco_unitario_cents) - it.desconto_cents);
}

/** `null` com qualquer item sem preço: somar só os outros seria um total falso. */
export function totalDosItens(itens: readonly ItemEditavel[]): number | null {
  let total = 0;
  for (const it of itens) {
    const subtotal = subtotalDoItem(it);
    if (subtotal === null) return null;
    total += subtotal;
  }
  return total;
}

/**
 * A linha que alguém acrescentou e não preencheu é resto de formulário e some: no
 * PATCH ela faria a rota recusar a gravação inteira (`descricao` é `min(1)`). A linha
 * com PREÇO e sem descrição fica: é dinheiro sem nome, e a tela acusa o número dela.
 */
export function linhasParaGravar<I extends ItemEditavel>(itens: readonly I[]): I[] {
  return itens.filter((it) => it.descricao.trim().length > 0 || it.preco_unitario_cents !== null);
}

/** Posição (a partir de 1) do primeiro item com preço e sem descrição, ou `null`. */
export function itemSemDescricao(itens: readonly ItemEditavel[]): number | null {
  const i = itens.findIndex((it) => it.descricao.trim().length === 0);
  return i >= 0 ? i + 1 : null;
}

export function itemEmBranco(itens: readonly ItemEditavel[]): ItemEditavel {
  return {
    product_id: null,
    descricao: "",
    quantidade: 1,
    preco_unitario_cents: null,
    desconto_cents: 0,
    position: (itens.at(-1)?.position ?? 0) + 1000,
  };
}

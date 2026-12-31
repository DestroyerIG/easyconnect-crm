import { queryDaTela } from "@/lib/catalogo/busca-da-tela";

/** Os filtros prontos da lista. "todos" fica fora da URL. */
export const FILTROS_DE_PRODUTOS = ["todos", "ativos", "sem-estoque", "desativados"] as const;
export type FiltroDeProdutos = (typeof FILTROS_DE_PRODUTOS)[number];

export function filtroDaUrl(bruto: string | undefined): FiltroDeProdutos {
  return FILTROS_DE_PRODUTOS.find((f) => f === bruto) ?? "todos";
}

/** A query string da lista, com o filtro pronto junto da busca e da página. */
export function queryDosProdutos(busca: string, pagina: number, filtro: FiltroDeProdutos): string {
  const base = queryDaTela(busca, pagina);
  if (filtro === "todos") return base;
  return `${base ? `${base}&` : "?"}filtro=${filtro}`;
}

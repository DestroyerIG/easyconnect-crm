export const ABAS_DA_FICHA = ["resumo", "dados", "negocios", "empresa"] as const;
export type AbaDaFicha = (typeof ABAS_DA_FICHA)[number];

/** A aba pedida no endereço (`?aba=dados`); qualquer outra coisa abre o Resumo. */
export function abaDaFicha(valor: unknown): AbaDaFicha {
  return ABAS_DA_FICHA.find((a) => a === valor) ?? "resumo";
}

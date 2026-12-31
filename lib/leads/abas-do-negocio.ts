export const ABAS_DO_NEGOCIO = ["resumo", "dados", "documentos", "vendas"] as const;
export type AbaDoNegocio = (typeof ABAS_DO_NEGOCIO)[number];

/** `?aba=` vem do endereço: valor desconhecido abre no Resumo. */
export function abaDoNegocio(valor: string | null | undefined): AbaDoNegocio {
  return ABAS_DO_NEGOCIO.find((a) => a === valor) ?? "resumo";
}

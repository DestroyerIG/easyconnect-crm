import { neutralizarFormula } from "@/lib/csv/neutralizar-formula";

/** CSV com BOM (para o Excel abrir o acento); cada célula neutralizada, porque o texto é de terceiro. */
export function montarCsv(linhas: readonly (readonly string[])[]): string {
  const aspas = (v: string) => `"${neutralizarFormula(v).replace(/"/g, '""')}"`;
  return "\uFEFF" + linhas.map((l) => l.map(aspas).join(",")).join("\r\n");
}

export function baixarCsv(nome: string, conteudo: string): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

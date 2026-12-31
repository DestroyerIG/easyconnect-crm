import { MENSAGEM_DE_CNPJ_INVALIDO } from "@/lib/crm-b2b/normalize";

/** Uma linha da planilha como a tela da importação a recebe. */
export interface LinhaDaPlanilha {
  id: string;
  row_number: number;
  status: string;
  error: string | null;
  raw_data?: Record<string, string> | null;
  normalized_data: Partial<Record<string, string | null>> | null;
  dono_nome?: string | null;
}

export interface ProblemaDaLinha {
  nome: string;
  /** espera = alguém precisa corrigir; neutro = não há o que fazer; ok = entrou. */
  tom: "espera" | "neutro" | "ok";
  /** O que veio na planilha e causou o problema. */
  valor: string;
  comoResolver: string;
}

/**
 * O motivo que o servidor gravou, dito como problema e saída. Motivo que não está
 * aqui (falha técnica) vira "Não consegui gravar": a frase original segue no CSV.
 */
export function problemaDaLinha(linha: LinhaDaPlanilha, t: (s: string) => string): ProblemaDaLinha {
  const d = linha.normalized_data ?? {};
  const erro = linha.error ?? "";
  const quem = d.person_name || d.company_name || d.trade_name || d.legal_name || d.phone || d.email || "";
  const empresa = d.company_name || d.trade_name || d.legal_name || d.cnpj || quem;
  const nadaAFazer = linha.dono_nome
    ? t("Nada a fazer. Quem cuida é {nome}.").replace("{nome}", linha.dono_nome)
    : t("Nada a fazer");

  if (linha.status === "success") return { nome: t("Entrou"), tom: "ok", valor: quem, comoResolver: "" };
  if (linha.status === "pending" || linha.status === "processing")
    return { nome: t("Na fila"), tom: "neutro", valor: quem, comoResolver: "" };

  if (erro.startsWith("Já existe") || erro.startsWith("Telefone já cadastrado"))
    return { nome: t("Já existe"), tom: "neutro", valor: quem, comoResolver: nadaAFazer };
  if (erro.startsWith("Empresa já cadastrada"))
    return { nome: t("Empresa já existe"), tom: "neutro", valor: empresa, comoResolver: nadaAFazer };
  if (erro.startsWith("Repetida"))
    return { nome: t("Linha repetida"), tom: "neutro", valor: quem, comoResolver: t("Nada a fazer") };

  const linhas = erro.match(/linha (\d+)/g)?.map((l) => l.slice(6)) ?? [];
  if (erro.startsWith("O celular é da linha") && linhas.length === 2)
    return {
      nome: t("Mistura duas pessoas"),
      tom: "espera",
      valor: quem,
      comoResolver: t("Compare com as linhas {a} e {b}").replace("{a}", linhas[0]!).replace("{b}", linhas[1]!),
    };
  if (erro.startsWith("Mesmo celular ou e-mail") && linhas.length === 1)
    return {
      nome: t("Mesmo contato da linha {n}").replace("{n}", linhas[0]!),
      tom: "espera",
      valor: quem,
      comoResolver: t("Deixe só a linha certa"),
    };

  if (erro.startsWith("Linha sem telefone"))
    return { nome: t("Sem telefone"), tom: "espera", valor: quem, comoResolver: t("Preencha o telefone com DDD") };
  if (erro.startsWith("Telefone inválido"))
    return { nome: t("Telefone inválido"), tom: "espera", valor: d.phone ?? "", comoResolver: t("Confira o DDD e o número") };
  if (erro.startsWith("Telefone já vinculado"))
    return {
      nome: t("Telefone de outra pessoa"),
      tom: "espera",
      valor: d.phone ?? "",
      comoResolver: t("Confira de quem é o número"),
    };
  if (erro === MENSAGEM_DE_CNPJ_INVALIDO)
    return { nome: t("CNPJ inválido"), tom: "espera", valor: d.cnpj ?? "", comoResolver: t("Confira o CNPJ") };
  if (erro.startsWith("Linha vazia") || erro.startsWith("Nada a importar"))
    return { nome: t("Linha em branco"), tom: "neutro", valor: "", comoResolver: t("Nada a fazer") };
  if (erro.startsWith("Falha ao vincular"))
    return {
      nome: t("Ficou sem empresa"),
      tom: "espera",
      valor: empresa,
      comoResolver: t("Ligue a pessoa à empresa na ficha dela"),
    };
  return { nome: t("Não consegui gravar"), tom: "espera", valor: quem, comoResolver: t("Importe esta linha de novo") };
}

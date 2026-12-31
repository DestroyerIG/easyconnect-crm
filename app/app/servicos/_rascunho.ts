import { ApiError } from "@/lib/api/types";
import { centavosParaTexto } from "@/lib/catalogo/edicao-do-produto";
import type { ServicoMontado, TipoDeServico, UnidadeDeCobranca } from "@/lib/catalogo/servicos";
import { precoParaCentavos } from "@/lib/schemas/produtos";
import type { RegraDoServico } from "@/lib/schemas/servicos";

/** O começo de toda chave de cache desta tela. */
export const CHAVE = ["catalogo", "servicos"];

export const ROTULO_DO_TIPO: Record<TipoDeServico, string> = {
  hora_marcada: "Hora marcada",
  projeto: "Projeto",
  recorrente: "Plano",
};

export const ROTULO_DA_UNIDADE: Record<UnidadeDeCobranca, string> = {
  sessao: "Por sessão",
  hora: "Por hora",
  valor_fechado: "Valor fechado",
  mes: "Por mês",
  trimestre: "Por trimestre",
  ano: "Por ano",
};

export interface Rascunho {
  codigo: string;
  nome: string;
  descricao: string;
  tipo: TipoDeServico;
  unidade: UnidadeDeCobranca;
  preco: string;
  prazo: string;
  sinalTipo: "" | "percentual" | "fixo";
  sinalValor: string;
  instrucoes: string;
  iaOferece: boolean;
}

export const VAZIO: Rascunho = {
  codigo: "",
  nome: "",
  descricao: "",
  tipo: "hora_marcada",
  unidade: "sessao",
  preco: "",
  prazo: "",
  sinalTipo: "",
  sinalValor: "",
  instrucoes: "",
  iaOferece: true,
};

/**
 * O serviço na tela → o formulário. O preço só vem preenchido sem variações:
 * a resposta traz o "a partir de" (o menor da família), não o preço do próprio
 * principal, e preencher com ele gravaria o preço da variação mais barata no
 * principal ao salvar.
 */
export function rascunhoDe(s: ServicoMontado): Rascunho {
  return {
    codigo: s.codigo,
    nome: s.nome,
    descricao: s.descricao ?? "",
    tipo: s.tipo,
    unidade: s.unidade,
    preco: s.variacoes.length === 0 ? centavosParaTexto(s.preco_a_partir_cents) : "",
    prazo: s.prazo_dias_uteis ? String(s.prazo_dias_uteis) : "",
    sinalTipo: s.sinal?.tipo ?? "",
    sinalValor: s.sinal ? (s.sinal.tipo === "fixo" ? centavosParaTexto(s.sinal.valor) : String(s.sinal.valor)) : "",
    instrucoes: s.instrucoes_ia ?? "",
    iaOferece: s.ia_oferece,
  };
}

/**
 * O formulário → o corpo da rota. No create o que está vazio fica de fora; na
 * edição vira `null`, porque é assim que se APAGA prazo, sinal e descrição.
 * A régua de verdade é do servidor (`problemasDoServico`); aqui só se recusa o
 * que nem dá para mandar (texto que não é número).
 */
export function corpoDoRascunho(
  r: Rascunho,
  t: (s: string) => string,
  edicao?: { revision: number; precoOriginal: string },
): { corpo: Record<string, unknown> } | { erro: string } {
  const corpo: Record<string, unknown> = {
    codigo: r.codigo.trim(),
    nome: r.nome.trim(),
    tipo: r.tipo,
    unidade: r.unidade,
    ia_oferece: r.iaOferece,
  };
  const vazio = edicao ? null : undefined;
  corpo.descricao = r.descricao.trim() || vazio;
  corpo.instrucoes_ia = r.instrucoes.trim() || vazio;

  if (!edicao || r.preco.trim() !== edicao.precoOriginal) {
    const preco = precoParaCentavos(r.preco);
    if (preco === null) return { erro: t("Preço inválido. Escreva assim: 5.499,00") };
    corpo.preco_cents = preco;
  }

  corpo.prazo_dias_uteis = vazio;
  if (r.tipo === "projeto" && r.prazo.trim() !== "") {
    const prazo = Number(r.prazo.trim());
    if (!Number.isInteger(prazo) || prazo < 1) return { erro: t("O prazo é um número inteiro de dias úteis.") };
    corpo.prazo_dias_uteis = prazo;
  }

  corpo.sinal = vazio;
  if (r.sinalTipo === "percentual") {
    const valor = Number(r.sinalValor.trim().replace(",", "."));
    if (!Number.isFinite(valor) || valor < 1 || valor > 100) return { erro: t("O sinal em percentual vai de 1 a 100.") };
    corpo.sinal = { tipo: "percentual", valor };
  } else if (r.sinalTipo === "fixo") {
    const valor = precoParaCentavos(r.sinalValor);
    if (valor === null || valor < 1) return { erro: t("Sinal inválido. Escreva assim: 50,00") };
    corpo.sinal = { tipo: "fixo", valor };
  }

  if (edicao) corpo.expected_revision = edicao.revision;
  for (const chave of Object.keys(corpo)) if (corpo[chave] === undefined) delete corpo[chave];
  return { corpo };
}

const MENSAGEM_DA_REGRA = {
  variacao_herda_tipo: "Defina o tipo no serviço principal.",
  variacao_herda_unidade: "Defina a unidade de cobrança no serviço principal.",
  variacao_herda_prazo: "Defina o prazo no serviço principal.",
  variacao_herda_sinal: "Defina o sinal no serviço principal.",
  tipo_obrigatorio: "Escolha o tipo do serviço.",
  tipo_invalido: "Escolha o tipo do serviço.",
  unidade_obrigatoria: "Escolha a unidade de cobrança.",
  unidade_invalida: "Escolha a unidade de cobrança.",
  unidade_incompativel: "Escolha uma unidade de cobrança compatível com o tipo do serviço.",
  prazo_so_em_projeto: "O prazo em dias úteis só pode ser informado para projetos.",
  prazo_minimo: "Informe um prazo de pelo menos 1 dia útil.",
  prazo_fora_da_faixa: "Informe de 1 a 3.650 dias úteis em serviços do tipo projeto.",
  sinal_percentual_fora_da_faixa: "O sinal em percentual vai de 1 a 100.",
  sinal_fixo_invalido: "Informe um sinal fixo maior que zero.",
  sinal_fixo_acima_do_preco: "O sinal fixo não pode passar do menor preço entre o serviço e suas variações.",
  sinal_invalido: "Informe um percentual de 1 a 100 ou um sinal fixo maior que zero.",
  forma_invalida: "Confira o tipo e a cobrança. Preencha os detalhes no serviço principal.",
  pai_invalido: "Serviço principal não encontrado para esta variação.",
  servico_sem_estoque: "Serviços não controlam estoque.",
  preco_negativo: "Informe um preço igual ou maior que zero.",
  instrucoes_longas: "Use até 2.000 caracteres nas instruções para a IA.",
  revisao_invalida: "Reabra o serviço antes de editar.",
  codigo_invalido: "Informe um código de 1 a 60 caracteres.",
  nome_invalido: "Informe um nome de 2 a 200 caracteres.",
  descricao_invalida: "Use até 2.000 caracteres na descrição.",
} as const satisfies Record<RegraDoServico, string>;

export function lerRecusa(erro: unknown) {
  const regras: { campo: string; codigo: RegraDoServico }[] = [];
  if (!(erro instanceof ApiError) || erro.status !== 422 || erro.code !== "validation_failed") {
    return { regras, mostrarToast: true };
  }

  let temDetalheDesconhecido = false;
  for (const [campo, codigos] of Object.entries(erro.details ?? {})) {
    if (!Array.isArray(codigos)) {
      temDetalheDesconhecido = true;
      continue;
    }
    for (const codigo of codigos) {
      if (typeof codigo === "string" && Object.hasOwn(MENSAGEM_DA_REGRA, codigo)) {
        regras.push({ campo, codigo: codigo as RegraDoServico });
      } else {
        temDetalheDesconhecido = true;
      }
    }
  }
  return { regras, mostrarToast: temDetalheDesconhecido || regras.length === 0 };
}

export function textoDasRecusas(codigos: RegraDoServico[], t: (texto: string) => string) {
  return [...new Set(codigos.map((codigo) => t(MENSAGEM_DA_REGRA[codigo])))].join(" ");
}

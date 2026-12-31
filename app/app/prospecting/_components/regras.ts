import {
  campaignConfigSchema,
  type CampaignConfig,
  type Prospect,
} from "@/lib/prospecting/schema";
import type { PersonalizacaoProspeccao } from "@/lib/prospecting/personalizar";
import { opcoesDoPreparo } from "@/lib/prospecting/opcoes-do-preparo";
import { previaAprovadaDoAgente, previaPorGerar } from "@/lib/prospecting/previa";
import { precisaDeRede, siteEfetivo } from "@/lib/prospecting/site-efetivo";

/** Uma linha que a importação recusou — o número é o da planilha (1 = cabeçalho). */
export type RecusadaDaLinha = { linha: number; motivo: string; telefone?: string | null; detalhe?: string };

/** `planilha` é o nome que a 1.95.0 gravou nas campanhas importadas antes do #3724. */
export const ehImportada = (origem: string | undefined) => origem === "importacao" || origem === "planilha";

export type Campaign = {
  id: string;
  name: string;
  status: string;
  search_status: string;
  error: string | null;
  config: CampaignConfig | null;
  // `origem: "importacao"` marca a campanha importada de uma lista própria (sem busca no Maps).
  search: ({ niche: string; location?: string; origem?: string } & Record<string, unknown>) | null;
  result_count: number;
  skipped_count: number;
  cost_usd: string | null;
  next_send_at: string;
  /**
   * O NÚMERO desta campanha (#3896). Duas campanhas em conexões diferentes
   * rodam juntas, então a conexão deixa de ser dedutível: sem ela no cartão,
   * duas campanhas "Em andamento" parecem a mesma coisa repetida.
   */
  channel_session_id: string | null;
  /**
   * A pausa foi da JANELA (#4830)? O cartão oferece "Pausar abordagens" também
   * nesse estado (#4847): quem quer parar às 14h a campanha da manhã precisa
   * conseguir, senão ela volta sozinha na próxima abertura.
   */
  pausada_pela_janela?: boolean;
};
export type Candidate = {
  id: string;
  campaign_id: string;
  data: Prospect;
  selected?: boolean;
  status?: string;
  /**
   * Quando a abordagem foi TENTADA (#4360). É o que separa "está na fila" de
   * "já foi abordada" quando o status voltou para `queued` depois de uma falha:
   * a empresa que já recebeu mensagem não entra no CSV da lista.
   */
  attempted_at?: string | null;
  phone?: string | null;
  lead_id?: string | null;
  progress: string;
  message_status: string | null;
  error: string | null;
  conversation_id: string | null;
  automatic_sends?: number;
  exit_offered_at?: string | null;
  is_blocked?: boolean | null;
};
export type State = {
  configured: boolean;
  /** O provedor da organização busca por ponto e raio (`area-da-busca.ts`). Ausente = não. */
  aceita_area?: boolean;
  campaigns: Campaign[];
  candidates: Candidate[];
  agents: { id: string; name: string }[];
  /** Existe um agente padrão da organização para escrever a prévia de campanha sem agente. */
  previa_padrao?: boolean;
  personalizacao: PersonalizacaoProspeccao;
  channels: {
    id: string;
    display_name: string | null;
    phone_number: string | null;
    status: string;
  }[];
  stages: { id: string; name: string; pipeline_id: string; pipeline_name: string }[];
  organization_locale?: string | null;
};
export const labels: Record<string, string> = {
  draft: "Preparar campanha",
  running: "Em andamento",
  paused: "Pausada",
  completed: "Abordagens concluídas",
  starting: "Iniciando busca",
  succeeded: "Busca concluída",
  failed: "Revisar falha",
  unknown: "Busca sem confirmação",
  new: "Encontrado",
  queued: "Na fila",
  sending: "Preparando abordagem",
  sent: "Abordado",
  skipped: "Não abordado",
  replied: "Respondeu",
  qualified: "Qualificado",
};
/**
 * Dias da janela da campanha (#4830) na convenção do servidor: 0=domingo …
 * 6=sábado. Os rótulos passam por `t()` na tela; a ORDEM é a da semana.
 */
export const NOMES_DOS_DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
/**
 * Os sete dias traduzidos, na ordem da semana, em `t()` com LITERAL dia a dia
 * (#4847): é a mesma régua do formulário da janela — o leitor de i18n
 * (`tests/unit/i18n-espanhol-cobre-a-tela.test.ts`) só enxerga chave escrita
 * literal no argumento, e `t(nome)` por variável deixaria o espanhol do cartão
 * sem prova nenhuma.
 */
export function diasTraduzidos(t: (texto: string) => string): string[] {
  return [t("Dom"), t("Seg"), t("Ter"), t("Qua"), t("Qui"), t("Sex"), t("Sáb")];
}
/** Os dias em minúsculas, como a linha do ritmo no protótipo ("seg a sex"). */
export function diasMinusculos(t: (texto: string) => string): string[] {
  return [t("dom"), t("seg"), t("ter"), t("qua"), t("qui"), t("sex"), t("sáb")];
}
/** A ordem dos dias na tela: a semana começa na segunda, como no protótipo. */
export const ORDEM_DOS_DIAS = [1, 2, 3, 4, 5, 6, 0] as const;
/** Rótulo curto de cada dia (0=domingo), para as pílulas da janela. */
export const diasCurtos = diasTraduzidos;
/**
 * A janela em texto, como a linha do ritmo no protótipo: "seg a sex, 9h às 18h".
 * Dias seguidos (três ou mais) viram "primeiro a último"; o resto vai separado
 * por vírgula.
 */
export function janelaEmTexto(
  janela: NonNullable<CampaignConfig["janela"]>,
  t: (texto: string) => string,
): string {
  const rotulos = diasMinusculos(t);
  const nome = (d: number) => rotulos[d] ?? NOMES_DOS_DIAS[d] ?? String(d);
  const marcados = ORDEM_DOS_DIAS.filter((d) => janela.dias.includes(d));
  const trechos: number[][] = [];
  for (const dia of marcados) {
    const ultimo = trechos.at(-1);
    const posicao = ORDEM_DOS_DIAS.indexOf(dia);
    if (ultimo && ORDEM_DOS_DIAS.indexOf(ultimo.at(-1) as (typeof ORDEM_DOS_DIAS)[number]) === posicao - 1) {
      ultimo.push(dia);
    } else {
      trechos.push([dia]);
    }
  }
  const dias = trechos
    .flatMap((trecho) =>
      trecho.length >= 3
        ? [
            t("{primeiro} a {ultimo}")
              .replace("{primeiro}", nome(trecho[0]!))
              .replace("{ultimo}", nome(trecho.at(-1)!)),
          ]
        : trecho.map(nome),
    )
    .join(", ");
  const horas = t("{inicio}h às {fim}h")
    .replace("{inicio}", String(janela.inicio))
    .replace("{fim}", String(janela.fim));
  return `${dias}, ${horas}`;
}
export const emptyConfig: CampaignConfig = {
  agent_id: "",
  channel_session_id: "",
  pipeline_id: "",
  stage_id: "",
  qualified_stage_id: "",
  instruction: "",
  qualification: "",
  ofertas: ["site"],
  daily_limit: 10,
  interval_minutes: 15,
  legal_basis_ref: "",
  // Campanha nova nasce no modo recomendado; a configuração já gravada manda no que existe.
  funnel_entry: "on_send",
  // A saída é oferecida na primeira mensagem por padrão; config gravada antes desta chave
  // segue igual.
  exit_offer: "first_message",
  // O ângulo da primeira mensagem vem da estratégia do site por padrão (o de sempre).
  fonte_da_abordagem: "estrategia",
};
/** Campanhas que o preparo automático atende (`prepararCandidatos`). */
export const STATUS_COM_PREPARO = new Set(["draft", "running", "paused"]);
export const TRECHO_DA_PREVIA = 140;

/**
 * A campanha tem agente configurado a ponto de o servidor gerar prévia? É o MESMO
 * `safeParse` que `gerarPreviaDoCandidato` faz: a tela só promete "Gerando
 * prévia…" onde o servidor de fato vai gerar: com agente na campanha, ou com o agente padrão da organização.
 */
export function campanhaGeraPrevia(c: Campaign, previaPadrao: boolean): boolean {
  if (!opcoesDoPreparo(c.search).gerarPrevia) return false;
  return campanhaPodeGerarPrevia(c, previaPadrao);
}

/**
 * Há agente com que gerar a prévia À MÃO (botão "Prévia da abordagem")? É o que
 * `prever_abordagem` exige no servidor: o agente da campanha ou o padrão da
 * organização. O interruptor "Gerar a prévia" decide só o automático — desligado,
 * o botão continua valendo (doc 163, B: quem quiser a prévia a gera por ele).
 */
export function campanhaPodeGerarPrevia(c: Campaign, previaPadrao: boolean): boolean {
  // Campanha sem agente (busca nova) também gera: o servidor usa o agente PADRÃO
  // da organização (`config-padrao.ts`) — se existe um (`previa_padrao`).
  return previaPadrao || (!!c.config && campaignConfigSchema.safeParse(c.config).success);
}

/** Campanha em que o servidor ainda trabalha: busca no provedor ou envio em curso (o mesmo corte do worker). */
export function campanhaEmAndamento(c: Campaign): boolean {
  return c.status === "running" || c.search_status === "starting" || c.search_status === "running";
}

/**
 * Ainda há o que o preparo automático faz — site por verificar ou prévia por
 * gerar? Governa o recarregamento: enquanto houver, a lista se completa sozinha;
 * quando os dois zeram, o polling PARA (recarregar a cada 10 s para sempre seria
 * tráfego sem leitor). Só entram as empresas marcadas de campanhas que o servidor
 * atende — desmarcada e campanha concluída nunca zerariam.
 */
export function algoPorPreparar(estado: State, agoraIso: string): boolean {
  const atendidas = new Map(
    estado.campaigns
      .filter((c) => STATUS_COM_PREPARO.has(c.status))
      .map(
        (c) =>
          [
            c.id,
            {
              avalia: opcoesDoPreparo(c.search).avaliarSite,
              gera: campanhaGeraPrevia(c, estado.previa_padrao === true),
            },
          ] as const,
      ),
  );
  return estado.candidates.some((c) => {
    const campanha = atendidas.get(c.campaign_id);
    if (campanha === undefined || c.selected === false) return false;
    if (campanha.avalia && precisaDeRede(c.data, agoraIso)) return true;
    return (
      campanha.gera &&
      previaPorGerar({ data: c.data, status: c.status ?? c.progress, selected: c.selected }, agoraIso)
    );
  });
}

/** "Clínicas de estética · João Pessoa, PB" (o nome que a busca grava) vira "Clínicas de estética em João Pessoa, PB". */
export function nomeDaCampanha(c: Pick<Campaign, "name" | "search">, t: (texto: string) => string): string {
  const { niche, location } = c.search ?? {};
  return niche && location && c.name === `${niche} · ${location}`.slice(0, 120)
    ? t("{publico} em {lugar}").replace("{publico}", () => niche).replace("{lugar}", () => location)
    : c.name;
}

/** De onde vieram as empresas. */
export const origemDaCampanha = (c: Campaign, t: (texto: string) => string) =>
  ehImportada(c.search?.origem) ? t("Planilha") : t("Google Maps");

/**
 * Quantas empresas marcadas ainda esperam alguém ler e aprovar a primeira mensagem.
 * A MESMA regra de `exigirAprovacaoAntesDoPrimeiroContato`: só conta com a opção da
 * campanha ligada.
 */
export function esperandoAprovacao(candidatos: readonly Candidate[], config: CampaignConfig): Candidate[] {
  if (!config.exigir_aprovacao_da_previa || !config.agent_id) return [];
  return candidatos.filter(
    (c) =>
      c.selected !== false &&
      !!c.data.phone &&
      (c.status === "new" || c.status === "queued") &&
      (c.automatic_sends ?? 0) === 0 &&
      !previaAprovadaDoAgente(
        c.data,
        config.agent_id,
        config.briefing_editado_em,
        config.fonte_da_abordagem ?? "estrategia",
      ),
  );
}

export interface ContaDaCampanha {
  fila: number;
  abordadas: number;
  responderam: number;
  querem: number;
  pararam: number;
  /** Não receberam mensagem: ficaram de fora ou falharam. */
  fora: number;
}

export type GrupoDaEmpresa = keyof ContaDaCampanha;

/** Cada empresa num lugar só. Quem pediu para parar sai dos outros. */
export function grupoDaEmpresa(c: Candidate): GrupoDaEmpresa {
  if (c.is_blocked) return "pararam";
  if (c.progress === "qualified") return "querem";
  if (c.progress === "replied") return "responderam";
  if (c.progress === "sent") return "abordadas";
  return ["new", "queued", "sending"].includes(c.progress) && c.selected !== false ? "fila" : "fora";
}
/** Quem quer conversar também respondeu. */
export const noGrupo = (c: Candidate, grupo: GrupoDaEmpresa | "todas"): boolean => {
  if (grupo === "todas") return true;
  const dela = grupoDaEmpresa(c);
  return dela === grupo || (grupo === "responderam" && dela === "querem");
};
export function contaDaCampanha(candidatos: readonly Candidate[]): ContaDaCampanha {
  const conta: ContaDaCampanha = { fila: 0, abordadas: 0, responderam: 0, querem: 0, pararam: 0, fora: 0 };
  for (const c of candidatos) conta[grupoDaEmpresa(c)]++;
  return conta;
}

export type TomDaSituacao = "ia" | "equipe" | "espera" | "ok" | "neutro";
export type Situacao = { nome: string; tom: TomDaSituacao };

/** Em que pé está a campanha, para a etiqueta da lista. */
export function situacaoDaCampanha(
  c: Campaign,
  aprovacoes: number,
  t: (texto: string) => string,
): Situacao {
  if (c.search_status === "starting" || c.search_status === "running") return { nome: t("Buscando"), tom: "ia" };
  if (c.search_status === "failed" || c.search_status === "unknown") return { nome: t("A busca parou"), tom: "espera" };
  if (c.status === "running") return { nome: t("Abordando"), tom: "equipe" };
  if (c.status === "completed") return { nome: t("Concluída"), tom: "ok" };
  if (aprovacoes > 0) return { nome: t("Aprovar mensagens"), tom: "espera" };
  if (c.status === "paused")
    return c.pausada_pela_janela ? { nome: t("Fora do horário"), tom: "neutro" } : { nome: t("Pausada"), tom: "neutro" };
  return { nome: t("Em preparo"), tom: "neutro" };
}

/** Em que pé está uma empresa dentro da campanha. */
export function situacaoDaEmpresa(c: Candidate, t: (texto: string) => string): Situacao {
  if (c.is_blocked) return { nome: t("Pediu para parar"), tom: "espera" };
  switch (c.progress) {
    case "new":
      return { nome: t("Encontrada"), tom: "neutro" };
    case "queued":
      return { nome: t("Na fila"), tom: "neutro" };
    case "sending":
      return { nome: t("Escrevendo"), tom: "ia" };
    case "sent":
      return { nome: t("Abordada"), tom: "ia" };
    case "replied":
      return { nome: t("Respondeu"), tom: "espera" };
    case "qualified":
      return { nome: t("Quer conversar"), tom: "ok" };
    case "skipped":
      return { nome: t("Ficou de fora"), tom: "neutro" };
    case "failed":
      return { nome: t("Não saiu"), tom: "espera" };
    default:
      return { nome: c.progress, tom: "neutro" };
  }
}

/** O site da empresa numa palavra, para a etiqueta da lista. */
export function situacaoDoSite(data: Prospect, agoraIso: string, t: (texto: string) => string): Situacao {
  const site = siteEfetivo(data, agoraIso);
  if (!site || site.provisorio) return { nome: t("Site a verificar"), tom: "neutro" };
  switch (site.classe) {
    case "sem-site":
      return { nome: t("Sem site"), tom: "espera" };
    case "agregador":
      return /instagram/i.test([data.website, ...(data.socials ?? [])].join(","))
        ? { nome: t("Só Instagram"), tom: "equipe" }
        : { nome: t("Só rede social"), tom: "equipe" };
    case "fora-do-ar":
      return { nome: t("Site fora do ar"), tom: "espera" };
    case "ssl-invalido":
      return { nome: t("Site inseguro"), tom: "espera" };
    case "site-ruim":
      return { nome: t("Site com problemas"), tom: "neutro" };
    case "nao-medido":
      return { nome: t("Site não medido"), tom: "neutro" };
    default:
      return site.checklist?.falta?.includes("whatsapp")
        ? { nome: t("Site sem WhatsApp"), tom: "neutro" }
        : { nome: t("Site no ar"), tom: "ok" };
  }
}

/** "Clínica de estética, nota 4,8 com 132 avaliações". */
export function fraseDaEmpresa(data: Prospect, t: (texto: string) => string): string {
  const nota =
    data.rating === null
      ? null
      : t("nota {nota} com {n} avaliações")
          .replace("{nota}", () => data.rating!.toLocaleString("pt-BR"))
          .replace("{n}", () => String(data.reviews ?? 0));
  return [data.category, nota, data.phone ? null : t("sem telefone")].filter(Boolean).join(", ");
}

/** Um endereço da própria tela: a campanha, o passo e a empresa abertos. */
export function enderecoDaProspeccao(lugar: Partial<Lugar>): string {
  const p = new URLSearchParams();
  if (lugar.campanha) p.set("campanha", lugar.campanha);
  if (lugar.passo) p.set("passo", lugar.passo);
  if (lugar.empresa) p.set("empresa", lugar.empresa);
  const busca = p.toString();
  return `/app/prospecting${busca ? `?${busca}` : ""}`;
}
export interface Lugar {
  campanha: string | null;
  passo: string | null;
  empresa: string | null;
}

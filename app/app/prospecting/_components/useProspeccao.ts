"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import type { ProspectingAgentSetupInput } from "@/lib/prospecting/agent-setup-schema";
import { arquivadaEm, campanhasVisiveis } from "@/lib/prospecting/arquivamento";
import { pontuarCandidato, type OfertaDaCampanha } from "@/lib/prospecting/estrategia-site";
import { contagemPorFiltro, filtrarCandidatos, type FiltroDaLista } from "@/lib/prospecting/filtros-da-lista";
import { opcoesDoPreparo } from "@/lib/prospecting/opcoes-do-preparo";
import { previaValida } from "@/lib/prospecting/previa";
import { problemaNoTextoDaSaidaNoIdioma } from "@/lib/prospecting/rodape-de-saida";
import {
  RAZAO_NAO_SELECIONADA,
  TAMANHO_MAXIMO_DO_BRIEFING,
  TAMANHO_MINIMO_DO_BRIEFING,
  etiquetasDoNicho,
  problemaNasEtiquetas,
  type CampaignConfig,
  type FonteDaAbordagem,
  type MotivoDoContato,
} from "@/lib/prospecting/schema";
import { precisaDeRede, siteEfetivo } from "@/lib/prospecting/site-efetivo";
import { randomId } from "@/lib/random-id";

import type { PreviaDaAbordagem } from "../_auditoria-site";
import type { CreatedProspectingAgent } from "../_create-agent";
import {
  algoPorPreparar,
  campanhaEmAndamento,
  campanhaGeraPrevia,
  campanhaPodeGerarPrevia,
  emptyConfig,
  esperandoAprovacao,
  noGrupo,
  type Campaign,
  type Candidate,
  type GrupoDaEmpresa,
  type State,
} from "./regras";
import { useLugar } from "./useLugar";
import { usePlanilha } from "./usePlanilha";

const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();

/**
 * Tudo o que a Prospecção sabe e faz: a leitura da lista, o que está sendo editado e
 * cada pedido à rota. As telas só mostram.
 */
export function useProspeccao() {
  const t = useT();
  // A régua da leitura (contador, score, veredito da linha) usa o MESMO relógio
  // desta renderização: o veredito efetivo é puro, não faz sentido calcular com
  // instantes diferentes na mesma tela.
  const agora = new Date().toISOString();
  // Ordenação da fila: recentes (padrão) ou score (spec 24). Antes da query:
  // o `queryKey` lê o valor no render.
  const [ordenar, setOrdenar] = useState<"" | "score">("");
  const query = useQuery({
    queryKey: ["prospecting", ordenar],
    queryFn: async () =>
      (
        await apiClient.get<{ data: State }>(
          `/api/v1/prospecting${ordenar === "score" ? "?ordenar=score" : ""}`,
        )
      ).data,
    // A fila se completa sozinha enquanto o preparo automático tiver o que fazer
    // (site por verificar OU prévia por gerar); com os dois zerados, o polling
    // para — recarregar a cada 10s para sempre seria tráfego sem leitor.
    // Busca ou envio em andamento também recarrega: a busca nova começa com a
    // lista VAZIA, e sem isto a tela ficava em "0 empresas" até o F5.
    refetchInterval: (consulta) => {
      const estado = consulta.state.data as State | undefined;
      if (!estado) return false;
      return estado.campaigns.some(campanhaEmAndamento) ||
        algoPorPreparar(estado, new Date().toISOString())
        ? 10000
        : false;
    },
  });
  const data = query.data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A campanha que ocupa o número (409 `prospecting_channel_busy`, #3896). Só
  // aparece enquanto o aviso na tela for o DELA — `aviso` amarra os dois, e
  // qualquer outro `setError` a esconde sem precisar limpá-la em cada caminho.
  const [ocupante, setOcupante] = useState<{ id: string; aviso: string } | null>(null);
  // O AGENTE a corrigir quando a recusa é dele (issue #4118). Mesmo contrato do
  // `ocupante`: `aviso` amarra o botão à frase, e qualquer outro `setError` o
  // esconde sem limpar estado em cada caminho. Antes, o aviso mandava publicar o
  // agente "com a ferramenta e acesso ao funil" e deixava a pessoa procurando o
  // agente na lista.
  const [agenteDoAviso, setAgenteDoAviso] = useState<{ id: string; aviso: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Onde a pessoa está mora no endereço (`?campanha=<id>` já abria a campanha).
  const { lugar, ir } = useLugar(() => {
    // O aviso geral não pertence ao lugar para onde ela foi.
    setNotice(null);
    setError(null);
  });
  const refetch = () => query.refetch();
  const planilha = usePlanilha({ setBusy, setError, setNotice, refetch, ir });
  // O texto digitado no campo de etiquetas, cru: a lista normalizada não pode ser o valor do
  // campo, senão a vírgula que o operador acabou de digitar some e ele não consegue pôr a segunda.
  // Um texto por campanha: guardar um só apagaria o aviso de A ao digitar em B e voltar.
  const [tagsDigitadas, setTagsDigitadas] = useState<Record<string, string>>({});
  const [campaignDrafts, setCampaignDrafts] = useState<Record<string, CampaignConfig>>({});
  const [createdAgents, setCreatedAgents] = useState<{ id: string; name: string }[]>([]);
  // As desmarcadas aparecem com a caixa vazia; quem quiser as esconde.
  const [mostrarDesmarcadas, setMostrarDesmarcadas] = useState(true);
  // A lista de empresas da campanha vem inteira; a página é um recorte na tela.
  // A seleção do cabeçalho continua valendo para TODAS as empresas, não só a página.
  const [paginaDaLista, setPaginaDaLista] = useState(1);
  const [tamanhoDaLista, setTamanhoDaLista] = useState(20);
  // Filtros da lista (`filtros-da-lista.ts`): só escondem da vista, não mudam a fila.
  const [procura, setProcura] = useState("");
  /** Na campanha em andamento: em que pé está cada empresa. */
  const [grupo, setGrupo] = useState<GrupoDaEmpresa | "todas">("todas");
  const [filtros, setFiltros] = useState<ReadonlySet<FiltroDaLista>>(new Set());
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const personalizacaoInicial = data?.personalizacao ?? null;
  // Edição do ritmo de uma campanha PAUSADA; vale para uma campanha por vez.
  const [ritmo, setRitmo] = useState<{
    campaignId: string;
    daily_limit: number;
    interval_minutes: number;
  } | null>(null);
  // As confirmações que valem para a campanha aberta, ou para uma linha das arquivadas.
  const [confirmando, setConfirmando] = useState<"pausar" | "retomar" | "comecar" | null>(null);
  /** O que a pessoa queria mudar quando a tela pediu para pausar antes. */
  const [depoisDePausar, setDepoisDePausar] = useState<{ fazer: () => void } | null>(null);
  const [arquivando, setArquivando] = useState<Campaign | null>(null);
  /** "Buscar de novo" e "Buscar mais" abrem a busca já preenchida. */
  const [buscaInicial, setBuscaInicial] = useState<{ niche: string; location: string } | null>(null);
  // "Baixar lista" (#4360) abre pelo menu ⋯ da campanha.
  const [baixarAberto, setBaixarAberto] = useState(false);
  // Edição da instrução e dos critérios de uma campanha PAUSADA (#4570). Uma campanha por
  // vez, e a confirmação é da TELA porque o texto vale para as próximas abordagens.
  const [briefing, setBriefing] = useState<{
    campaignId: string;
    instruction: string;
    qualification: string;
    ofertas: OfertaDaCampanha[];
    /** #4829: `false` = a abertura não cita a ficha digital. */
    usar_ficha_digital: boolean;
    /** De onde vem a primeira mensagem: estratégia do site ou prompt do agente. */
    fonte_da_abordagem: FonteDaAbordagem;
    /** A fonte que a campanha tinha ao abrir o formulário: o pedido só leva a fonte se ela mudou. */
    fonte_gravada: FonteDaAbordagem;
    /** Motivo do primeiro contato ("" = pela auditoria); vai no pedido só se mudou. */
    motivo_do_contato: MotivoDoContato | "";
    motivo_gravado: MotivoDoContato | "";
  } | null>(null);
  // Levar a lista para outra campanha: confirmação + recibo (repetir não cria outra).
  const [confirmandoMover, setConfirmandoMover] = useState<string | null>(null);
  const moverAttempt = useRef<{ campaignId: string; id: string } | null>(null);
  // Adicionar empresas a uma campanha PAUSADA (#4359, item 2): uma campanha por
  // vez, e o arquivo é daquele formulário — trocar de campanha não reaproveita o
  // arquivo da outra.
  const [adicionando, setAdicionando] = useState<string | null>(null);
  const [arquivoAdicionar, setArquivoAdicionar] = useState<File | null>(null);
  // O recibo mora NO CARTÃO, onde o formulário estava: o aviso do topo da página
  // fica fora da vista depois do envio (medido na prova de tela do #5730).
  const [reciboAdicionar, setReciboAdicionar] = useState<{
    campaignId: string;
    texto: string;
  } | null>(null);
  const campaign = lugar.campanha ? data?.campaigns.find((c) => c.id === lugar.campanha) : undefined;
  // #4359: a lista principal e a das arquivadas são as duas metades do MESMO conjunto.
  // Uma campanha arquivada sai de uma e aparece na outra — nunca some das duas.
  const ativas = campanhasVisiveis(data?.campaigns ?? [], false);
  const arquivadas = campanhasVisiveis(data?.campaigns ?? [], true);
  // A stored config is frozen by activation; unsaved choices belong to one campaign.
  const configGuardada =
    campaign?.config ?? (campaign && campaignDrafts[campaign.id]) ?? emptyConfig;
  // Campanha ainda sem configuração gravada: as etiquetas do contato vêm pré-preenchidas com o
  // nicho da busca (spec 27), e é esse valor que o "Iniciar" manda. Campanha já gravada fica
  // como está, e um rascunho que o operador já mexeu também.
  const config: CampaignConfig =
    campaign && !campaign.config && configGuardada.contact_tags === undefined
      ? {
          ...configGuardada,
          contact_tags: etiquetasDoNicho(campaign.search?.niche ?? ""),
        }
      : configGuardada;
  const textoDasEtiquetas =
    (campaign && tagsDigitadas[campaign.id]) ?? (config.contact_tags ?? []).join(", ");
  const etiquetasComProblema = problemaNasEtiquetas(textoDasEtiquetas);
  // O texto da saída (#4370) é validado no IDIOMA da instalação: o schema recusa
  // o texto sem NENHUMA palavra de saída, mas só aqui se sabe qual palavra a
  // pessoa daqui responde (PARAR em pt-BR, BAJA em espanhol). Recusar antes de
  // enviar é o que impede a tela de prometer uma saída que o detector não pega.
  const problemaDoTextoDaSaida = problemaNoTextoDaSaidaNoIdioma(
    config.texto_da_saida,
    data?.organization_locale,
  );
  // #5133: a janela invertida (início chegando ao fim) é a MESMA régua do aviso
  // embaixo das horas — uma régua só. Sem ela no `disabled`, o clique passava e o
  // erro genérico subia para o topo, longe do campo que o causou.
  const janelaInvalida = config.janela != null && config.janela.inicio >= config.janela.fim;
  // "Configurada" é a campanha que TEM agente escolhido. Config parcial salva
  // pelo meio (instrução/qualificação sem agente) NÃO trava a etapa 2: medido na
  // VPS, 3 rascunhos assim ficavam sem como ser iniciados.
  const configCompleta = campaign?.config?.agent_id ? campaign.config : null;
  const funil = config.pipeline_id;
  const agents = [
    ...new Map(
      [...(data?.agents ?? []), ...createdAgents].map((agent) => [agent.id, agent]),
    ).values(),
  ];
  function setConfig(update: CampaignConfig | ((previous: CampaignConfig) => CampaignConfig)) {
    if (!campaign || configCompleta) return;
    setCampaignDrafts((drafts) => ({
      ...drafts,
      [campaign.id]:
        typeof update === "function" ? update(drafts[campaign.id] ?? emptyConfig) : update,
    }));
  }
  async function selectCreatedAgent(
    campaignId: string,
    result: CreatedProspectingAgent,
    setup: Omit<
      ProspectingAgentSetupInput,
      "request_id" | "campaign_id" | "enable_router_continuity"
    >,
    /** `false` ao só retomar o que já estava publicado: a pessoa fica onde está. */
    avisar = true,
  ) {
    setCreatedAgents((current) => [
      ...current.filter((agent) => agent.id !== result.agent.id),
      result.agent,
    ]);
    setCampaignDrafts((drafts) => ({
      ...drafts,
      [campaignId]: {
        ...(drafts[campaignId] ?? emptyConfig),
        agent_id: result.agent.id,
        channel_session_id: setup.channel_session_id,
        pipeline_id: setup.pipeline_id,
        stage_id: setup.stage_id,
        qualified_stage_id: setup.qualified_stage_id,
        instruction: setup.instruction,
        qualification: setup.qualification,
      },
    }));
    if (!avisar) return;
    await query.refetch();
    ir({ campanha: campaignId, passo: "quem" });
    setNotice(
      `${t("Agente publicado e selecionado.")} ${result.model_label}. ${t("Revise o ritmo e inicie a campanha quando estiver pronto.")}`,
    );
  }
  const candidates = data?.candidates.filter((c) => c.campaign_id === campaign?.id) ?? [];
  // `message` pode ser uma função que lê a resposta (o envelope `{ data }`): só o
  // "Completar fichas" precisa dela. Texto fixo segue igual para os outros botões.
  async function perform(body: unknown, message: string | ((resposta: unknown) => string)) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const resposta = await apiClient.post("/api/v1/prospecting", body);
      await query.refetch();
      setNotice(typeof message === "function" ? message(resposta) : message);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === "prospecting_channel_busy") {
        const quem = e.details as { campaign_id?: unknown; campaign_name?: unknown } | undefined;
        const nome = typeof quem?.campaign_name === "string" ? quem.campaign_name : null;
        const aviso = nome
          ? `${t("Este número já está em outra campanha em andamento.")} ${t("Em uso por")} "${nome}".`
          : t("Este número já está em outra campanha em andamento.");
        setError(aviso);
        if (typeof quem?.campaign_id === "string") setOcupante({ id: quem.campaign_id, aviso });
        return false;
      }
      // A recusa do AGENTE (issue #4118): `details.agent_id` é o agente que o
      // servidor leu na versão publicada, não o que está escolhido no formulário
      // agora — se a pessoa trocou o campo depois de iniciar, o link continua
      // certo. Sem `agent_id`, o aviso é só texto, como antes.
      if (e instanceof ApiError && e.code === "prospecting_agent_incompleto") {
        const aviso = e.message;
        setError(aviso);
        const agente = (e.details as { agent_id?: unknown } | undefined)?.agent_id;
        if (typeof agente === "string") setAgenteDoAviso({ id: agente, aviso });
        return false;
      }
      setError(e instanceof Error ? e.message : t("Não foi possível concluir a operação."));
      return false;
    } finally {
      setBusy(false);
    }
  }
  function abrirCampanha(id: string) {
    ir({ campanha: id });
    setNotice(null);
    // O aviso geral não pertence a uma campanha: trocar de
    // campanha limpa o que era da anterior.
    setError(null);
    // A confirmação de exclusão vale para UMA campanha: ao trocar, ela some.
    setConfirmandoExclusao(false);
    setMostrarDesmarcadas(true);
  }
  /**
   * #4359 — ARQUIVAR/ DESARQUIVAR. Sem confirmação e sem apagar nada: é um clique
   * reversível, então o aviso basta. A frase diz o que aconteceu com o que a pessoa
   * já construiu — "arquivada" sozinho daria a impressão de exclusão, que é
   * justamente o que este gesto não é.
   */
  async function alternarArquivamento(c: Campaign) {
    const arquivada = arquivadaEm(c.config) !== null;
    return perform(
      { action: arquivada ? "desarquivar" : "arquivar", id: c.id },
      arquivada
        ? t("Campanha de volta à lista. Nada do que ela criou mudou.")
        : t("Campanha arquivada. Negócios, conversas e custo continuam lá."),
    );
  }
  const update = <K extends keyof CampaignConfig>(field: K, value: CampaignConfig[K]) =>
    setConfig((c) => ({ ...c, [field]: value }));
  function alternarEdicaoDoRitmo(c: Campaign) {
    if (!c.config) return;
    const { daily_limit, interval_minutes } = c.config;
    setRitmo((atual) =>
      atual?.campaignId === c.id ? null : { campaignId: c.id, daily_limit, interval_minutes },
    );
  }
  const ritmoValido =
    !!ritmo &&
    Number.isInteger(ritmo.daily_limit) &&
    ritmo.daily_limit >= 1 &&
    ritmo.daily_limit <= 50 &&
    Number.isInteger(ritmo.interval_minutes) &&
    ritmo.interval_minutes >= 5 &&
    ritmo.interval_minutes <= 1440;
  async function salvarRitmo() {
    if (!ritmo || !ritmoValido) return;
    const salvou = await perform(
      {
        action: "adjust_pace",
        id: ritmo.campaignId,
        daily_limit: ritmo.daily_limit,
        interval_minutes: ritmo.interval_minutes,
      },
      t("Ritmo atualizado. A campanha continua pausada."),
    );
    if (salvou) setRitmo(null);
  }
  function alternarEdicaoDaInstrucao(c: Campaign) {
    if (!c.config) return;
    setBriefing((atual) =>
      atual?.campaignId === c.id
        ? null
        : {
            campaignId: c.id,
            instruction: c.config?.instruction ?? "",
            qualification: c.config?.qualification ?? "",
            ofertas: c.config?.ofertas ?? ["site"],
            usar_ficha_digital: c.config?.usar_ficha_digital !== false,
            fonte_da_abordagem: c.config?.fonte_da_abordagem ?? "estrategia",
            fonte_gravada: c.config?.fonte_da_abordagem ?? "estrategia",
            motivo_do_contato: c.config?.motivo_do_contato ?? "",
            motivo_gravado: c.config?.motivo_do_contato ?? "",
          },
    );
  }
  // O mesmo piso do `start` — o servidor recusa abaixo disso, e a tela não deve
  // deixar a pessoa descobrir isso por um 422 depois de digitar.
  const briefingValido =
    !!briefing &&
    briefing.instruction.trim().length >= TAMANHO_MINIMO_DO_BRIEFING &&
    briefing.instruction.trim().length <= TAMANHO_MAXIMO_DO_BRIEFING &&
    briefing.qualification.trim().length >= TAMANHO_MINIMO_DO_BRIEFING &&
    briefing.qualification.trim().length <= TAMANHO_MAXIMO_DO_BRIEFING &&
    briefing.ofertas.length >= 1;
  async function salvarBriefing() {
    if (!briefing || !briefingValido) return;
    const salvou = await perform(
      {
        action: "edit_briefing",
        id: briefing.campaignId,
        instruction: briefing.instruction.trim(),
        qualification: briefing.qualification.trim(),
        ofertas: briefing.ofertas,
        usar_ficha_digital: briefing.usar_ficha_digital,
        // A fonte só vai quando muda: o servidor só a grava (e a audita) quando ela
        // vem no pedido, e salvar o texto não deve registrar uma troca que não houve.
        ...(briefing.fonte_da_abordagem !== briefing.fonte_gravada
          ? { fonte_da_abordagem: briefing.fonte_da_abordagem }
          : {}),
        ...(briefing.motivo_do_contato !== briefing.motivo_gravado
          ? { motivo_do_contato: briefing.motivo_do_contato || "nenhum" }
          : {}),
      },
      t("Instrução e critérios atualizados. A campanha continua pausada."),
    );
    if (salvou) setBriefing(null);
  }
  async function moverLista(campaignId: string) {
    if (moverAttempt.current?.campaignId !== campaignId)
      moverAttempt.current = { campaignId, id: randomId() };
    const destino: { id: string | null } = { id: null };
    const moveu = await perform(
      { action: "move_list", id: campaignId, request_id: moverAttempt.current.id },
      (resposta) => {
        const r = (resposta as { data: { campaign_id: string; moved: number } }).data;
        destino.id = r.campaign_id;
        return `${t("Lista levada para uma campanha nova:")} ${r.moved} ${t("empresas. Escolha a conexão e o agente nela.")}`;
      },
    );
    if (moveu) {
      moverAttempt.current = null;
      setConfirmandoMover(null);
      if (destino.id) ir({ campanha: destino.id, passo: "empresas" });
    }
  }
  // #4359, item 2: a planilha nova entra na campanha que já existe, PAUSADA.
  // A triagem e a escrita são do servidor (`/api/v1/prospecting/adicionar`); a
  // tela só manda o arquivo e a campanha de destino.
  async function adicionarEmpresas(campaignId: string) {
    if (!arquivoAdicionar) {
      setError(t("Escolha o arquivo da planilha."));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setReciboAdicionar(null);
    try {
      const form = new FormData();
      form.set("campanha_id", campaignId);
      form.set("file", arquivoAdicionar);
      const res = await fetch("/api/v1/prospecting/adicionar", {
        method: "POST",
        body: form,
        credentials: "same-origin",
      });
      const corpo = (await res.json().catch(() => null)) as {
        data?: { campaign_id: string; inseridos: number; total_recusadas: number };
        error?: { message?: string };
      } | null;
      if (!res.ok || !corpo?.data) {
        setError(corpo?.error?.message ?? t("Não foi possível adicionar as empresas."));
        return;
      }
      const r = corpo.data;
      // Sem empresa nova não há o que pôr na fila: o recibo não pede o Retomar.
      setReciboAdicionar({
        campaignId,
        texto: `${r.inseridos} ${t("empresas entraram nesta campanha.")}${
          r.total_recusadas > 0 ? ` ${r.total_recusadas} ${t("ficaram de fora.")}` : ""
        }${r.inseridos > 0 ? ` ${t("Retome a campanha para que elas entrem na fila.")}` : ""}`,
      });
      setArquivoAdicionar(null);
      setAdicionando(null);
      await query.refetch();
    } catch {
      setError(t("Não foi possível adicionar as empresas."));
    } finally {
      setBusy(false);
    }
  }
  // Ofertas e nicho da campanha para a estratégia (spec 24). Default = site.
  const ofertasDaCampanha: OfertaDaCampanha[] = campaign?.config?.ofertas ?? ["site"];
  const nichoDaCampanha = campaign?.search?.niche ?? "";
  function scoreMedio(): string {
    const valores = candidates.flatMap((c) => {
      const site = siteEfetivo(c.data, agora);
      return site
        ? [
            pontuarCandidato(
              c.data.rating,
              c.data.reviews,
              site.classe,
              ofertasDaCampanha[0] ?? "site",
              site.provisorio ?? false,
            ).valor,
          ]
        : [];
    });
    if (valores.length === 0) return "";
    return String(Math.round(valores.reduce((a, b) => a + b, 0) / valores.length));
  }
  async function reanalisarSite(candidateId: string) {
    if (!campaign) return;
    await perform(
      { action: "reanalisar_site", id: campaign.id, candidate_ids: [candidateId] },
      t("Site reanalisado."),
    );
  }
  async function preverAbordagem(candidateId: string): Promise<PreviaDaAbordagem | null> {
    if (!campaign) return null;
    setBusy(true);
    try {
      const res = await apiClient.post<{ data: PreviaDaAbordagem }>("/api/v1/prospecting", {
        action: "prever_abordagem",
        id: campaign.id,
        candidate_id: candidateId,
        // Só com a aprovação ligada a prévia é gerada com a configuração do
        // formulário (é ela que a pessoa vai aprovar). Desligada, o pedido é o
        // de sempre: a configuração gravada, ou o agente padrão da organização.
        ...(config.exigir_aprovacao_da_previa ? { config } : {}),
      });
      return res.data;
    } finally {
      // A2: o erro SOBE para o modal (`_auditoria-site`) — a falha da prévia não
      // é aviso da página, e virava aviso preso quando o operador trocava de
      // campanha.
      setBusy(false);
    }
  }
  async function aprovarPrevia(candidateId: string, configAprovada: CampaignConfig): Promise<boolean> {
    if (!campaign) return false;
    return perform(
      { action: "aprovar_previa", id: campaign.id, candidate_id: candidateId, config: configAprovada },
      t("Prévia aprovada. A campanha só fará o primeiro contato após esta aprovação."),
    );
  }
  const buscaConcluida = !!campaign && campaign.search_status === "succeeded";
  const noRascunho = buscaConcluida && campaign?.status === "draft";
  // Depois de iniciada, a fila só se mexe com a campanha PAUSADA: o envio não está no meio
  // de uma abordagem. Quem já foi abordado, falhou ou está sendo preparado não muda.
  const naFilaPausada = buscaConcluida && campaign?.status === "paused";
  const canSelect = noRascunho || naFilaPausada;
  const criaSoNoEnvio = campaign?.config?.funnel_entry === "on_send";
  /** Linha que a caixa pode alterar agora. Espelha as regras do servidor (`selecionarNaFila`). */
  const marcavel = (c: Candidate) => {
    // Sem WhatsApp (`lib/prospecting/whatsapp.ts`): quem tirou foi o produto, não o
    // operador — a caixa não a devolve, e o servidor a recusaria ao iniciar.
    if (c.data.whatsapp?.existe === false) return false;
    if (noRascunho) return true;
    if (c.status === "queued") return true;
    return (
      c.status === "skipped" &&
      c.selected === false &&
      c.error === RAZAO_NAO_SELECIONADA &&
      (criaSoNoEnvio || !!c.conversation_id)
    );
  };
  const elegiveis = canSelect ? candidates.filter(marcavel) : [];
  const allSelected = elegiveis.length > 0 && elegiveis.every((c) => c.selected !== false);
  // Critério do #2048, medido sobre as linhas que a caixa pode alterar agora, não a fila inteira.
  const noneSelected = elegiveis.every((c) => c.selected === false);
  const desmarcadas = candidates.filter((c) => c.selected === false);
  /** Quantas empresas MARCADAS ainda esperam a auditoria (botão "Verificar agora").
   * Só conta quem PRECISA DE REDE: quem não tem site já tem veredito derivado
   * (`siteEfetivo`), não há o que buscar, e contá-lo dava um número que nunca
   * zerava. Desmarcada não entra: ela não vai ser abordada, e a auditoria existe
   * para decidir quem abordar. */
  const pendentesDeSite = candidates.filter(
    (c) => c.selected !== false && precisaDeRede(c.data, agora),
  ).length;
  // O andamento do preparo automático, só sobre as marcadas (a desmarcada não será
  // abordada, então não entra em nenhuma das duas contas). Mesmas funções puras
  // que o servidor e o recarregamento usam.
  const temAgenteNaCampanha = !!campaign && campanhaGeraPrevia(campaign, data?.previa_padrao === true);
  const podeGerarPreviaAMao = !!campaign && campanhaPodeGerarPrevia(campaign, data?.previa_padrao === true);
  const marcadas = candidates.filter((c) => c.selected !== false);
  const fonteDaCampanha: FonteDaAbordagem = config.fonte_da_abordagem ?? "estrategia";
  // A MESMA regra de `exigirAprovacaoAntesDoPrimeiroContato`: só conta com a
  // opção da campanha ligada.
  const aprovacoes = esperandoAprovacao(candidates, config);
  const aprovacoesPendentes = aprovacoes.length;
  const opcoes = opcoesDoPreparo(campaign?.search);
  const sitesVerificados = marcadas.length - pendentesDeSite;
  // WhatsApp (`lib/prospecting/whatsapp.ts`): sobre TODAS as que têm telefone — quem não
  // tem WhatsApp sai da seleção, e é justamente ela que a conta precisa mostrar. Só
  // aparece com algum veredito: sem conexão capaz, ou com o módulo `conferir_whatsapp`
  // desligado (o padrão), "0 de N" ficaria parado para sempre.
  const comTelefone = candidates.filter((c) => !!c.data.phone);
  const whatsappVerificados = comTelefone.filter((c) => c.data.whatsapp != null).length;
  const semWhatsapp = comTelefone.filter((c) => c.data.whatsapp?.existe === false).length;
  const previasProntas = marcadas.filter((c) => previaValida(c.data, fonteDaCampanha)).length;
  /**
   * O que o botão "Excluir desmarcadas" realmente apaga. Espelha o `where` do servidor: sem
   * negócio nem conversa (o que já virou registro do CRM não é daqui) e só o que o operador
   * tirou. Numa campanha que criou o contato ao iniciar, toda desmarcada da fila já tem
   * conversa — e o botão não aparece, em vez de dizer "excluído" sem ter excluído nada.
   * (A linha-tomba de LGPD tem `error` nulo, então também fica de fora.)
   */
  const descartaveis = desmarcadas.filter(
    (c) =>
      !c.conversation_id &&
      !c.lead_id &&
      (c.status === "new" || (c.status === "skipped" && c.error === RAZAO_NAO_SELECIONADA)),
  );
  const antesDosFiltros =
    canSelect && !mostrarDesmarcadas ? candidates.filter((c) => c.selected !== false) : candidates;
  const procurado = semAcento(procura);
  const porGrupo = lugar.passo === "empresas" || campaign?.status === "draft" ? "todas" : grupo;
  const visiveis = filtrarCandidatos(antesDosFiltros, filtros).filter(
    (c) =>
      noGrupo(c, porGrupo) &&
      ( !procurado || semAcento(`${c.data.name} ${c.data.category ?? ""} ${c.data.address ?? ""}`).includes(procurado)),
  );
  /** Alguma linha está escondida da vista por filtro ou busca. */
  const recortada = filtros.size > 0 || !!procurado;
  const contagemDosFiltros = contagemPorFiltro(antesDosFiltros);
  // Com filtro ligado, "marcar todas" age sobre o que está NA VISTA: quem filtra
  // "tem WhatsApp" e marca todas quer abordar essas, não as escondidas.
  const elegiveisNaVista = canSelect ? visiveis.filter(marcavel) : [];
  const todasNaVistaMarcadas =
    elegiveisNaVista.length > 0 && elegiveisNaVista.every((c) => c.selected !== false);
  // Os botões da campanha aparecem sempre, como no protótipo, e só ficam
  // ativos quando a ação vale (antes eles sumiam conforme a situação).
  const campanhaArquivada = !!campaign && arquivadaEm(campaign.config) !== null;
  // #4847: a campanha que a JANELA pausou continua pausável pela pessoa.
  const podePausar =
    !busy &&
    !!campaign &&
    !!configCompleta &&
    (campaign.status === "running" ||
      (campaign.status === "paused" && campaign.pausada_pela_janela === true));
  // #4359: campanha arquivada NÃO retoma por aqui — ficaria invisível e enviando.
  const podeRetomar =
    !busy &&
    !!campaign &&
    !!configCompleta &&
    campaign.status === "paused" &&
    !campanhaArquivada &&
    aprovacoesPendentes === 0;
  // Ritmo e oferta só mudam com a campanha pausada (`adjust_pace`, `edit_briefing`).
  const podeMudar = !busy && !!campaign && campaign.status === "paused" && !!configCompleta;
  const podeAdicionar = podeMudar && !campanhaArquivada;
  const podeLevar =
    !busy && !!campaign && !!configCompleta && ["paused", "completed"].includes(campaign.status);
  async function pausar() {
    if (!campaign) return false;
    return perform({ action: "pause", id: campaign.id }, t("Novas abordagens pausadas."));
  }
  async function retomar() {
    if (!campaign) return false;
    return perform({ action: "resume", id: campaign.id }, t("Campanha retomada."));
  }
  // Trocar de campanha ou de recorte volta à página 1; a lista que encolhe
  // (uma desmarcada sumiu) cai na última página que ainda existe.
  const chaveDaLista = `${campaign?.id ?? ""}|${procurado}|${porGrupo}|${mostrarDesmarcadas}|${tamanhoDaLista}|${[...filtros].sort().join(",")}`;
  const [chaveDaListaVista, setChaveDaListaVista] = useState(chaveDaLista);
  if (chaveDaListaVista !== chaveDaLista) {
    setChaveDaListaVista(chaveDaLista);
    setPaginaDaLista(1);
  }
  const paginasDaLista = Math.max(1, Math.ceil(visiveis.length / tamanhoDaLista));
  const paginaVistaDaLista = Math.min(paginaDaLista, paginasDaLista);
  const visiveisDaPagina = visiveis.slice(
    (paginaVistaDaLista - 1) * tamanhoDaLista,
    paginaVistaDaLista * tamanhoDaLista,
  );
  async function setSelection(candidateIds: string[], selected: boolean) {
    if (!campaign) return false;
    return perform(
      {
        action: noRascunho ? "select" : "select_in_queue",
        id: campaign.id,
        candidate_ids: candidateIds,
        selected,
      },
      t("Seleção da fila atualizada."),
    );
  }
  async function excluirDesmarcadas() {
    if (!campaign) return;
    const excluiu = await perform(
      { action: "discard_unselected", id: campaign.id },
      t("Empresas desmarcadas excluídas."),
    );
    if (excluiu) setConfirmandoExclusao(false);
  }
  /** Começa a campanha com tudo o que foi escolhido nos quatro passos. */
  async function comecar() {
    if (!campaign) return false;
    return perform({ action: "start", id: campaign.id, config }, (resposta) => {
        // Entrou pausada esperando a janela (#4830, saída 2):
        // o aviso é o mesmo motivo do cartão, não a promessa
        // de abordagem em um minuto.
        const motivo = (resposta as { data?: { motivo?: unknown } }).data?.motivo;
        // Uma chave literal por ramo: `t(motivo)` não teria espanhol
        // conferido (cerca i18n-espanhol-cobre-a-tela). As frases são
        // MOTIVO_DA_PAUSA_PELA_JANELA e MOTIVO_DA_ESPERA_PELO_NUMERO de
        // lib/prospecting/janela-da-campanha.ts, que não pode vir para o
        // navegador (puxa o código do canal).
        if (motivo === "Fora do horário da campanha. Ela volta sozinha na próxima abertura.") {
          return t("Fora do horário da campanha. Ela volta sozinha na próxima abertura.");
        }
        if (
          motivo ===
          "O horário da campanha abriu, mas o número está com outra campanha em andamento. Ela retoma sozinha quando o número ficar livre."
        ) {
          return t(
            "O horário da campanha abriu, mas o número está com outra campanha em andamento. Ela retoma sozinha quando o número ficar livre.",
          );
        }
        // Motivo que esta tela não conhece: mostra o texto do servidor,
        // nunca a promessa de abordagem em um minuto.
        return typeof motivo === "string"
          ? motivo
          : t("Campanha iniciada. A primeira abordagem será preparada após um minuto.");
    });
  }
  return {
    data,
    query,
    agora,
    busy,
    setBusy,
    error,
    setError,
    notice,
    setNotice,
    ocupante,
    agenteDoAviso,
    lugar,
    ir,
    refetch,
    planilha,
    perform,
    ordenar,
    setOrdenar,
    campaign,
    ativas,
    arquivadas,
    config,
    configCompleta,
    setConfig,
    update,
    funil,
    agents,
    channels: data?.channels ?? [],
    stages: data?.stages ?? [],
    selectCreatedAgent,
    textoDasEtiquetas,
    setTagsDigitadas,
    etiquetasComProblema,
    problemaDoTextoDaSaida,
    janelaInvalida,
    personalizacaoInicial,
    candidates,
    marcadas,
    desmarcadas,
    descartaveis,
    marcavel,
    elegiveis,
    allSelected,
    noneSelected,
    elegiveisNaVista,
    todasNaVistaMarcadas,
    recortada,
    canSelect,
    noRascunho,
    naFilaPausada,
    criaSoNoEnvio,
    mostrarDesmarcadas,
    setMostrarDesmarcadas,
    confirmandoExclusao,
    setConfirmandoExclusao,
    excluirDesmarcadas,
    setSelection,
    grupo,
    setGrupo,
    depoisDePausar,
    setDepoisDePausar,
    procura,
    setProcura,
    filtros,
    setFiltros,
    antesDosFiltros,
    contagemDosFiltros,
    visiveis,
    visiveisDaPagina,
    paginacao: {
      pagina: paginaVistaDaLista,
      totalDePaginas: paginasDaLista,
      total: visiveis.length,
      tamanho: tamanhoDaLista,
      onPagina: setPaginaDaLista,
      onTamanho: setTamanhoDaLista,
    },
    pendentesDeSite,
    sitesVerificados,
    comTelefone,
    whatsappVerificados,
    semWhatsapp,
    previasProntas,
    opcoes,
    temAgenteNaCampanha,
    podeGerarPreviaAMao,
    fonteDaCampanha,
    ofertasDaCampanha,
    nichoDaCampanha,
    scoreMedio,
    reanalisarSite,
    preverAbordagem,
    aprovarPrevia,
    aprovacoes,
    aprovacoesPendentes,
    campanhaArquivada,
    podePausar,
    podeRetomar,
    podeMudar,
    podeAdicionar,
    podeLevar,
    pausar,
    retomar,
    comecar,
    abrirCampanha,
    alternarArquivamento,
    confirmando,
    setConfirmando,
    arquivando,
    setArquivando,
    buscaInicial,
    setBuscaInicial,
    ritmo,
    setRitmo,
    ritmoValido,
    alternarEdicaoDoRitmo,
    salvarRitmo,
    briefing,
    setBriefing,
    briefingValido,
    alternarEdicaoDaInstrucao,
    salvarBriefing,
    adicionando,
    setAdicionando,
    arquivoAdicionar,
    setArquivoAdicionar,
    adicionarEmpresas,
    reciboAdicionar,
    confirmandoMover,
    setConfirmandoMover,
    moverLista,
    baixarAberto,
    setBaixarAberto,
  };
}
export type Prospeccao = ReturnType<typeof useProspeccao>;

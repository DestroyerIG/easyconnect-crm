"use client";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useT } from "@/hooks/i18n/useT";
import type { InfiniteData, UseInfiniteQueryResult } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDepoisDeMontar } from "@/hooks/ui/useDepoisDeMontar";
import { useConversasComMencao } from "@/hooks/inbox/useConversasComMencao";
import { desmarcarConversaMencionada } from "@/lib/notifications/mencao-na-lista";

import { useAutomaticoAtivo } from "@/hooks/ai/useAutomaticoAtivo";

import { cn } from "@/lib/utils";

import { ConversationListItem } from "./ConversationListItem";
import { agruparConversas, GRUPOS_DA_LISTA, type GrupoDaLista } from "@/lib/inbox/grupos-da-lista";
import { Chip, ehForaDoDiaADia, type InboxTab } from "./InboxFilters";
import { VazioDaAba } from "./VazioDaAba";
import { EmptyInbox } from "@/components/empty";
import { EmptyPorFiltro } from "./EmptyPorFiltro";
import { filtrosAuxiliaresAtivos } from "@/lib/inbox/filtros-ativos";
import { textoDaFalhaDaLista } from "@/lib/inbox/falha-da-lista";
import type {
  ConversationsFilters,
  ConversationWithContact,
} from "@/hooks/inbox/useConversationsRealtime";

const CLASSE_DO_TITULO =
  "flex min-h-8 items-center justify-between gap-3 px-4 pt-3 pb-1.5 font-display text-[17px] leading-tight font-semibold text-text";
const CLASSE_DO_LINK =
  "min-h-8 rounded-sm font-sans text-[14.5px] font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11";

/** O nome e a explicação de cada recorte, no topo da lista. */
const TITULOS: Record<Exclude<InboxTab, "all">, { nome: string; explica: string }> = {
  unassigned: {
    nome: "Na fila",
    explica: "Precisam de uma pessoa e ninguém assumiu ainda. Quem espera há mais tempo vem primeiro.",
  },
  ai: { nome: "Com a IA", explica: "A IA está respondendo agora. Você pode assumir quando quiser." },
  equipe: { nome: "Equipe", explica: "Um colega já é o responsável." },
  mine: { nome: "Minhas", explica: "Atribuídas a você." },
  closed: { nome: "Fechadas", explica: "Atendimento encerrado. A conversa continua guardada." },
  archived: {
    nome: "Arquivadas",
    explica: "Saíram do trabalho do dia, mas nada foi apagado. Você pode reabrir.",
  },
  pessoal: {
    nome: "Pessoal",
    explica: "Contatos que você marcou como pessoais. Ficam fora do atendimento e só você vê.",
  },
};

interface ListResponse {
  data: ConversationWithContact[];
  meta?: { cursor?: string | null; has_more?: boolean };
}

interface Props {
  /** Query já montada no pai — evita duplicar subscription Realtime + refetch. */
  listQuery: Pick<UseInfiniteQueryResult<InfiniteData<ListResponse>, Error>,
    "data" | "error" | "fetchNextPage" | "hasNextPage" | "isError" | "isFetchingNextPage" | "isPending" | "refetch">;
  /**
   * O bloco CONTATOS da busca (#6569): conversas cujo contato casou pelo nome ou
   * telefone, desenhadas ANTES de `listQuery`, que com busca traz só o que casou
   * pelo texto das mensagens. Ausente = a lista de sempre, num bloco só.
   */
  contatosDaBusca?: Pick<UseInfiniteQueryResult<InfiniteData<ListResponse>, Error>,
    "data" | "fetchNextPage" | "hasNextPage" | "isFetchingNextPage" | "isPending">;
  filters: ConversationsFilters;
  /**
   * O instante da tela (#6512). Vem do layout, que começa no relógio do
   * servidor e só depois de hidratar passa ao do navegador — assim
   * "Aguardando há…" e a hora do canto não divergem do HTML. Ausente = linha
   * isolada em teste, cai no relógio local.
   */
  agora?: Date;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Desliga os filtros auxiliares. Sem ele, o vazio por filtro nao oferece o botao. */
  onLimparFiltros?: () => void;
  /** Notifies parent when the visible list changes (used by keyboard nav). */
  onVisibleChange?: (ids: string[]) => void;
  /**
   * Seleção múltipla (#2484, F1). Quando `onAlternarSelecao` vem, cada linha
   * ganha a caixa de marcação e a lista oferece o "selecionar todas" — sem
   * ela, a lista é exatamente a que era.
   */
  selecionados?: Set<string>;
  onAlternarSelecao?: (id: string) => void;
  onSelecionarTodosVisiveis?: () => void;
  /**
   * Entrar no modo seleção por TOQUE LONGO no cartão (#5589). O gesto mora na
   * linha; a decisão de marcar mora no layout, que é quem conhece a seleção.
   * Ausente (computador ou sem permissão de lote) = a linha não reage ao toque.
   */
  onToqueLongoSelecao?: (id: string) => void;
  /**
   * A aba aberta: decide o vazio do protótipo ("Ninguém esperando na fila",
   * "Nada em Arquivadas"…). Sem ela, o vazio genérico de antes.
   */
  aba?: InboxTab;
  /** Trocar de recorte pelos títulos da lista ("Ver todas", "Voltar às abertas"). */
  onAba?: (aba: InboxTab) => void;
  /**
   * Quantas há em cada grupo. A lista vem em páginas: quando o grupo tem mais do
   * que o carregado, o título oferece "Ver todas" em vez de fingir que acabou.
   */
  contagens?: Partial<Record<GrupoDaLista, number>>;
  podeAgirNaLinha?: (id: string) => boolean;
  /** Botão direito na linha. Ver `ConversationListItem`. */
  onMarcarLeitura?: (id: string, naoLida: boolean) => void;
  /**
   * O modo "Selecionar várias" do cabeçalho (protótipo `data-inbox-select`):
   * ligado, as caixas de todos os cartões ficam à vista mesmo sem nenhuma
   * marcada — o mesmo efeito de uma seleção em curso.
   */
  modoSelecao?: boolean;
  /** Quem olha a lista: a pílula da linha diz "Com você" nas conversas dele. */
  idDeQuemOlha?: string | null;
  /**
   * Deslizar a linha no celular (protótipo `mobile-novo`): Assumir, Lida e
   * Arquivar. Ausente = a linha não desliza.
   */
  /** A ordem do grupo "Na fila". */
  ordemDaFila?: "espera" | "recentes";
  onAcaoDoDeslize?: (id: string, acao: "assumir" | "lida" | "arquivar") => void;
}

export function ConversationList({
  listQuery: q,
  contatosDaBusca,
  filters,
  agora,
  selectedId,
  onSelect,
  onVisibleChange,
  onLimparFiltros,
  selecionados,
  onAlternarSelecao,
  onSelecionarTodosVisiveis,
  onToqueLongoSelecao,
  aba,
  onAba,
  contagens,
  podeAgirNaLinha,
  onMarcarLeitura,
  modoSelecao = false,
  ordemDaFila = "espera",
  idDeQuemOlha = null,
  onAcaoDoDeslize,
}: Props) {
  const t = useT();
  // #6512: a resposta da lista pode chegar DURANTE a hidratação (instalação
  // nova responde vazio quase imediatamente). O render do cliente então não
  // pode escolher entre esqueleto e lista/vazio lendo o cache: o HTML do
  // servidor saiu com esqueleto, e essa diferença de NÓ vira React #418. Até
  // montar, a lista mostra o mesmo esqueleto do servidor; depois monta e a
  // resposta aparece — o mesmo remédio do #3736 (`useDepoisDeMontar`).
  const montado = useDepoisDeMontar();
  /**
   * As conversas com menção pendente (#2372).
   *
   * Uma assinatura só para a lista inteira (não um hook por linha): a marca
   * nasce do listener de notas do AppShell e vale para todas as linhas. Abrir a
   * conversa é o que a CONSOME — por isso o clique passa por `abrirConversa`.
   */
  const mencionadas = useConversasComMencao();
  const abrirConversa = useCallback(
    (id: string) => {
      desmarcarConversaMencionada(id);
      onSelect(id);
    },
    [onSelect],
  );
  // Uma leitura por lista, compartilhada por todas as linhas (react-query dedupa
  // com o cabeçalho, que faz a mesma pergunta).
  const automaticoDaOrg = useAutomaticoAtivo();

  // Sem filtro de cliente: TODO filtro é parâmetro do schema e roda no banco.
  // `clientFilter` era o mecanismo que permitia um filtro existir fora do contrato
  // — e foi por ele que "Não lidos" virou ilha, fora da cerca que vigia os demais.
  const daLista = useMemo(
    () => (q.data?.pages.flatMap((p) => p.data) ?? []) as ConversationWithContact[],
    [q.data],
  );
  /**
   * A BUSCA EM DOIS BLOCOS (#6569): primeiro quem casou pelo CONTATO, depois
   * quem casou pelo TEXTO. A rota já exclui do segundo o contato do primeiro; o
   * filtro aqui cobre a corrida entre as duas leituras (uma conversa que trocou
   * de bloco entre uma resposta e outra) para a mesma linha nunca aparecer duas
   * vezes.
   */
  const contatos = useMemo(
    () => (contatosDaBusca?.data?.pages.flatMap((p) => p.data) ?? []) as ConversationWithContact[],
    [contatosDaBusca?.data],
  );
  const mensagens = useMemo(() => {
    if (contatos.length === 0) return daLista;
    const jaNosContatos = new Set(contatos.map((c) => c.id));
    return daLista.filter((c) => !jaNosContatos.has(c.id));
  }, [contatos, daLista]);
  const emBlocos = Boolean(contatosDaBusca);

  // "Equipe" pode ser vista por colega. O nome escolhido vale só para o recorte.
  const [quem, setQuem] = useState<string | null>(null);
  const nomes = useMemo(
    () =>
      aba === "equipe"
        ? [...new Set(mensagens.map((c) => c.assigned_to_user_name?.trim()).filter((n): n is string => !!n))].sort(
            (a, b) => a.localeCompare(b),
          )
        : [],
    [aba, mensagens],
  );
  const quemVale = quem !== null && nomes.includes(quem) ? quem : null;

  /** As abertas, nos mesmos quatro grupos da fita. Com busca, a ordem é a da busca. */
  const grupos = useMemo(
    () =>
      aba === "all" && !emBlocos
        ? agruparConversas(mensagens, idDeQuemOlha, automaticoDaOrg.data, ordemDaFila)
        : null,
    [aba, emBlocos, mensagens, idDeQuemOlha, automaticoDaOrg.data, ordemDaFila],
  );
  const corridas = useMemo(
    () =>
      grupos
        ? GRUPOS_DA_LISTA.flatMap((g) => grupos[g])
        : quemVale
          ? mensagens.filter((c) => c.assigned_to_user_name?.trim() === quemVale)
          : mensagens,
    [grupos, mensagens, quemVale],
  );
  /** O que está na tela, na ordem da tela: navegação, seleção e vazio leem isto. */
  const items = useMemo(() => [...contatos, ...corridas], [contatos, corridas]);

  // Notify parent of currently-visible IDs (for j/k nav). Must use effect
  // (not render-time call) — invoking onVisibleChange during render triggers
  // setState in InboxLayout from inside ConversationList's render phase,
  // which React 19 forbids.

  useEffect(() => {
    if (onVisibleChange) onVisibleChange(items.map((i) => i.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // O SKELETON É DA PRIMEIRA CARGA (#2366) — nunca do refetch.
  //
  // `isLoading` só é verdadeiro sem dado nenhum na tela: o refetch em voo
  // mantém a resposta anterior, e a troca de chave (quando o automatico-ativo
  // responde) herda a lista anterior pelo `placeholderData` do hook — só essa
  // troca: aba ou busca nova é outra lista, e volta ao skeleton. `items.length === 0` declara a regra em palavras — o preço de
  // reconstruí-la aqui é o defeito inteiro desta issue.
  //
  // `isPending`, e não `isLoading` (#2365): a consulta SEGURADA da Fila — a que
  // espera o fato org-wide antes de sair, para não pedir a mesma lista duas
  // vezes — está pendente SEM estar buscando, e `isLoading` seria falso ali. A
  // diferença não é cosmética: com `isLoading`, a espera de ~200ms do fato
  // caía no vazio por AUSÊNCIA e a tela dizia "Sem conversas por aqui" — caixa
  // vazia em vez de "está vindo". `isPending` continua falso no refetch (há
  // dado), então a regra do #2366 segue de pé: sem dado é primeira carga.
  if (!montado || ((q.isPending || contatosDaBusca?.isPending) && items.length === 0)) {
    return (
      <div className="space-y-3 p-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  // O erro só fala quando NÃO HÁ O QUE PRESERVAR (#2366).
  //
  // Um refetch que falha com a lista na tela deixa a lista onde está: trocar
  // uma tela cheia por "Erro ao carregar conversas" é trocar um problema de
  // rede por uma caixa de entrada vazia — e o `queryFn` do hook já disparou o
  // toast com o motivo cru. Sem dado nenhum (primeira carga), o erro continua
  // sendo tudo o que existe para mostrar, com o botão de tentar de novo.
  //
  // E ele DIZ QUAL FOI (#4508): tempo esgotado, servidor fora, sessão caída e
  // pedido recusado pedem ações diferentes de quem está atendendo. A frase sai
  // de `textoDaFalhaDaLista`, cuja régua é a mesma da retentativa — antes daqui
  // todo mundo caía em "Erro ao carregar conversas", e o operador só descobria
  // que era timeout recarregando a página e perdendo filtro e conversa aberta.
  //
  // `items.length === 0`, e não `q.data === undefined` (#4508, segunda metade):
  // a lista que JÁ tinha respondido vazio e depois tem um refetch que falha
  // chega aqui com `data` definido e zero linhas. Com a condição antiga ela
  // caía no "Sem conversas por aqui" — a tela afirmando ausência de dados
  // quando o que houve foi falha de leitura, que é a confusão que a issue pede
  // para desfazer. Sem linha na tela, o que se sabe é que a leitura falhou.
  if (q.isError && items.length === 0) {
    return (
      <div className="space-y-2 p-4 text-center text-sm text-muted-foreground" role="alert">
        <p className="text-foreground">{textoDaFalhaDaLista(q.error, t)}</p>
        {/* A frase que impede a leitura de "perdi os dados" — o banco continua
            com tudo, é a LEITURA que não voltou. */}
        <p>{t("As conversas continuam salvas. Nada foi perdido.")}</p>
        <Button
          size="sm"
          variant="outline"
          className="mt-2"
          onClick={() => q.refetch()}
        >
          {t("Tentar novamente")}
        </Button>
      </div>
    );
  }

  // Vazio por AUSENCIA: a caixa esta mesmo vazia, e o texto pode prometer que
  // mensagens vao aparecer. Este e o unico caso que ainda sai por `return`
  // precoce, porque aqui nao ha pagina seguinte a alcancar.
  const filtrosAtivos = filtrosAuxiliaresAtivos(filters);
  const titulo =
    aba && aba !== "all" ? (
      <div data-testid="titulo-do-recorte">
        <h2 className={CLASSE_DO_TITULO}>
          {t(TITULOS[aba].nome)}
          {onAba && (
            <button type="button" className={CLASSE_DO_LINK} onClick={() => onAba("all")}>
              {ehForaDoDiaADia(aba) ? t("Voltar às abertas") : t("Ver todas")}
            </button>
          )}
        </h2>
        <p className="px-4 pb-2.5 text-[14.5px] leading-[1.4] text-text-muted">{t(TITULOS[aba].explica)}</p>
        {nomes.length > 1 && (
          <div role="group" aria-label={t("Responsável")} className="flex flex-wrap gap-1.5 px-3.5 pb-2.5">
            <Chip ligado={quemVale === null} onClick={() => setQuem(null)}>
              {t("Todos")}
            </Chip>
            {nomes.map((nome) => (
              <Chip key={nome} ligado={quemVale === nome} onClick={() => setQuem(nome)}>
                {nome}
              </Chip>
            ))}
          </div>
        )}
      </div>
    ) : null;

  if (items.length === 0 && filtrosAtivos.length === 0) {
    return (
      <div className={cn(aba ? "h-full overflow-y-auto" : "flex h-full items-center justify-center p-6")}>
        {titulo}
        {aba ? <VazioDaAba aba={aba} /> : <EmptyInbox />}
      </div>
    );
  }

  const linha = (c: ConversationWithContact) => {
    // Uma linha que a pessoa não pode mais agir fica na tela sem prévia e sem
    // gestos até a lista se atualizar.
    const podeAgir = podeAgirNaLinha?.(c.id) ?? true;
    return (
      <ConversationListItem
        key={c.id}
        conversation={c}
        agora={agora}
        ocultarPrevia={!podeAgir}
        isSelected={c.id === selectedId}
        onSelect={abrirConversa}
        mencionado={mencionadas.has(c.id)}
        termoDaBusca={filters.search ?? ""}
        automaticoDaOrg={automaticoDaOrg.data}
        selecionado={selecionados?.has(c.id)}
        onAlternarSelecao={podeAgir ? onAlternarSelecao : undefined}
        onMarcarLeitura={podeAgir ? onMarcarLeitura : undefined}
        onToqueLongo={podeAgir ? onToqueLongoSelecao : undefined}
        emModoSelecao={modoSelecao || (!!selecionados && selecionados.size > 0)}
        idDeQuemOlha={idDeQuemOlha}
        acoesDoDeslize={
          podeAgir && onAcaoDoDeslize
            ? {
                assumir:
                  c.assigned_to_user_id && c.assigned_to_user_id === idDeQuemOlha
                    ? undefined
                    : () => onAcaoDoDeslize(c.id, "assumir"),
                lida: () => onAcaoDoDeslize(c.id, "lida"),
                arquivar: () => onAcaoDoDeslize(c.id, "arquivar"),
              }
            : undefined
        }
      />
    );
  };

  return (
    <div className="flex h-full flex-col">
      {/*
        A LISTA QUE JÁ CARREGOU NÃO SOME — E NÃO FICA CALADA (#4508).

        Medido na `origin/main` antes deste conserto: lista carregada, o
        refetch falha com a conexão caída e as linhas continuam na tela (certo),
        mas a tela não diz NADA — só o toast que some em 5 s. Quem atende fica
        olhando uma lista que pode estar de minutos atrás sem saber, e a única
        pista é um aviso que já desapareceu. O aviso persistente é o que
        distingue "não consegui atualizar agora, o que está aqui é o último que
        chegou" de "não há conversas": o primeiro some quando a leitura volta, o
        segundo não existe.

        `role="status"` e não `alert` (#2366): `alert` é para o que SUBSTITUI a
        tela; este convive com a lista e não deve ser anunciado como se a tela
        tivesse virado erro. O botão repete a leitura sem recarregar a página —
        filtro, busca e conversa aberta continuam onde estão.
      */}
      {q.isError && items.length > 0 && (
        <div
          data-testid="lista-desatualizada"
          role="status"
          aria-live="polite"
          className="flex shrink-0 flex-col gap-1 border-b border-border/70 bg-surface-elevated px-3 py-2 text-xs text-text-muted"
        >
          <p className="text-foreground">{textoDaFalhaDaLista(q.error, t)}</p>
          <p>{t("Mostrando as conversas que já estavam na tela. Nada foi perdido.")}</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-1 self-start"
            onClick={() => q.refetch()}
          >
            {t("Tentar novamente")}
          </Button>
        </div>
      )}
      <div
        // `data-selecionando`: com alguma conversa marcada, as caixas de todos
        // os cartões ficam à vista (#5472, "ou no modo seleção").
        data-selecionando={
          modoSelecao || (selecionados && selecionados.size > 0) ? "" : undefined
        }
        className="group/lista flex-1 overflow-y-auto pb-4"
      >
        {titulo}
        {/* Vazio por FILTRO: fica DENTRO do return, nunca como `return` precoce —
            e por isso o bloco do `hasNextPage` abaixo continua sendo alcancado. */}
        {items.length === 0 && filtrosAtivos.length > 0 && (
          <EmptyPorFiltro filtros={filtrosAtivos} onLimpar={onLimparFiltros} />
        )}
        {/* Grupos tem uma regra que o vazio sozinho não conta: conversa de grupo
            só nasce na primeira mensagem recebida depois de o grupo ser ligado em
            Conexões › Grupos (spec: "Só entram os grupos escolhidos. O padrão é
            desligado"). A frase diz a regra, não o diagnóstico: o filtro Grupos
            soma com Fila e Busca, e a lista pode vir vazia com grupos ligados.
            Sem esta linha o operador só ouve "Nenhuma conversa com esses
            filtros" e acha o botão quebrado (issue #2103). */}
        {items.length === 0 && filters.is_group && (
          <p className="px-6 pb-6 text-center text-xs text-text-subtle">
            {t("Só entram na inbox os grupos ligados em Conexões › Grupos, e cada um aparece aqui a partir da primeira mensagem recebida depois de ligar (o histórico anterior não entra).")}
          </p>
        )}
        {/* Marca de uma vez tudo o que está na tela. Só existe no modo seleção. */}
        {onAlternarSelecao && items.length > 0 && (
          <div className="hidden px-4 pt-1 group-data-[selecionando]/lista:block">
            <button
              type="button"
              role="checkbox"
              aria-checked={selecionados ? items.every((c) => selecionados.has(c.id)) : false}
              aria-label={t("Selecionar todas as conversas visíveis")}
              data-testid="selecionar-todas-visiveis"
              onClick={onSelecionarTodosVisiveis}
              className={cn(CLASSE_DO_LINK, "ds-alvo-44-na-selecao")}
            >
              {t("Selecionar todas")}
            </button>
          </div>
        )}
        {emBlocos && contatos.length > 0 && (
          <h3 data-testid="busca-bloco-contatos" className={CLASSE_DO_TITULO}>
            {t("Contatos")}
          </h3>
        )}
        {contatos.map(linha)}
        {contatosDaBusca?.hasNextPage && (
          <div className="flex justify-center p-3">
            <Button
              size="sm"
              variant="outline"
              onClick={() => contatosDaBusca.fetchNextPage()}
              disabled={contatosDaBusca.isFetchingNextPage}
            >
              {contatosDaBusca.isFetchingNextPage ? t("Carregando…") : t("Carregar mais")}
            </Button>
          </div>
        )}
        {emBlocos && contatos.length > 0 && corridas.length > 0 && (
          <h3 data-testid="busca-bloco-mensagens" className={CLASSE_DO_TITULO}>
            {t("Mensagens")}
          </h3>
        )}
        {grupos
          ? GRUPOS_DA_LISTA.map((g) => {
              const doGrupo = grupos[g];
              const faltam = (contagens?.[g] ?? 0) > doGrupo.length;
              if (doGrupo.length === 0 && !faltam) return null;
              return (
                <Fragment key={g}>
                  <h2 className={CLASSE_DO_TITULO} data-testid={`grupo-${g}`}>
                    {t(TITULOS[g].nome)}
                    {faltam && onAba && (
                      <button type="button" className={CLASSE_DO_LINK} onClick={() => onAba(g)}>
                        {t("Ver todas")}
                      </button>
                    )}
                  </h2>
                  {doGrupo.map(linha)}
                </Fragment>
              );
            })
          : corridas.map(linha)}
        {q.hasNextPage && (
          <div className="flex justify-center p-3">
            <Button
              size="sm"
              variant="outline"
              data-testid="carregar-mais-conversas"
              onClick={() => {
                if (!q.isFetchingNextPage) void q.fetchNextPage();
              }}
              aria-disabled={q.isFetchingNextPage}
            >
              {q.isFetchingNextPage ? t("Carregando…") : t("Carregar mais conversas")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

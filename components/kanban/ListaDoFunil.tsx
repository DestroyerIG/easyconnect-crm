"use client";
import { useEffect, useMemo, useState } from "react";

import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { useUser } from "@/hooks/auth/AuthProvider";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { tonsDasEtapas } from "@/lib/kanban/tom-da-etapa";

import { PaginacaoPorCursor } from "@/components/ui/paginacao-por-cursor";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useT } from "@/hooks/i18n/useT";
import { useAbrirNegocio } from "@/hooks/kanban/useAbrirNegocio";
import { useLeadsPaginados } from "@/hooks/kanban/useLeadsPaginados";
import type { LeadFilters } from "@/lib/kanban/filters";
import {
  type FiltroForaDaLista,
  filtrosDaLista,
  filtrosForaDaLista,
  paramsDosFiltrosDaLista,
} from "@/lib/kanban/filtros-da-lista";
import { camposDoFunil, camposPorEscopo } from "@/lib/leads/campos-do-funil";
import { formatValorDoNegocio } from "@/lib/money";
import { rotuloDaRecorrencia } from "@/lib/leads/valor-recorrente";
import type { Lead } from "@/lib/types/leads";
import type { Pipeline, Stage } from "@/lib/kanban/types";


interface Props {
  pipelineId: string;
  /**
   * O funil inteiro. É de `settings.fields` que saem os `fieldDefs` que a ficha
   * do negócio usa — a MESMA ficha do quadro e do calendário.
   */
  pipeline: Pipeline;
  /** As etapas do quadro: é delas que sai o nome da etapa de cada linha. */
  stages: Stage[];
  /**
   * A escolha da barra de filtros (a mesma do quadro, lida da URL). A Lista
   * aplica na CONSULTA o que sabe (`filtrosDaLista`) e AVISA o que ainda não
   * sabe (`filtrosForaDaLista`) — #3172, fatia 2.
   */
  filtros?: LeadFilters;
  /** Os filtros prontos da lista (Meus, Atrasados, Com a IA) e a busca escrevem na mesma escolha. */
  aoFiltrar?: (filtros: LeadFilters) => void;
}

const TOM_DO_SELO: Record<string, TomDoSelo> = { ia: "ia", equipe: "equipe", fechado: "ok" };

/** Sem barra (ou barra limpa): o funil inteiro. Fora do componente para ser estável. */
const SEM_FILTRO: LeadFilters = {};

/**
 * A VISÃO LISTA DO FUNIL (#3172, fatia 1) — a terceira aba, ao lado do Quadro e
 * do Calendário. Uma linha por negócio, paginada NO BANCO.
 *
 * ─── Por que ela existe ────────────────────────────────────────────────────
 *
 * Com 100+ cards numa coluna o quadro vira uma pilha: não dá para ver de
 * relance quem está parado há dias. Uma linha por negócio cabe dez vezes mais
 * na tela — e, principalmente, a leitura é a DA PÁGINA: a rota pede `per_page`
 * linhas com `range`, e o índice `idx_crm_leads_org_pipeline_position_id`
 * (migration 0739) é o que faz o banco parar na página em vez de avaliar o
 * funil inteiro. O quadro, esse sim, lê o funil inteiro de uma vez (e cada
 * linha passa por `fn_can_view_lead`); num funil migrado com milhares de
 * negócios isso levou 19 s, até estourar o `statement_timeout` do papel
 * `authenticated`. Sem o índice, o `range` cortaria só o que VOLTA: o custo
 * continuaria sendo o do funil.
 *
 * ⚠️ OS FILTROS CHEGAM AQUI PELA CONSULTA, NUNCA EM MEMÓRIA. Filtrar uma página
 * já lida faria a lista mentir ("nenhum negócio com esta etiqueta"). O que a rota
 * ainda não sabe filtrar (etiqueta e tipo de motivo) aparece num aviso.
 */
export function ListaDoFunil({ pipelineId, pipeline: funil, stages, filtros = SEM_FILTRO, aoFiltrar }: Props) {
  const t = useT();
  const user = useUser();
  const escrita = useDataEscrita();
  const tons = useMemo(() => tonsDasEtapas(stages), [stages]);
  const [busca, setBusca] = useState(filtros.search ?? "");
  const [buscaDeFora, setBuscaDeFora] = useState(busca);
  if ((filtros.search ?? "") !== buscaDeFora) {
    setBuscaDeFora(filtros.search ?? "");
    setBusca(filtros.search ?? "");
  }
  useEffect(() => {
    if (busca === (filtros.search ?? "")) return;
    const id = setTimeout(() => aoFiltrar?.({ ...filtros, search: busca || undefined }), 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);
  const { data: members } = useAssignableMembers(true);
  const ownerNames = useMemo(
    () => new Map((members ?? []).map((m) => [m.user_id, m.full_name])),
    [members],
  );

  const daLista = useMemo(() => filtrosDaLista(filtros), [filtros]);
  const chaveDoFiltro = paramsDosFiltrosDaLista(daLista);
  const fora = filtrosForaDaLista(filtros);

  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(50);
  // FILTRO NOVO É PÁGINA 1. Na página 4 de "todos", trocar para "Responsável:
  // Ana" pediria a página 4 DELA — que pode nem existir, e a tela diria
  // "nenhum negócio" para quem tem negócio. Ajuste no render, o mesmo padrão
  // do `?visao=` da página do funil.
  const [filtroDaPagina, setFiltroDaPagina] = useState(chaveDoFiltro);
  if (chaveDoFiltro !== filtroDaPagina) {
    setFiltroDaPagina(chaveDoFiltro);
    setPagina(1);
  }
  const abrirNegocio = useAbrirNegocio();
  const { data, isLoading, error } = useLeadsPaginados(pipelineId, pagina, daLista, tamanho);

  /** O nome do filtro como a BARRA o chama — quem leu "Tag" lá reconhece aqui. */
  const nomeDoFiltro = (f: FiltroForaDaLista): string =>
    ({
      etiqueta: t("Etiqueta"),
      categoria: t("Tipo de motivo"),
    })[f];

  const leads = data?.leads ?? [];

  const campoDefs = useMemo(
    () => camposPorEscopo(camposDoFunil(funil.settings), "negocio"),
    [funil.settings],
  );

  const nomeDaEtapa = (stageId: string) => stages.find((s) => s.id === stageId)?.name ?? t("Sem etapa");

  /**
   * O valor ÚNICO da linha, na moeda do negócio (a organização é a reserva) e
   * sem centavos — a mesma régua da coluna de valor desde a fatia 1 da #3172.
   */
  const valorUnico = (l: Lead): string | null =>
    l.value_cents === null || l.value_cents === undefined
      ? null
      : formatValorDoNegocio(l.value_cents, l.currency ?? "BRL", { semCentavos: true });

  /**
   * A MENSALIDADE na MESMA célula (fatia 1 da #3602), em linha própria: a
   * coluna é estreita e "R$ 3.000 + R$ 500/mês" numa linha só empurraria a
   * tabela. Os dois valores aparecem, nunca a soma.
   */
  const recorrente = (l: Lead): string | null =>
    rotuloDaRecorrencia(l.recurring_value_cents, l.recurring_period, l.currency ?? "BRL", {
      semCentavos: true,
      sufixo: t("/mês"),
    });

  const passo = (l: Lead): { texto: string; urgente: boolean } => {
    const proxima = l.tarefas?.proxima ?? null;
    if (proxima)
      return {
        texto: proxima.due_date
          ? `${proxima.titulo}, ${escrita(proxima.due_date, { perto: true }).toLocaleLowerCase()}`
          : proxima.titulo,
        urgente: proxima.atrasada === true,
      };
    if (l.status === "open" && l.expected_close_date)
      return {
        texto: t("Fecha em {data}").replace("{data}", escrita(diaSemHora(l.expected_close_date))),
        urgente: false,
      };
    return { texto: "", urgente: false };
  };

  const atual = filtros.overdueOnly
    ? "atrasados"
    : filtros.iaOnly
      ? "com-ia"
      : filtros.owner === user.id
        ? "meus"
        : "todos";

  return (
    <div className="flex flex-1 flex-col gap-4" data-testid="lista-do-funil">
      <FiltrosDaTela
        busca={busca}
        aoBuscar={setBusca}
        rotuloDaBusca={t("Buscar negócio")}
        rotuloDosFiltros={t("Quais negócios")}
        atual={atual}
        aoEscolher={(id) =>
          aoFiltrar?.({
            ...filtros,
            overdueOnly: id === "atrasados" || undefined,
            iaOnly: id === "com-ia" || undefined,
            owner: id === "meus" ? user.id : filtros.owner === user.id || id === "todos" ? undefined : filtros.owner,
          })
        }
        filtros={[
          { id: "todos", nome: t("Todos") },
          { id: "meus", nome: t("Meus") },
          { id: "atrasados", nome: t("Atrasados") },
          { id: "com-ia", nome: t("Com a IA") },
        ]}
      />
      {fora.length > 0 && (
        <p role="status" data-testid="lista-filtros-fora" className="quina bg-accent-soft px-4 py-3 text-[15px]">
          {t("Na lista, estes filtros ainda não valem: {filtros}. No quadro eles funcionam.").replace(
            "{filtros}",
            fora.map(nomeDoFiltro).join(", "),
          )}
        </p>
      )}
      {error ? (
        // Erro do banco não vira "nenhum negócio": diria que o funil está vazio.
        <p role="alert" className="quina border border-border bg-surface px-5 py-6">
          {t("Não consegui carregar os negócios desta lista.")}
        </p>
      ) : isLoading && leads.length === 0 ? (
        <p role="status" className="py-10 text-center text-text-muted">
          {t("Carregando…")}
        </p>
      ) : leads.length === 0 ? (
        <p className="quina border border-border bg-surface px-5 py-8 text-center text-text-muted">
          {chaveDoFiltro ? t("Nenhum negócio com este filtro.") : t("Nenhum negócio nesta página.")}
        </p>
      ) : (
        <TabelaDaTela
          rotulo={t("Negócios do funil")}
          linhas={leads}
          chave={(l) => l.id}
          testIdDaLinha={(l) => `lista-negocio-${l.id}`}
          aoAbrir={(l) => abrirNegocio(l.id)}
          colunas={[
            {
              nome: t("Cliente"),
              celula: (l) => {
                const nome = l.contact_label?.trim() || l.title;
                return (
                  <span className="flex min-w-0 items-center gap-2.5">
                    <FotoDoContato
                      contato={{
                        id: l.contact_id ?? l.id,
                        avatar_updated_at: l.contact_id && l.contact_has_avatar ? "1" : null,
                      }}
                      nome={nome}
                    />
                    <span className="min-w-0">
                      {/* Um botão, e não a linha inteira: quem usa teclado precisa de um alvo por negócio. */}
                      <button
                        type="button"
                        onClick={() => abrirNegocio(l.id)}
                        title={l.description?.trim() || undefined}
                        className="rounded-sm text-left font-semibold underline-offset-4 wrap-anywhere hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                      >
                        {nome}
                      </button>
                      {nome !== l.title && <small className="block text-sm text-text-muted">{l.title}</small>}
                    </span>
                  </span>
                );
              },
            },
            {
              nome: t("Etapa"),
              celula: (l) => (
                <Selo tom={TOM_DO_SELO[tons.get(l.stage_id) ?? ""] ?? "neutro"}>{nomeDaEtapa(l.stage_id)}</Selo>
              ),
            },
            {
              nome: t("Próximo passo"),
              celula: (l) => {
                const p = passo(l);
                return p.texto ? (
                  <span className={p.urgente ? "font-semibold text-espera-texto" : undefined}>{p.texto}</span>
                ) : (
                  ""
                );
              },
            },
            {
              nome: t("Responsável"),
              celula: (l) =>
                l.owner_user_id
                  ? (ownerNames.get(l.owner_user_id) ?? t("Fora da equipe"))
                  : l.owner_kind === "ai"
                    ? t("Agente de IA")
                    : t("Ninguém"),
            },
            {
              nome: t("Valor"),
              numero: true,
              celula: (l) => (
                <>
                  {valorUnico(l) ?? (recorrente(l) ? null : t("Sem valor"))}
                  {recorrente(l) && (
                    <span className={valorUnico(l) ? "block text-sm text-text-muted" : undefined}>
                      {valorUnico(l) ? "+ " : ""}
                      {recorrente(l)}
                    </span>
                  )}
                </>
              ),
            },
          ]}
        />
      )}

      {!error && (
        <PaginacaoPorCursor
          pagina={pagina}
          temProxima={data?.hasMore ?? false}
          carregando={isLoading}
          onPagina={setPagina}
          onProxima={() => setPagina((p) => p + 1)}
          tamanho={tamanho}
          onTamanho={(n) => {
            setTamanho(n);
            setPagina(1);
          }}
        />
      )}

    </div>
  );
}

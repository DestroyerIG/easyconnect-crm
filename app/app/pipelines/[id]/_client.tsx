"use client";
import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import { ImportarLeads } from "@/app/app/kanban/_components/ImportarLeads";
import { BulkActionBar } from "@/components/kanban/BulkActionBar";
import { CalendarioDoFunil } from "@/components/kanban/CalendarioDoFunil";
import { FiltrarNegocios, contarFiltrosAtivos } from "@/components/kanban/FiltrarNegocios";
import { RenomearFunil, TirarFunil } from "@/components/kanban/JanelasDoFunil";
import { BoardSkeleton, KanbanBoard } from "@/components/kanban/KanbanBoard";
import { ListaDoFunil } from "@/components/kanban/ListaDoFunil";
import { NewLeadDialog } from "@/components/kanban/NewLeadDialog";
import { ResumoDoFunil } from "@/components/kanban/ResumoDoFunil";
import { ChatFlutuanteProvider } from "@/components/kanban/chat-flutuante/ChatFlutuante";
import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { EscolhaNaJanela } from "@/components/tela/EscolhaNaJanela";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CoresDosCanaisProvider } from "@/hooks/channels/useCoresDosCanais";
import { useT } from "@/hooks/i18n/useT";
import { useBoard } from "@/hooks/kanban/useBoard";
import { useCorDaEtapaNoQuadro } from "@/hooks/kanban/useCorDaEtapaNoQuadro";
import { useDensidadeDoQuadro } from "@/hooks/kanban/useDensidadeDoQuadro";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { ROLE_RANK, type Role } from "@/lib/auth/types";
import type { LeadFilters } from "@/lib/kanban/filters";
import { applyFilters, filtersFromParams, filtersToParams } from "@/lib/kanban/filters";
import type { Pipeline, Stage } from "@/lib/kanban/types";
import { camposDoFunil } from "@/lib/leads/campos-do-funil";
import { categoriaDoMotivo } from "@/lib/leads/motivos-de-perda-do-funil";
import { hrefDaPaginaDoNegocio } from "@/lib/leads/pagina-do-negocio";
import { MOEDA_PADRAO, formatSomaDeNegocios, somaPorMoeda } from "@/lib/money";
import type { Lead } from "@/lib/types/leads";
import { DotsThree } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

function formatError(err: unknown, t: (texto: string) => string): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const obj = err as { message?: unknown; code?: unknown };
    if (typeof obj.message === "string") {
      const code = typeof obj.code === "string" ? ` [${obj.code}]` : "";
      return `${obj.message}${code}`;
    }
    try {
      return JSON.stringify(err);
    } catch {
      return t("Erro desconhecido");
    }
  }
  return String(err);
}

/** "R$ 45.430" dos negócios que têm valor; sem nenhum, "R$ 0". */
function somaEscrita(leads: readonly Lead[]): string {
  const soma = [...somaPorMoeda(leads, (l) => l.value_cents, (l) => l.currency ?? MOEDA_PADRAO)];
  return formatSomaDeNegocios(
    soma.length > 0 ? soma.map(([currency, cents]) => ({ currency, cents })) : [{ currency: MOEDA_PADRAO, cents: 0 }],
  );
}

type Visao = "quadro" | "lista" | "calendario" | "resumo";

/**
 * A visão pedida na URL. Valor desconhecido cai no quadro: um parâmetro colado à mão
 * não derruba a tela. `?visao=calendario` não chega aqui: `page.tsx` o leva à página
 * própria.
 */
function visaoDoParam(bruto: string | null): Visao {
  return bruto === "lista" || bruto === "resumo" ? bruto : "quadro";
}

export function PipelinePageClient({
  pipelineId,
  initialName,
  role,
  funis,
  funilInicial,
  etapasIniciais,
  calendario = false,
}: {
  pipelineId: string;
  initialName: string;
  role: Role;
  /** Os funis vivos da organização, na ordem da lista: a troca rápida de funil. */
  funis: Array<{ id: string; name: string }>;
  /** O funil da leitura leve, sem os negócios (#3172): a Lista não depende do quadro. */
  funilInicial: Pipeline;
  /** As etapas vivas, na mesma leitura leve. */
  etapasIniciais: Stage[];
  /** A página `/calendario`: o mesmo topo, com o calendário embaixo. */
  calendario?: boolean;
}) {
  const t = useT();
  const celular = useTelaDeCelular();
  const qc = useQueryClient();
  /**
   * A VISÃO nasce na URL (`?visao=`), então o endereço da Lista é compartilhável e
   * sobrevive ao F5. O ajuste no render é para o link do MESMO funil com outra visão:
   * o componente não desmonta, e sem a comparação a URL diria "lista" com o quadro na tela.
   */
  const searchParams = useSearchParams();
  const visaoDaUrl: Visao = calendario ? "calendario" : visaoDoParam(searchParams.get("visao"));
  const [visao, setVisao] = useState<Visao>(visaoDaUrl);
  const [visaoDaUrlAnterior, setVisaoDaUrlAnterior] = useState(visaoDaUrl);
  if (visaoDaUrl !== visaoDaUrlAnterior) {
    setVisaoDaUrlAnterior(visaoDaUrl);
    setVisao(visaoDaUrl);
  }
  /**
   * ⚠️ A LEITURA CARA SÓ QUANDO ELA É A RESPOSTA (#3172). O quadro lê o funil INTEIRO;
   * a lista existe para não lê-lo. Com ela aberta, `enabled: false` desliga a consulta,
   * o realtime e a rede de segurança. Funil arquivado só tem o quadro: ali a visão crua
   * não pode desligar a consulta, ou a tela ficaria carregando para sempre.
   */
  const { data, isLoading, error, pulses, realtimeStatus, seguranca } = useBoard(
    pipelineId,
    searchParams.get("lead"),
    { enabled: visao !== "lista" || funilInicial.is_archived === true },
  );
  const router = useRouter();
  const pathname = usePathname();
  const base = `/app/pipelines/${pipelineId}`;
  /** O endereço da página do negócio leva a URL do quadro: é ela que o "voltar" devolve. */
  const hrefDoNegocio = useCallback(
    (leadId: string) => hrefDaPaginaDoNegocio(leadId, pathname, searchParams),
    [pathname, searchParams],
  );
  /**
   * ⚠️ O FILTRO PEDIDO VALE ANTES DE A URL CHEGAR NELE. `router.replace` só muda o
   * `useSearchParams` depois da ida ao servidor; lendo só da URL, o segundo clique feito
   * nessa janela partia do filtro velho (#1208). O pedido vale até a URL mudar, e aí ou é
   * o último pedido, ou é navegação de fora, e a URL manda.
   */
  const [pedido, setPedido] = useState<LeadFilters | null>(null);
  const urlAtual = searchParams.toString();
  const [urlAnterior, setUrlAnterior] = useState(urlAtual);
  if (urlAtual !== urlAnterior) {
    setUrlAnterior(urlAtual);
    setPedido(null);
  }
  const filters = useMemo(() => pedido ?? filtersFromParams(searchParams), [pedido, searchParams]);
  const setFilters = useCallback(
    (next: LeadFilters) => {
      const p = new URLSearchParams(filtersToParams(next));
      // A visão mora na mesma query string, e `filtersToParams` a monta do zero: sem isto,
      // digitar na busca da Lista devolveria o quadro.
      const visaoPedida = searchParams.get("visao");
      if (visaoPedida) p.set("visao", visaoPedida);
      const qs = p.toString();
      setPedido(next);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );
  /** Trocar de visão escreve na URL e deixa os demais parâmetros onde estão. */
  const mudarVisao = useCallback(
    (proxima: Visao) => {
      const p = new URLSearchParams(searchParams.toString());
      p.delete("visao");
      if (proxima === "lista" || proxima === "resumo") p.set("visao", proxima);
      if (proxima === "calendario") p.delete("lead");
      const qs = p.toString();
      const destino = `${proxima === "calendario" ? `${base}/calendario` : base}${qs ? `?${qs}` : ""}`;
      // O calendário é outra página: entrar e sair dele é navegar.
      if (proxima === "calendario" || calendario) {
        router.push(destino);
        return;
      }
      setVisao(proxima);
      router.replace(destino, { scroll: false });
    },
    [router, base, calendario, searchParams],
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [newOpen, setNewOpen] = useState(false);
  const [modoSelecao, setModoSelecao] = useState(false);
  const [janela, setJanela] = useState<"filtros" | "trocar" | "importar" | "renomear" | "arquivar" | null>(null);
  // Duas preferências de quem olha, guardadas no navegador.
  const { detalhada, alternar: alternarDensidade } = useDensidadeDoQuadro();
  const { naColuna: corNaColuna, alternar: alternarCorNaColuna } = useCorDaEtapaNoQuadro();

  /** A categoria da perda é do funil, não do lead: o mesmo resolvedor do relatório (#1537). */
  const categoriaDo = useMemo(() => {
    const settings = data?.pipeline.settings;
    return (motivo: string) => categoriaDoMotivo(motivo, settings);
  }, [data?.pipeline.settings]);
  /** Os campos do funil que a busca do quadro consulta (#6412). */
  const camposDaBusca = useMemo(() => camposDoFunil(data?.pipeline.settings), [data?.pipeline.settings]);
  // `useMemo` (#4788): um array novo a cada render redesenhava todos os cards.
  const filteredLeads = useMemo(
    () =>
      data
        ? applyFilters(
            data.leads,
            // Previsão é de quem ainda está aberto: sem pedir outra situação, só eles entram.
            calendario && (filters.status ?? "all") === "all" ? { ...filters, status: "open" } : filters,
            { categoriaDo, camposDoFunil: camposDaBusca },
          )
        : [],
    [data, filters, categoriaDo, camposDaBusca, calendario],
  );
  // Só as etiquetas do negócio: é nelas que a ação em lote grava (#852).
  const tagsDoQuadro = useMemo(
    () => [...new Set((data?.leads ?? []).flatMap((l) => l.tags))].sort(),
    [data?.leads],
  );

  /** Funil arquivado abre para OLHAR (#1298): nada nesta tela grava, e só há o quadro. */
  const arquivado = (data?.pipeline ?? funilInicial).is_archived === true;
  const visaoEfetiva: Visao = arquivado ? "quadro" : visao;
  const funil = data?.pipeline ?? funilInicial;
  const nomeAtual = data?.pipeline.name ?? initialName;
  const podeEditar = !arquivado && ROLE_RANK[role] >= ROLE_RANK.agent;
  const podeGerenciar = !arquivado && ROLE_RANK[role] >= ROLE_RANK.manager;
  const podeTrocar = funis.length > 1;
  const selecionando = !arquivado && (modoSelecao || selectedIds.length > 0);
  const quantosFiltros = contarFiltrosAtivos(filters);

  const abertos = (data?.leads ?? []).filter((l) => l.status === "open");
  const frase = data
    ? (abertos.length === 1
        ? t("{valor} em aberto, em 1 negócio.")
        : t("{valor} em aberto, em {n} negócios.").replace("{n}", String(abertos.length))
      ).replace("{valor}", somaEscrita(abertos))
    : null;

  function sairDaSelecao() {
    setSelectedIds([]);
    setModoSelecao(false);
  }

  const noQuadro = visaoEfetiva === "quadro";
  return (
    // #5469: a cor de cada número nasce uma vez por tela e desce por contexto.
    <CoresDosCanaisProvider>
      {/* O chat flutuante vale para a tela inteira: abre por cima e fechar não navega. */}
      <ChatFlutuanteProvider pipelineId={pipelineId}>
        <div
          // O QUADRO CABE NA TELA: quem rola é ele, então a barra horizontal fica sempre no
          // pé e a fita das etapas presa em cima. A altura é a visível menos o topo, o
          // respiro da página e a reserva do rodapé (cobrada por
          // `tests/unit/altura-fixa-le-a-reserva-do-rodape.test.ts`). No celular e nas
          // outras visões a página rola inteira.
          className={
            celular || !noQuadro
              ? "flex flex-col"
              : "flex h-[calc(100dvh-var(--faixas-de-cima,0px)-var(--folha-vao,0px)-var(--altura-do-topo,3.5rem)-var(--respiro-da-pagina-topo)-max(var(--respiro-da-pagina-fim),var(--rodape-ocupado,0px)))] min-h-[28rem] flex-col"
          }
          // Observável de propósito: "a assinatura morreu" e "nada aconteceu" têm a mesma
          // cara na tela, e sem estes valores nem o produto nem o teste os separam.
          data-realtime-status={realtimeStatus.toLowerCase()}
          data-refetch-divergencias={seguranca.divergencias}
          data-refetch-em={seguranca.ultimaVerificacao ?? ""}
          data-modo-selecao={modoSelecao ? "true" : undefined}
        >
          <div
            data-testid="cabecalho-do-funil"
            className="-mx-(--respiro-da-pagina-lado) -mt-(--respiro-da-pagina-topo) flex-none bg-surface px-(--respiro-da-pagina-lado) pt-[18px] md:pt-7"
          >
            {selecionando ? (
              <div className="pb-4">
                <BulkActionBar
                  selectedIds={selectedIds}
                  emSelecao={modoSelecao}
                  total={somaEscrita((data?.leads ?? []).filter((l) => selectedIds.includes(l.id)))}
                  stages={data?.stages ?? []}
                  pipelineId={pipelineId}
                  tagsExistentes={tagsDoQuadro}
                  onClear={sairDaSelecao}
                  tituloDe={(id) => data?.leads.find((l) => l.id === id)?.title}
                />
              </div>
            ) : (
              <>
                <TopoDaTela titulo={<span data-testid="nome-do-funil">{nomeAtual}</span>} frase={frase}>
                  <Button variant="outline" data-testid="abrir-filtros" onClick={() => setJanela("filtros")}>
                    {t("Filtrar")}
                    {quantosFiltros > 0 && <span className="tabular-nums">{quantosFiltros}</span>}
                  </Button>
                  {!arquivado && (
                    <Button
                      onClick={() => setNewOpen(true)}
                      // O portão do diálogo é a existência de etapa (#3172).
                      disabled={etapasIniciais.length === 0}
                      data-testid="novo-negocio"
                    >
                      {t("Novo negócio")}
                    </Button>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        data-so-icone=""
                        data-testid="funil-mais-acoes"
                        aria-label={t("Mais ações do funil")}
                        className={BOTAO_MAIS}
                      >
                        <DotsThree size={22} weight="bold" aria-hidden />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>{t("Funil")}</DropdownMenuLabel>
                      {podeTrocar ? (
                        <DropdownMenuItem data-testid="trocar-funil" onClick={() => setJanela("trocar")}>
                          {t("Trocar de funil")}
                        </DropdownMenuItem>
                      ) : (
                        // Com um funil só, `/app/kanban` abre este quadro: `?lista=1` é a porta
                        // de volta para criar o segundo e tirar outro do arquivo (#5769).
                        podeEditar && (
                          <DropdownMenuItem asChild>
                            <Link href="/app/kanban?lista=1" data-testid="ir-para-todos-os-funis">
                              {t("Ver todos os funis")}
                            </Link>
                          </DropdownMenuItem>
                        )
                      )}
                      {podeGerenciar && (
                        <DropdownMenuItem asChild>
                          <Link href="/app/settings/tenant/pipelines" data-testid="editar-etapas">
                            {t("Editar etapas")}
                          </Link>
                        </DropdownMenuItem>
                      )}
                      {podeEditar && noQuadro && (
                        <DropdownMenuItem data-testid="modo-selecao" onClick={() => setModoSelecao(true)}>
                          {t("Selecionar vários")}
                        </DropdownMenuItem>
                      )}
                      {podeEditar && (
                        <DropdownMenuItem data-testid="importar-planilha" onClick={() => setJanela("importar")}>
                          {t("Importar planilha")}
                        </DropdownMenuItem>
                      )}
                      {noQuadro && (
                        <>
                          <DropdownMenuCheckboxItem
                            checked={detalhada}
                            onCheckedChange={alternarDensidade}
                            data-testid="densidade-do-quadro"
                          >
                            {t("Mostrar detalhes no cartão")}
                          </DropdownMenuCheckboxItem>
                          <DropdownMenuCheckboxItem
                            checked={corNaColuna}
                            onCheckedChange={alternarCorNaColuna}
                            data-testid="cor-da-etapa-no-quadro"
                          >
                            {t("Pintar a coluna com a cor da etapa")}
                          </DropdownMenuCheckboxItem>
                        </>
                      )}
                      {podeGerenciar && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuLabel>{t("Este funil")}</DropdownMenuLabel>
                          <DropdownMenuItem data-testid="renomear-funil" onClick={() => setJanela("renomear")}>
                            {t("Renomear")}
                          </DropdownMenuItem>
                          <DropdownMenuItem data-testid="arquivar-funil" onClick={() => setJanela("arquivar")}>
                            {t("Arquivar funil")}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TopoDaTela>
                {/* Funil arquivado só tem o quadro: Lista e Calendário abrem ficha que escreve. */}
                {!arquivado && (
                  <div className="mt-[18px] mb-4 max-md:mb-3" data-testid="abas-da-visao">
                    <AbasDaTela<Visao>
                      rotulo={t("Partes desta tela")}
                      atual={visao}
                      aoMudar={mudarVisao}
                      abas={[
                        { id: "quadro", nome: t("Quadro") },
                        { id: "lista", nome: t("Lista") },
                        { id: "calendario", nome: t("Calendário") },
                        { id: "resumo", nome: t("Resumo") },
                      ]}
                    />
                  </div>
                )}
              </>
            )}
          </div>

          {arquivado && (
            <p className="quina my-4 bg-accent-soft px-4 py-3" data-testid="funil-arquivado-aviso">
              {t("Arquivado. Você pode olhar, mas não mudar nada.")}{" "}
              <Link href="/app/kanban?lista=1" className="underline" data-testid="funil-arquivado-ir-para-funis">
                {t("Ir para Funis")}
              </Link>
            </p>
          )}

          <div className={cn(noQuadro ? "flex min-h-0 flex-1 flex-col" : "pt-5")}>
            {visaoEfetiva === "lista" ? (
              // ⭐ A LISTA NÃO ESPERA O QUADRO (#3172): recebe só a leitura leve e pagina no
              // banco. Este ramo vem antes dos de erro e carregamento de propósito.
              <ListaDoFunil
                pipelineId={pipelineId}
                pipeline={funilInicial}
                stages={etapasIniciais}
                filtros={filters}
                aoFiltrar={setFilters}
              />
            ) : error ? (
              <p role="alert" className="quina my-4 border border-border bg-surface px-5 py-6">
                {t("Não consegui carregar este funil:")} {formatError(error, t)}
              </p>
            ) : isLoading || !data ? (
              noQuadro ? (
                <BoardSkeleton />
              ) : (
                <p role="status" className="py-10 text-center text-text-muted">
                  {t("Carregando…")}
                </p>
              )
            ) : visaoEfetiva === "resumo" ? (
              <ResumoDoFunil leads={filteredLeads} etapas={data.stages} />
            ) : visaoEfetiva === "calendario" ? (
              <CalendarioDoFunil
                pipelineId={pipelineId}
                pipeline={data.pipeline}
                stages={data.stages}
                leads={filteredLeads}
              />
            ) : (
              <KanbanBoard
                pipelineId={pipelineId}
                stages={data.stages}
                leads={filteredLeads}
                pulses={pulses}
                pipeline={data.pipeline}
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                leadInicial={searchParams.get("lead")}
                hrefDoNegocio={hrefDoNegocio}
                podeRenomearEtapa={podeGerenciar}
                detalhes={detalhada}
                corNaColuna={corNaColuna}
                somenteLeitura={arquivado}
                modoSelecao={modoSelecao}
              />
            )}
          </div>
        </div>

        <FiltrarNegocios
          aberto={janela === "filtros"}
          aoMudarAberto={(v) => setJanela(v ? "filtros" : null)}
          filtros={filters}
          aoMudar={setFilters}
          leads={data?.leads ?? []}
          settings={data?.pipeline.settings ?? funilInicial.settings}
        />
        <EscolhaNaJanela
          testId="janela-trocar-funil"
          aberto={janela === "trocar"}
          aoFechar={() => setJanela(null)}
          titulo={t("Trocar de funil")}
          opcoes={funis.map((f) => ({
            id: f.id,
            nome: f.name,
            detalhe: f.id === pipelineId ? t("Aberto agora") : undefined,
            testId: `trocar-funil-opcao-${f.id}`,
          }))}
          aoEscolher={(id) => {
            setJanela(null);
            if (id !== pipelineId) router.push(`/app/pipelines/${id}`);
          }}
        >
          <Link
            href="/app/kanban?lista=1"
            data-testid="ir-para-todos-os-funis"
            className="inline-flex min-h-11 w-fit items-center font-semibold text-cta-forte underline-offset-4 hover:underline"
          >
            {t("Ver todos os funis")}
          </Link>
        </EscolhaNaJanela>
        {janela === "importar" && (
          <ImportarLeads
            semGatilho
            aberto
            aoMudarAberto={(v) => !v && setJanela(null)}
            funis={[{ id: pipelineId, name: nomeAtual }, ...funis.filter((f) => f.id !== pipelineId)]}
            onImportado={() => void qc.invalidateQueries({ queryKey: ["board"] })}
          />
        )}
        {janela === "renomear" && (
          <RenomearFunil
            funil={{ ...funil, name: nomeAtual }}
            aoFechar={() => setJanela(null)}
            // O nome no topo vem do quadro: sem reler, o velho ficaria na tela.
            aoMudar={() => void qc.invalidateQueries({ queryKey: ["board", pipelineId] })}
          />
        )}
        {janela === "arquivar" && (
          <TirarFunil
            modo="arquivar"
            funil={{ id: pipelineId, name: nomeAtual }}
            destinos={funis.filter((f) => f.id !== pipelineId)}
            aoFechar={() => setJanela(null)}
            aoMudar={() => router.push("/app/kanban?lista=1")}
          />
        )}
        {etapasIniciais.length > 0 && (
          <NewLeadDialog
            open={newOpen}
            onOpenChange={setNewOpen}
            pipelineId={pipelineId}
            stages={data?.stages ?? etapasIniciais}
            // #1751: é a lista que o diálogo confere antes de criar. Na Lista ela não existe,
            // e quem avisa do duplicado é o servidor (`meta.avisos`).
            leads={data?.leads ?? []}
            // #3038: os campos que a etapa exige são preenchidos no próprio formulário.
            settings={data?.pipeline.settings ?? funilInicial.settings}
          />
        )}
      </ChatFlutuanteProvider>
    </CoresDosCanaisProvider>
  );
}

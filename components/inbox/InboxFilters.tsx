"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";

import { PontoDoCanal } from "@/components/channels/RotuloDoCanal";
import { TOM_DA_FITA, type CorDaFita } from "@/components/marca/Fita";
import { PontoDaEtiqueta } from "@/components/tags/PontoDaEtiqueta";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { channelLabel, useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { useT } from "@/hooks/i18n/useT";
import { useConversationCounts } from "@/hooks/inbox/useConversationCounts";
import { useConversationTagVocabulary } from "@/hooks/inbox/useConversationTags";
import type { Sector } from "@/hooks/team/useSectors";
import { useDepoisDeMontar } from "@/hooks/ui/useDepoisDeMontar";
import { roleAtLeast, type Role } from "@/lib/auth/types";
import { marcadoresEscolhidos, type ModoDeEtiqueta } from "@/lib/inbox/marcador-da-conversa";
import { termoSemAcento } from "@/lib/inbox/termo-de-busca";
import { MagnifyingGlass, X } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { NovaConversaNoCabecalho } from "./CabecalhoDaLista";
import { SeletorDeAtendente } from "./SeletorDeAtendente";

/**
 * O recorte da lista. Os quatro primeiros são os pedaços da FITA; `all` é a fita
 * sem nenhum aceso (as abertas, em grupos); os três últimos são a "Situação" do
 * painel Mais filtros.
 */
export type InboxTab =
  | "unassigned"
  | "ai"
  | "equipe"
  | "mine"
  | "all"
  | "closed"
  | "archived"
  | "pessoal";

/** Os pedaços da fita, na ordem em que o atendimento anda. */
export const PEDACOS_DA_LISTA = [
  { aba: "unassigned", cor: "esperando", rotulo: "Na fila" },
  { aba: "ai", cor: "ia", rotulo: "IA" },
  { aba: "equipe", cor: "equipe", rotulo: "Equipe" },
  { aba: "mine", cor: "fechado", rotulo: "Minhas" },
] as const satisfies readonly { aba: InboxTab; cor: CorDaFita; rotulo: string }[];

const SITUACOES = [
  { aba: "all", rotulo: "Abertas" },
  { aba: "closed", rotulo: "Fechadas" },
  { aba: "archived", rotulo: "Arquivadas" },
  { aba: "pessoal", rotulo: "Pessoal" },
] as const satisfies readonly { aba: InboxTab; rotulo: string }[];

/** As situações que o papel alcança: "Pessoal" é de quem pode marcar contato como pessoal (gerente+). */
export function situacoesVisiveis(papel: Role | undefined): InboxTab[] {
  const pode = !papel || roleAtLeast(papel, "manager");
  return SITUACOES.filter((s) => s.aba !== "pessoal" || pode).map((s) => s.aba);
}

export const ehForaDoDiaADia = (aba: InboxTab) =>
  aba === "closed" || aba === "archived" || aba === "pessoal";

export interface InboxFiltersValue {
  tab: InboxTab;
  search: string;
  onlyUnread: boolean;
  channel_session_id?: string;
  /** Uma ou mais etiquetas; ausente = sem filtro. */
  tag?: string | readonly string[];
  /** Com duas ou mais: todas (padrão) ou qualquer uma. */
  tagMode?: ModoDeEtiqueta;
  onlyGroups?: boolean;
  /** Atendente escolhido pelo gerente. */
  assigned_to?: string;
  /** Setor (fila) escolhido. */
  sector_id?: string;
}

/** Quantos filtros do painel estão em uso, a situação fora do dia a dia inclusive. */
export function contarFiltrosAtivos(value: InboxFiltersValue): number {
  const etiquetas = typeof value.tag === "string" ? 1 : (value.tag?.length ?? 0);
  return [
    ehForaDoDiaADia(value.tab),
    value.onlyUnread,
    value.onlyGroups,
    value.channel_session_id != null,
    value.sector_id != null,
    etiquetas > 0,
    value.assigned_to != null,
  ].filter(Boolean).length;
}

/** Trocar de recorte. "Minhas" solta o atendente escolhido: as duas coisas se contradizem. */
export function comAba(value: InboxFiltersValue, tab: InboxTab): InboxFiltersValue {
  return { ...value, tab, ...(tab === "mine" ? { assigned_to: undefined } : {}) };
}

const CLASSE_DO_CHIP =
  "inline-flex min-h-[38px] max-w-full items-center gap-1.5 rounded-[19px] px-3.5 text-[15px] font-[550] whitespace-nowrap transition-colors max-md:min-h-11 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

/** O chip que escolhe: no painel ele nasce branco sobre a névoa; na lista, sem fundo. */
export function Chip({
  ligado,
  onClick,
  children,
  noPainel = false,
  ...resto
}: {
  ligado: boolean;
  onClick: () => void;
  children: ReactNode;
  noPainel?: boolean;
  "aria-label"?: string;
  "data-testid"?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={ligado}
      onClick={onClick}
      className={cn(
        CLASSE_DO_CHIP,
        noPainel
          ? ligado
            ? "bg-cta text-cta-foreground"
            : "bg-surface text-text hover:bg-accent-100 dark:hover:bg-surface-3"
          : ligado
            ? "bg-cta-leve font-[650] text-cta-forte"
            : "text-text-muted hover:bg-surface-elevated",
      )}
      {...resto}
    >
      {children}
    </button>
  );
}

function GrupoDoPainel({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <div>
      <h3 id={id} className="mb-[7px] font-display text-base leading-tight font-semibold">
        {titulo}
      </h3>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {children}
      </div>
    </div>
  );
}

const CLASSE_DO_LINK =
  "inline-flex min-h-8 items-center justify-self-start text-[15px] font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11";

/** Quantas etiquetas aparecem antes de a pessoa buscar: o vocabulário pode ter centenas. */
const TETO_DE_ETIQUETAS = 12;

interface Props {
  value: InboxFiltersValue;
  onChange: (next: InboxFiltersValue) => void;
  /** Os setores da organização, em ordem. Vazio = a organização não usa filas. */
  filas?: Pick<Sector, "id" | "name" | "color">[];
  /** "Esperando há mais tempo" ou "Mais recentes" para quem está na fila. */
  ordemDaFila?: "espera" | "recentes";
  onOrdemDaFila?: (ordem: "espera" | "recentes") => void;
  /** Ausente = o papel não pode agir em lote. */
  onSelecionarVarias?: () => void;
  /** Comentários de rede social esperando a equipe (0 = não mostra). */
  comentariosEsperando?: number;
}

export function InboxFilters({
  value,
  onChange,
  filas = [],
  ordemDaFila = "espera",
  onOrdemDaFila,
  onSelecionarVarias,
  comentariosEsperando = 0,
}: Props) {
  const t = useT();
  const [searchInput, setSearchInput] = useState(value.search);
  const [aberto, setAberto] = useState(false);
  const botaoDoPainel = useRef<HTMLButtonElement>(null);
  const emUso = contarFiltrosAtivos(value);
  const foraDoDia = ehForaDoDiaADia(value.tab);

  const { activeOrg } = useAuth();
  const orgId = activeOrg?.orgId ?? null;
  const { data: channels } = useChannelSessions({ refetchInterval: 30_000 });
  const { data: tagsDeConversa } = useConversationTagVocabulary(orgId);
  const { data: tagsDeContato } = useContactTagVocabulary(orgId);
  const vocabularioAtual = useMemo(
    () => [...new Set([...(tagsDeConversa ?? []), ...(tagsDeContato ?? [])])].sort((a, b) => a.localeCompare(b)),
    [tagsDeConversa, tagsDeContato],
  );
  // A consulta pisca vazia ao trocar de recorte: o painel aberto segue com as
  // últimas etiquetas conhecidas, senão o grupo some debaixo do dedo.
  const [ultimoVocabulario, setUltimoVocabulario] = useState<string[]>([]);
  if (vocabularioAtual.length > 0 && vocabularioAtual.join("\n") !== ultimoVocabulario.join("\n"))
    setUltimoVocabulario(vocabularioAtual);
  const vocabulario = vocabularioAtual.length > 0 ? vocabularioAtual : ultimoVocabulario;
  const etiquetasEmVoo = tagsDeConversa === undefined && tagsDeContato === undefined && vocabulario.length === 0;
  const etiquetas = useMemo(
    () => marcadoresEscolhidos(typeof value.tag === "string" ? [value.tag] : (value.tag ?? [])),
    [value.tag],
  );

  // O número só entra depois da hidratação: o cache do navegador pode já ter a
  // contagem que o servidor não tinha, e o React acusaria a diferença.
  const depoisDeMontar = useDepoisDeMontar();
  const { data: counts } = useConversationCounts(orgId, {
    assigned_to: value.assigned_to,
    unread: value.onlyUnread,
    tag: etiquetas,
    tagMode: value.tagMode,
    channel_session_id: value.channel_session_id,
    sector_id: value.sector_id,
  });
  const daFila = counts?.fila ?? counts?.unassigned;
  const abertas =
    counts && [daFila, counts.automatico, counts.equipe, counts.mine].reduce<number>((a, n) => a + (n ?? 0), 0);
  const quantas: Partial<Record<InboxTab, number>> = depoisDeMontar
    ? {
        unassigned: daFila,
        ai: counts?.automatico,
        equipe: counts?.equipe,
        mine: counts?.mine,
        all: abertas,
        closed: counts?.closed,
        archived: counts?.archived,
        pessoal: counts?.pessoal,
      }
    : {};
  const numeroDa = (aba: InboxTab): string | null => {
    const n = quantas[aba];
    if (typeof n !== "number") return null;
    const parou = (aba === "closed" || aba === "archived") && (counts?.truncadas ?? []).includes(aba);
    return parou ? `${n}+` : String(n);
  };

  // ─── Busca com espera de 250 ms ────────────────────────────────────────────
  // `propagado` guarda o último texto que ESTE campo mandou para fora: só um valor
  // diferente dele (limpar filtros, voltar do histórico) reescreve o que a pessoa
  // está digitando.
  const propagado = useRef(value.search);
  useEffect(() => {
    if (value.search !== propagado.current) {
      propagado.current = value.search;
      setSearchInput(value.search);
    }
  }, [value.search]);
  // Lidos na hora em que a espera termina: com eles nas dependências, trocar de
  // recorte durante a digitação devolvia o recorte antigo.
  const valorRef = useRef(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    valorRef.current = value;
    onChangeRef.current = onChange;
  });
  useEffect(() => {
    const espera = setTimeout(() => {
      const atual = valorRef.current;
      if (searchInput !== atual.search) {
        propagado.current = searchInput;
        onChangeRef.current({ ...atual, search: searchInput });
      }
    }, 250);
    return () => clearTimeout(espera);
  }, [searchInput]);
  const campoDeBusca = useRef<HTMLInputElement>(null);
  const limparBusca = useCallback(() => {
    const atual = valorRef.current;
    propagado.current = "";
    setSearchInput("");
    if (atual.search !== "") onChangeRef.current({ ...atual, search: "" });
  }, []);

  // ─── O que o painel oferece ────────────────────────────────────────────────
  const canalForaDaLista =
    value.channel_session_id != null && channels != null && !channels.some((c) => c.id === value.channel_session_id);
  const mostrarCanais = (channels?.length ?? 0) >= 2 || canalForaDaLista;
  const filaForaDaLista =
    value.sector_id != null && filas.length > 0 && !filas.some((f) => f.id === value.sector_id);
  const mostrarFilas = filas.length > 0;
  const mostrarAtendente = roleAtLeast(activeOrg?.role, "manager") && value.tab !== "mine";

  const [buscaDeEtiqueta, setBuscaDeEtiqueta] = useState("");
  const termoDaEtiqueta = termoSemAcento(buscaDeEtiqueta.trim());
  // A etiqueta escolhida continua na tela mesmo que tenha saído do vocabulário:
  // sem ela, não haveria como desligar o filtro.
  const opcoesDeEtiqueta = [...new Set([...etiquetas, ...vocabulario])];
  const etiquetasVisiveis = (
    termoDaEtiqueta
      ? opcoesDeEtiqueta.filter((tag) => termoSemAcento(tag).includes(termoDaEtiqueta))
      : opcoesDeEtiqueta
  ).slice(0, Math.max(TETO_DE_ETIQUETAS, etiquetas.length));
  const alternarEtiqueta = (tag: string) => {
    const proximas = etiquetas.includes(tag) ? etiquetas.filter((x) => x !== tag) : [...etiquetas, tag];
    onChange({
      ...value,
      tag: proximas.length === 0 ? undefined : proximas,
      tagMode: proximas.length > 1 ? value.tagMode : undefined,
    });
  };

  const limparFiltros = () =>
    onChange({ tab: foraDoDia ? "all" : value.tab, search: value.search, onlyUnread: false, onlyGroups: false });
  const fechar = () => {
    setAberto(false);
    botaoDoPainel.current?.focus();
  };
  const nomeDoCanal = channels?.find((c) => c.id === value.channel_session_id);
  const nomeDaFila = filas.find((f) => f.id === value.sector_id)?.name;

  /** Os filtros em uso, à vista com o painel fechado. Cada um sai com um toque. */
  const ativos: { id: string; nome: string; tirar: () => void }[] = [
    ...(value.onlyUnread
      ? [{ id: "nao-lidas", nome: t("Não lidas"), tirar: () => onChange({ ...value, onlyUnread: false }) }]
      : []),
    ...(value.onlyGroups
      ? [{ id: "grupos", nome: t("Grupos"), tirar: () => onChange({ ...value, onlyGroups: false }) }]
      : []),
    ...(value.channel_session_id != null
      ? [
          {
            id: "numero",
            nome: nomeDoCanal ? channelLabel(nomeDoCanal) : canalForaDaLista ? t("Número removido") : t("Número"),
            tirar: () => onChange({ ...value, channel_session_id: undefined }),
          },
        ]
      : []),
    ...(value.sector_id != null
      ? [{ id: "fila", nome: nomeDaFila ?? t("Fila removida"), tirar: () => onChange({ ...value, sector_id: undefined }) }]
      : []),
    ...etiquetas.map((tag) => ({ id: `etiqueta-${tag}`, nome: tag, tirar: () => alternarEtiqueta(tag) })),
    ...(value.assigned_to != null
      ? [{ id: "atendente", nome: t("Atendente"), tirar: () => onChange({ ...value, assigned_to: undefined }) }]
      : []),
  ];

  const totalDaVista = quantas[value.tab];
  const CLASSE_DO_ICONE =
    "relative grid size-11 shrink-0 place-items-center rounded-[4px_14px_4px_14px] border-[1.5px] transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

  return (
    <div>
      <div className="mb-2.5 flex gap-2 px-3.5">
        <label className="quina-p flex h-11 min-w-0 flex-1 items-center gap-2 border-[1.5px] border-border-control bg-surface px-3 focus-within:border-accent">
          <MagnifyingGlass size={20} className="shrink-0 text-text" aria-hidden />
          <input
            ref={campoDeBusca}
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchInput !== "") {
                e.stopPropagation();
                limparBusca();
              }
            }}
            placeholder={t("Buscar conversa")}
            aria-label={t("Buscar conversas")}
            title={t("Busca por nome, telefone ou texto das mensagens")}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-text outline-hidden placeholder:text-text-muted [&::-webkit-search-cancel-button]:appearance-none"
          />
          {searchInput !== "" && (
            <button
              type="button"
              onClick={() => {
                limparBusca();
                campoDeBusca.current?.focus();
              }}
              aria-label={t("Limpar busca")}
              title={t("Limpar busca")}
              className="ds-alvo-44 -mr-1.5 grid size-7 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface-elevated focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </label>
        <NovaConversaNoCabecalho
          className={cn(CLASSE_DO_ICONE, "border-border-control bg-surface text-text hover:bg-surface-elevated")}
        />
        <button
          ref={botaoDoPainel}
          type="button"
          data-testid="abrir-filtros"
          aria-expanded={aberto}
          aria-controls="mais-filtros"
          aria-label={emUso > 0 ? `${t("Mais filtros")}, ${emUso} ${t("em uso")}` : t("Mais filtros")}
          title={t("Mais filtros")}
          onClick={() => setAberto((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && aberto) {
              e.stopPropagation();
              fechar();
            }
          }}
          className={cn(
            CLASSE_DO_ICONE,
            aberto
              ? "border-cta bg-cta text-cta-foreground"
              : "border-border-control bg-surface text-text hover:bg-surface-elevated",
          )}
        >
          <svg viewBox="0 0 20 20" className="size-5 fill-none stroke-current stroke-[1.7]" strokeLinecap="round" aria-hidden>
            <path d="M3 6h7M14 6h3M3 14h3M10 14h7" />
            <circle cx="12" cy="6" r="2" />
            <circle cx="8" cy="14" r="2" />
          </svg>
          {emUso > 0 && (
            <span
              aria-hidden
              className="absolute -top-[7px] -right-[7px] min-w-[18px] rounded-[9px] bg-espera px-[5px] text-center font-display text-[13px] leading-[18px] font-bold text-espera-foreground"
            >
              {emUso}
            </span>
          )}
        </button>
      </div>

      {aberto && (
        <div
          id="mais-filtros"
          role="region"
          aria-label={t("Mais filtros")}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              fechar();
            }
          }}
          className="mx-3.5 mb-3.5 grid gap-4 rounded-[5px_22px_5px_22px] bg-surface-elevated p-4"
        >
          <GrupoDoPainel id="mf-situacao" titulo={t("Situação")}>
            {SITUACOES.filter((s) => situacoesVisiveis(activeOrg?.role).includes(s.aba)).map((s) => {
              const ligado = s.aba === "all" ? !foraDoDia : value.tab === s.aba;
              const n = numeroDa(s.aba);
              return (
                <Chip
                  key={s.aba}
                  noPainel
                  ligado={ligado}
                  data-testid={`situacao-${s.aba}`}
                  onClick={() => {
                    if (!ligado) onChange(comAba(value, s.aba));
                  }}
                >
                  {t(s.rotulo)}
                  {n !== null && n !== "0" && (
                    <span
                      className={cn("text-[13.5px] tabular-nums", ligado ? "text-accent-100" : "text-text-muted")}
                      title={n.endsWith("+") ? t("Mais de 99: esta aba conta o histórico inteiro") : undefined}
                    >
                      {n}
                    </span>
                  )}
                </Chip>
              );
            })}
          </GrupoDoPainel>

          <label className="flex min-h-8 items-center justify-between gap-3.5 max-md:min-h-11">
            <span className="font-semibold">{t("Só não lidas")}</span>
            <Switch checked={value.onlyUnread} onCheckedChange={(v) => onChange({ ...value, onlyUnread: v })} />
          </label>
          <label className="flex min-h-8 items-center justify-between gap-3.5 max-md:min-h-11">
            <span className="font-semibold">{t("Só grupos")}</span>
            <Switch checked={value.onlyGroups ?? false} onCheckedChange={(v) => onChange({ ...value, onlyGroups: v })} />
          </label>

          {mostrarCanais && (
            <GrupoDoPainel id="mf-numero" titulo={t("Número de WhatsApp")}>
              <Chip
                noPainel
                ligado={value.channel_session_id == null}
                onClick={() => onChange({ ...value, channel_session_id: undefined })}
              >
                {t("Todos")}
              </Chip>
              {canalForaDaLista && (
                <Chip noPainel ligado onClick={() => onChange({ ...value, channel_session_id: undefined })}>
                  {t("Número removido")}
                </Chip>
              )}
              {channels?.map((c) => (
                <Chip
                  key={c.id}
                  noPainel
                  ligado={value.channel_session_id === c.id}
                  onClick={() => onChange({ ...value, channel_session_id: c.id })}
                >
                  <PontoDoCanal canalId={c.id} />
                  <span className="truncate">{channelLabel(c)}</span>
                </Chip>
              ))}
            </GrupoDoPainel>
          )}

          {(opcoesDeEtiqueta.length > 0 || etiquetasEmVoo) && (
            <GrupoDoPainel id="mf-etiqueta" titulo={t("Etiqueta")}>
              {opcoesDeEtiqueta.length > TETO_DE_ETIQUETAS && (
                <input
                  value={buscaDeEtiqueta}
                  onChange={(e) => setBuscaDeEtiqueta(e.target.value)}
                  placeholder={t("Buscar etiqueta")}
                  aria-label={t("Buscar etiqueta")}
                  className="quina-p mb-1 h-11 w-full border-[1.5px] border-border-control bg-surface px-3 text-base text-text outline-hidden focus:border-accent"
                />
              )}
              <Chip
                noPainel
                ligado={etiquetas.length === 0}
                onClick={() => onChange({ ...value, tag: undefined, tagMode: undefined })}
              >
                {t("Todas")}
              </Chip>
              {etiquetasVisiveis.map((tag) => (
                <Chip key={tag} noPainel ligado={etiquetas.includes(tag)} onClick={() => alternarEtiqueta(tag)}>
                  <PontoDaEtiqueta tag={tag} />
                  <span className="truncate">{tag}</span>
                </Chip>
              ))}
              {etiquetasEmVoo && <p className="w-full text-sm text-text-muted">{t("Carregando etiquetas…")}</p>}
              {termoDaEtiqueta !== "" && etiquetasVisiveis.length === 0 && (
                <p className="w-full text-sm text-text-muted">{t("Nenhuma etiqueta com esse texto")}</p>
              )}
            </GrupoDoPainel>
          )}
          {etiquetas.length > 1 && (
            <GrupoDoPainel id="mf-combinar" titulo={t("Com mais de uma etiqueta")}>
              <Chip noPainel ligado={value.tagMode !== "ou"} onClick={() => onChange({ ...value, tagMode: undefined })}>
                {t("Tem todas")}
              </Chip>
              <Chip noPainel ligado={value.tagMode === "ou"} onClick={() => onChange({ ...value, tagMode: "ou" })}>
                {t("Tem qualquer uma")}
              </Chip>
            </GrupoDoPainel>
          )}

          {mostrarFilas && (
            <GrupoDoPainel id="mf-fila" titulo={t("Setor")}>
              <Chip
                noPainel
                ligado={value.sector_id == null}
                onClick={() => onChange({ ...value, sector_id: undefined })}
              >
                {t("Todos")}
              </Chip>
              {filaForaDaLista && (
                <Chip noPainel ligado onClick={() => onChange({ ...value, sector_id: undefined })}>
                  {t("Fila removida")}
                </Chip>
              )}
              {filas.map((fila) => {
                const esperando = counts?.por_fila?.[fila.id];
                const ligado = value.sector_id === fila.id;
                return (
                  <Chip
                    key={fila.id}
                    noPainel
                    ligado={ligado}
                    data-testid={`filtro-de-fila-${fila.id}`}
                    onClick={() => onChange({ ...value, sector_id: fila.id })}
                  >
                    {fila.color != null && (
                      <span
                        aria-hidden
                        data-cor-da-fila={fila.id}
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: fila.color }}
                      />
                    )}
                    <span className="truncate">{fila.name}</span>
                    {depoisDeMontar && typeof esperando === "number" && esperando > 0 && (
                      <span className={cn("text-[13.5px] tabular-nums", ligado ? "text-accent-100" : "text-text-muted")}>
                        {esperando}
                      </span>
                    )}
                  </Chip>
                );
              })}
            </GrupoDoPainel>
          )}

          {mostrarAtendente && (
            <div>
              <h3 className="mb-[7px] font-display text-base leading-tight font-semibold">{t("Atendente")}</h3>
              <SeletorDeAtendente
                value={value.assigned_to}
                onChange={(atendente) => onChange({ ...value, assigned_to: atendente })}
              />
            </div>
          )}

          {onOrdemDaFila && (
            <GrupoDoPainel id="mf-ordem" titulo={t("Ordem da fila")}>
              <Chip
                noPainel
                ligado={ordemDaFila === "espera"}
                data-testid="ordem-da-fila-espera"
                onClick={() => onOrdemDaFila("espera")}
              >
                {t("Quem espera há mais tempo")}
              </Chip>
              <Chip
                noPainel
                ligado={ordemDaFila === "recentes"}
                data-testid="ordem-da-fila-recentes"
                onClick={() => onOrdemDaFila("recentes")}
              >
                {t("Mais recentes")}
              </Chip>
            </GrupoDoPainel>
          )}

          <div className="flex flex-wrap items-center gap-3.5">
            <Button type="button" onClick={fechar}>
              {typeof totalDaVista !== "number" || totalDaVista === 0
                ? t("Fechar")
                : totalDaVista === 1
                  ? t("Ver 1 conversa")
                  : t("Ver {n} conversas").replace("{n}", numeroDa(value.tab) ?? "")}
            </Button>
            {emUso > 0 && (
              <button type="button" className={CLASSE_DO_LINK} onClick={limparFiltros}>
                {t("Limpar filtros")}
              </button>
            )}
          </div>
          {onSelecionarVarias && (
            <button
              type="button"
              data-testid="selecionar-varias"
              className={CLASSE_DO_LINK}
              onClick={() => {
                setAberto(false);
                onSelecionarVarias();
              }}
            >
              {t("Selecionar várias conversas")}
            </button>
          )}
          {comentariosEsperando > 0 && (
            <Link href="/app/inbox/comentarios/aprovar" className={CLASSE_DO_LINK} data-testid="atalho-dos-comentarios">
              {t("Comentários esperando aprovação")}: {comentariosEsperando}
            </Link>
          )}
        </div>
      )}

      {ativos.length > 0 && !aberto && (
        <div className="flex flex-wrap gap-1.5 px-3.5 pb-2.5" data-testid="filtros-em-uso">
          {ativos.map((f) => (
            <Chip key={f.id} ligado onClick={f.tirar} aria-label={`${t("Tirar filtro")}: ${f.nome}`}>
              <span className="truncate">{f.nome}</span>
              <span aria-hidden className="text-lg leading-none">
                ×
              </span>
            </Chip>
          ))}
        </div>
      )}

      {!foraDoDia && (
        <div
          role="group"
          aria-label={t("Filtrar conversas")}
          data-testid="fita-de-filtro"
          className="fita fita-de-filtro mx-3.5 mt-1 mb-2 rounded-[22px_5px_22px_5px] [--fita-h:64px] max-md:[--fita-h:68px]"
        >
          {PEDACOS_DA_LISTA.map((pedaco) => {
            const { aba, cor } = pedaco;
            const ligado = value.tab === aba;
            const apagado = value.tab !== "all" && !ligado;
            return (
              <button
                key={aba}
                type="button"
                data-aba={aba}
                data-cor={apagado ? undefined : cor}
                aria-pressed={ligado}
                onClick={() => onChange(comAba(value, ligado ? "all" : aba))}
                className={cn(
                  apagado
                    ? "bg-surface-3 text-text-muted hover:bg-border"
                    : aba === "mine"
                      ? "bg-accent-900 text-white dark:bg-accent-300 dark:text-[#020a3a]"
                      : TOM_DA_FITA[cor],
                  !apagado && aba === "equipe" && "text-white",
                )}
              >
                <strong data-testid="contador-da-aba">{numeroDa(aba) ?? "–"}</strong>
                <span>{t(pedaco.rotulo)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

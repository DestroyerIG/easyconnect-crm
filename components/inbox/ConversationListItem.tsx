"use client";
import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { Check } from "@/lib/ui/icons";
import { ChannelLogo } from "@/components/inbox/ChannelLogo";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Fita } from "@/components/marca/Fita";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { channelBrand } from "@/lib/channels/presentation";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { horaCurta } from "@/lib/i18n/hora-curta";
import { partesDoTrecho } from "@/lib/inbox/busca-em-mensagens";
import { duracaoCurtaDaEspera, esperaDaConversa, STATUS_ENCERRADOS } from "@/lib/inbox/comando-da-conversa";
import { pedacosDaConversa } from "@/lib/inbox/fita-da-conversa";
import { comandoDaLinha } from "@/lib/inbox/grupos-da-lista";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { cn } from "@/lib/utils";

interface Props {
  conversation: ConversationWithContact;
  isSelected: boolean;
  onSelect: (id: string) => void;
  /** A pessoa perdeu o acesso: a prévia some antes da linha. */
  ocultarPrevia?: boolean;
  /** `false` = a organização não tem agente ligado (ver `comandoDaConversa`). */
  automaticoDaOrg?: boolean;
  /** Marcada na seleção em lote (#2484). */
  selecionado?: boolean;
  /** Presente = a linha tem caixa de marcação. */
  onAlternarSelecao?: (id: string) => void;
  /** Botão direito: marcar como lida ou não lida. */
  onMarcarLeitura?: (id: string, naoLida: boolean) => void;
  /** Alguém citou quem olha numa nota desta conversa (#2372). */
  mencionado?: boolean;
  /** Para destacar o trecho achado pela busca. */
  termoDaBusca?: string;
  /** Segurar a linha no celular entra no modo seleção (#5589). */
  onToqueLongo?: (id: string) => void;
  emModoSelecao?: boolean;
  /** Quem olha a lista: a fita diz "Você" nas conversas dele. */
  idDeQuemOlha?: string | null;
  /** Deslizar a linha no celular. Ausente = a linha não desliza. */
  acoesDoDeslize?: { assumir?: () => void; lida?: () => void; arquivar?: () => void };
  /** O instante da tela (#6512). Ausente = relógio local. */
  agora?: Date;
}

/** Largura de cada ação atrás da linha. */
const LARGURA_DA_ACAO = 84;

/**
 * AS ETIQUETAS SAÍRAM DO CARTÃO (passada 2 do visual, 16/12/2026): o protótipo
 * aprovado não as tem na lista. Elas continuam no cabeçalho da conversa (ao lado
 * do nome, decisão de 21/12), no painel do contato e no filtro da lista.
 */

function initials(name: string | null | undefined, fallback: string): string {
  const v = (name ?? "").trim();
  if (!v) return fallback.slice(0, 2).toUpperCase();
  const parts = v.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback.slice(0, 2).toUpperCase();
  if (parts.length === 1) return (parts[0] ?? "").slice(0, 2).toUpperCase();
  const first = parts[0]?.[0] ?? "";
  const last = parts[parts.length - 1]?.[0] ?? "";
  return (first + last).toUpperCase();
}

const UM_DIA_MS = 86_400_000;

/**
 * Uma conversa da lista: quem é, a última fala e a fita de quem cuidou.
 *
 * O tempo do canto responde à MESMA pergunta que ordena a lista (#464): numa
 * conversa à espera da equipe é há quanto tempo o cliente espera; nas outras, a
 * última mensagem.
 */
export function ConversationListItem({
  conversation,
  isSelected,
  onSelect,
  ocultarPrevia = false,
  automaticoDaOrg,
  selecionado = false,
  onAlternarSelecao,
  onMarcarLeitura,
  mencionado = false,
  termoDaBusca = "",
  onToqueLongo,
  emModoSelecao = false,
  idDeQuemOlha = null,
  acoesDoDeslize,
  agora: agoraDaTela,
}: Props) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  // #6512: o relógio vem do layout (instante do servidor na hidratação, do
  // navegador depois); só sem a prop — linha isolada em teste — usa o local.
  const agora = agoraDaTela ?? new Date();
  const c = conversation.contacts ?? null;
  const displayName = rotuloParaAEquipe(c, t);
  const phoneFallback = c?.phone_number ? phoneForDisplay(c.phone_number) : "??";
  const preview = ocultarPrevia ? "" : conversation.last_message_preview?.trim() || t("Sem mensagens");
  const unread = conversation.unread_count_for_assignee ?? 0;

  const marcaDoNumero = channelBrand(conversation.channel_sessions ?? null);
  const canalForaDoPadrao = marcaDoNumero !== null && marcaDoNumero !== "whatsapp";
  const { comando } = comandoDaLinha(conversation, automaticoDaOrg);
  const encerrada = STATUS_ENCERRADOS.has(conversation.status);
  const esperando = !encerrada && (comando.quem === "aguardando" || comando.quem === "ninguem");
  const desde = esperando ? esperaDaConversa(conversation) : conversation.last_message_at;
  const time = !desde
    ? ""
    : agora.getTime() - new Date(desde).getTime() < UM_DIA_MS
      ? duracaoCurtaDaEspera(desde, agora, t)
      : horaCurta(desde, localeDaData, agora);

  /** O que a fita diz em palavras: cor nunca é o único sinal. */
  const responsavel =
    comando.quem !== "humano"
      ? null
      : comando.userId === idDeQuemOlha
        ? t("você")
        : comando.nome?.trim() || t("a equipe");
  const situacao = encerrada
    ? responsavel
      ? t("Encerrada, atendida por {nome}").replace("{nome}", responsavel)
      : t("Encerrada")
    : esperando
      ? t("Cliente esperando a equipe")
      : responsavel
        ? t("Com {nome}").replace("{nome}", responsavel)
        : t("Com a IA");

  /**
   * TOQUE LONGO (#5589): ~450 ms com o dedo parado no cartão entra no modo
   * seleção e marca ESTA conversa, sem abrir.
   *
   * O clique disparado no fim do toque tem de ser engolido: sem o `ref`
   * `toqueLongoDisparado`, soltar o dedo abria a conversa que a pessoa acabou
   * de marcar. O `pointerType === "mouse"` é o que deixa o computador como
   * estava: lá o gesto de marcar continua sendo a caixa e o atalho de teclado.
   * `pointerType` indefinido (navegador sem PointerEvent) entra no toque — a
   * ausência não pode desligar a função no celular.
   */
  const timerDoToque = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toqueLongoDisparado = useRef(false);
  /** O ponteiro que começou o gesto: o `click` sozinho não diz se foi dedo ou mouse. */
  const ponteiroDoGesto = useRef<string | null>(null);

  const cancelarToqueLongo = useCallback(() => {
    if (timerDoToque.current !== null) {
      clearTimeout(timerDoToque.current);
      timerDoToque.current = null;
    }
  }, []);

  useEffect(() => cancelarToqueLongo, [cancelarToqueLongo]);

  const iniciarToqueLongo = useCallback(
    (evento: ReactPointerEvent<HTMLButtonElement>) => {
      ponteiroDoGesto.current = evento.pointerType;
      if (!onToqueLongo || evento.pointerType === "mouse") return;
      cancelarToqueLongo();
      toqueLongoDisparado.current = false;
      timerDoToque.current = setTimeout(() => {
        timerDoToque.current = null;
        toqueLongoDisparado.current = true;
        onToqueLongo(conversation.id);
      }, 450);
    },
    [onToqueLongo, conversation.id, cancelarToqueLongo],
  );

  // ─── O DESLIZE (`bindSwipe` do protótipo de celular) ─────────────────────
  const temAssumir = !!acoesDoDeslize?.assumir;
  const temEsquerda = !!(acoesDoDeslize?.lida || acoesDoDeslize?.arquivar);
  const larguraDaEsquerda =
    (acoesDoDeslize?.lida ? LARGURA_DA_ACAO : 0) + (acoesDoDeslize?.arquivar ? LARGURA_DA_ACAO : 0);
  const [deslize, setDeslize] = useState(0);
  const [arrastando, setArrastando] = useState(false);
  const gesto = useRef<{ x0: number; y0: number; dx: number; travado: boolean | null; ativo: boolean; base: number }>({
    x0: 0,
    y0: 0,
    dx: 0,
    travado: null,
    ativo: false,
    base: 0,
  });
  const fecharDeslize = useCallback(() => setDeslize(0), []);
  const aoTocar = (e: ReactPointerEvent) => {
    if (!acoesDoDeslize || e.pointerType !== "touch" || emModoSelecao) return;
    gesto.current = { x0: e.clientX, y0: e.clientY, dx: 0, travado: null, ativo: true, base: deslize };
  };
  const aoMover = (e: ReactPointerEvent) => {
    const g = gesto.current;
    if (!g.ativo) return;
    const mx = e.clientX - g.x0;
    const my = e.clientY - g.y0;
    if (g.travado === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
      g.travado = Math.abs(mx) > Math.abs(my);
      if (g.travado) {
        cancelarToqueLongo();
        setArrastando(true);
      }
    }
    if (!g.travado) return;
    g.dx = mx;
    setDeslize(Math.max(-larguraDaEsquerda, Math.min(temAssumir ? LARGURA_DA_ACAO : 0, g.base + mx)));
  };
  const aoSoltar = () => {
    const g = gesto.current;
    if (!g.ativo) return;
    g.ativo = false;
    setArrastando(false);
    if (!g.travado) return;
    setDeslize((x) => (x < -60 && temEsquerda ? -larguraDaEsquerda : x > 50 && temAssumir ? LARGURA_DA_ACAO : 0));
  };
  // O toque que termina um deslize (ou que fecha a linha aberta) não abre a conversa.
  const aoClicarCaptura = (e: ReactMouseEvent) => {
    const g = gesto.current;
    if (Math.abs(g.dx) > 8 || deslize !== 0) {
      e.preventDefault();
      e.stopPropagation();
      g.dx = 0;
      if (!g.ativo) fecharDeslize();
    }
  };
  const agir = (acao?: () => void) => () => {
    fecharDeslize();
    acao?.();
  };

  const [menuEm, setMenuEm] = useState<{ x: number; y: number } | null>(null);
  // No dedo, segurar a linha já é a seleção (#5589), e o Android dispara
  // `contextmenu` junto: sem isto os dois gestos abririam ao mesmo tempo.
  const ultimoPonteiro = useRef("mouse");
  const escolhendo = Boolean(onAlternarSelecao) && (emModoSelecao || selecionado);

  const linha = (
    <div
      style={acoesDoDeslize && deslize ? { transform: `translateX(${deslize}px)` } : undefined}
      onPointerDown={acoesDoDeslize ? aoTocar : undefined}
      onPointerMove={acoesDoDeslize ? aoMover : undefined}
      onPointerUp={acoesDoDeslize ? aoSoltar : undefined}
      onPointerCancel={acoesDoDeslize ? aoSoltar : undefined}
      onClickCapture={acoesDoDeslize ? aoClicarCaptura : undefined}
      className={cn(
        // A linha que desliza é opaca e só deixa rolar na vertical; o
        // horizontal é do gesto.
        acoesDoDeslize && "relative z-[1] bg-surface touch-pan-y max-md:transition-transform max-md:duration-[220ms]",
        acoesDoDeslize && arrastando && "max-md:transition-none",
        "group/linha relative flex w-full items-center",
      )}
      onPointerDownCapture={(e) => {
        ultimoPonteiro.current = e.pointerType;
      }}
      onContextMenu={
        onMarcarLeitura
          ? (e) => {
              if (onToqueLongo && ultimoPonteiro.current === "touch") return;
              e.preventDefault();
              const caixa = e.currentTarget.getBoundingClientRect();
              setMenuEm({ x: e.clientX - caixa.left, y: e.clientY - caixa.top });
            }
          : undefined
      }
    >
      {onMarcarLeitura && menuEm && (
        <DropdownMenu open onOpenChange={(aberto) => !aberto && setMenuEm(null)}>
          {/* Âncora sem tamanho no ponto do clique: o menu nasce onde o mouse está. */}
          <DropdownMenuTrigger asChild>
            <span
              aria-hidden
              className="pointer-events-none absolute h-0 w-0"
              style={{ left: menuEm.x, top: menuEm.y }}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
            <DropdownMenuItem onSelect={() => onMarcarLeitura(conversation.id, unread === 0)}>
              {unread === 0 ? t("Marcar como não lida") : t("Marcar como lida")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {/* A caixa mora FORA do botão da linha: marcar e abrir são gestos
          diferentes, e controle dentro de `<button>` é HTML inválido. No modo
          seleção ela toma o lugar do avatar; fora dele aparece sobre o avatar
          ao passar o ponteiro ou com o teclado. */}
      {onAlternarSelecao && (
        <button
          type="button"
          role="checkbox"
          aria-checked={selecionado}
          aria-label={t("Selecionar conversa")}
          title={t("Selecionar conversa")}
          data-testid={`selecao-em-lote-${conversation.id}`}
          data-escolhendo={escolhendo ? "" : undefined}
          onClick={() => onAlternarSelecao(conversation.id)}
          className={cn(
            "absolute top-1/2 left-[22px] z-10 flex -translate-y-1/2 after:absolute after:-inset-[11px] after:content-[''] after:pointer-events-none data-[escolhendo]:after:pointer-events-auto size-[22px] items-center justify-center rounded-[3px_8px_3px_8px] border-[1.5px] transition-[opacity,background-color]",
            !escolhendo && "opacity-0 group-hover/linha:opacity-100 focus-visible:opacity-100 md:pointer-coarse:opacity-100",
            "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent",
            selecionado
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border-control bg-surface hover:bg-surface-elevated",
          )}
        >
          {selecionado && <Check size={14} weight="bold" aria-hidden />}
        </button>
      )}
      <button
        type="button"
        data-conversation-id={conversation.id}
        onClick={() => {
          const ponteiro = ponteiroDoGesto.current;
          ponteiroDoGesto.current = null;
          if (toqueLongoDisparado.current) {
            toqueLongoDisparado.current = false;
            return;
          }
          // No modo seleção, tocar a linha marca em vez de abrir.
          if (emModoSelecao && onAlternarSelecao && ponteiro !== null && ponteiro !== "mouse") {
            onAlternarSelecao(conversation.id);
            return;
          }
          onSelect(conversation.id);
        }}
        onPointerDown={iniciarToqueLongo}
        onPointerUp={cancelarToqueLongo}
        onPointerLeave={cancelarToqueLongo}
        onPointerCancel={cancelarToqueLongo}
        aria-current={isSelected ? "true" : undefined}
        className={cn(
          "grid min-w-0 flex-1 grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-x-[11px] gap-y-0.5 px-4 py-[13px] text-left transition-colors",
          "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset",
          isSelected || selecionado
            ? "bg-accent-50 ring-1 ring-accent-200 ring-inset dark:bg-accent-300/12 dark:ring-accent-300/30"
            : "hover:bg-surface-elevated",
        )}
      >
        <span className={cn("relative row-span-3 self-center", escolhendo && "invisible")}>
          <Avatar className="size-[34px] rounded-[50%_50%_50%_12px]">
            {c?.avatar_storage_path && !c?.is_anonymized ? (
              <AvatarImage src={`/api/v1/contacts/${c.id}/avatar`} alt="" className="object-cover" />
            ) : null}
            <AvatarFallback
              className="rounded-[inherit] bg-surface-elevated font-display text-sm font-semibold text-text-muted"
              style={estiloDoAvatar(c?.is_anonymized ? null : c?.id)}
            >
              {initials(displayName, phoneFallback)}
            </AvatarFallback>
          </Avatar>
          {/* O selo do canal só aparece quando ele NÃO é o de sempre (WhatsApp):
              repetido em toda linha ele não informa nada. */}
          {canalForaDoPadrao && (
            <ChannelLogo
              channel={conversation.channel_sessions ?? null}
              size={11}
              className="absolute -right-1 -bottom-1 size-4 rounded-full bg-surface"
            />
          )}
        </span>
        <span className="flex min-w-0 items-center gap-[7px]">
          <span
            className={cn(
              "truncate text-[15px] leading-snug font-[650] text-text",
              c?.is_anonymized && "font-normal text-text-muted italic",
            )}
          >
            {displayName}
          </span>
          {unread > 0 && (
            <span
              role="img"
              data-testid="nao-lida"
              aria-label={unread === 1 ? t("1 mensagem não lida") : t("{n} mensagens não lidas").replace("{n}", String(unread))}
              className="size-[9px] shrink-0 rounded-[2px_5px_2px_5px] bg-espera"
            />
          )}
          {conversation.is_group && (
            <Badge variant="secondary" className="h-[18px] shrink-0 px-1.5 text-xs">
              {t("Grupo")}
            </Badge>
          )}
          {c?.is_blocked && (
            <Badge variant="destructive" className="h-[18px] shrink-0 px-1.5 text-xs">
              {t("Bloqueado")}
            </Badge>
          )}
          {mencionado && (
            <Badge
              variant="default"
              data-testid="selo-mencionado"
              title={t("Você foi mencionado")}
              className="h-[18px] shrink-0 px-1.5 text-xs font-normal"
            >
              {t("Mencionado")}
            </Badge>
          )}
        </span>
        <time
          dateTime={desde ?? undefined}
          className="shrink-0 text-[13px] text-text-muted tabular-nums"
          title={esperando ? t("Desde quando o cliente espera resposta") : undefined}
        >
          {time}
        </time>
        <span className="col-span-2 truncate text-sm text-text-muted">{preview}</span>
        {conversation.busca_em_mensagem?.trecho ? (
          <span
            data-testid={`trecho-da-busca-${conversation.id}`}
            className="col-span-2 col-start-2 line-clamp-2 text-[13px] leading-snug text-text-muted"
          >
            <span className="font-semibold text-accent">{t("Encontrado numa mensagem anterior")}: </span>
            {partesDoTrecho(conversation.busca_em_mensagem.trecho, termoDaBusca).map((parte, indice) =>
              parte.casa ? (
                <strong key={indice} className="font-semibold text-text">
                  {parte.texto}
                </strong>
              ) : (
                <span key={indice}>{parte.texto}</span>
              ),
            )}
          </span>
        ) : null}
        <span className="col-span-2 col-start-2 mt-1 block" data-testid="quem-atende" data-quem={encerrada ? "encerrada" : comando.quem} title={situacao}>
          <Fita
            className="[--fita-h:8px]"
            descricao={situacao}
            pedacos={pedacosDaConversa(conversation, comando.quem, agora)}
          />
        </span>
      </button>
    </div>
  );
  if (!acoesDoDeslize) return linha;
  return (
    // `.row-wrap` + `.row-actions` do protótipo: as ações moram ATRÁS da linha
    // e aparecem quando ela anda. Só no celular (abaixo de `md`).
    <div
      className="relative overflow-hidden"
      data-deslize={deslize === 0 ? undefined : deslize > 0 ? "direita" : "esquerda"}
    >
      <div className="absolute inset-0 flex justify-between md:hidden" aria-hidden={deslize === 0}>
        <div className="flex">
          {temAssumir && (
            <button
              type="button"
              tabIndex={deslize > 0 ? 0 : -1}
              onClick={agir(acoesDoDeslize.assumir)}
              className="flex w-[84px] flex-col items-center justify-center gap-1 bg-accent-600 text-[13px] font-semibold text-white"
            >
              <IconeDoMenu nome="hand" className="size-[22px]" />
              {t("Assumir")}
            </button>
          )}
        </div>
        <div className="flex">
          {acoesDoDeslize.lida && (
            <button
              type="button"
              tabIndex={deslize < 0 ? 0 : -1}
              onClick={agir(acoesDoDeslize.lida)}
              className="flex w-[84px] flex-col items-center justify-center gap-1 bg-[#3a4a86] text-[13px] font-semibold text-white"
            >
              <IconeDoMenu nome="checks" className="size-[22px]" />
              {t("Lida")}
            </button>
          )}
          {acoesDoDeslize.arquivar && (
            <button
              type="button"
              tabIndex={deslize < 0 ? 0 : -1}
              onClick={agir(acoesDoDeslize.arquivar)}
              className="flex w-[84px] flex-col items-center justify-center gap-1 bg-accent-900 text-[13px] font-semibold text-white"
            >
              <IconeDoMenu nome="archive" className="size-[22px]" />
              {t("Arquivar")}
            </button>
          )}
        </div>
      </div>
      {linha}
    </div>
  );
}

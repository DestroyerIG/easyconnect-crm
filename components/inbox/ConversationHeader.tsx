"use client";

import { VagaDoAssistente } from "@/components/assistente-gerencial/VagaDoAssistente";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { useT } from "@/hooks/i18n/useT";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CaretLeft, Check, Phone } from "@/lib/ui/icons";
import { Fita } from "@/components/marca/Fita";
import { useVoiceCall } from "@/components/voice/VoiceCallContext";
import { useVoiceSessionStatus } from "@/hooks/voice/useVoiceSessionStatus";
import { useMarcarComoExemplo } from "@/hooks/inbox/useMarcarComoExemplo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useTelaDeCelular } from "@/lib/ui/tela-larga";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { NovaTarefaDaConversa } from "@/components/inbox/NovaTarefaDaConversa";
import { useClaimConversation } from "@/hooks/inbox/useClaimConversation";
import { useReleaseConversation } from "@/hooks/inbox/useReleaseConversation";
import { useMarkPersonalContact, useUnmarkPersonalContact } from "@/hooks/contacts/usePersonalContact";
import { ROLE_RANK } from "@/lib/auth/types";
import { useArchiveConversation, useCloseConversation, useReopenConversation } from "@/hooks/inbox/useCloseConversation";
import { useResumeAiAttendance } from "@/hooks/inbox/useResumeAiAttendance";
import { usePauseAiAttendance } from "@/hooks/inbox/usePauseAiAttendance";
import { useIaComDono } from "@/hooks/inbox/useIaComDono";
import { ROTULO_DO_MOTIVO, comandoDaConversa } from "@/lib/inbox/comando-da-conversa";
import { pedacosDaConversa, textoDoPedaco } from "@/lib/inbox/fita-da-conversa";
import { useSituacaoDaConversa } from "@/components/inbox/useSituacaoDaConversa";
import { ReassignDialog } from "@/components/inbox/ReassignDialog";
import { DialogoLembrar, ItemLembrar } from "@/components/inbox/SnoozeButton";
import { DialogoDeConvite, ParticipantesDaConversa } from "@/components/inbox/ParticipantesDaConversa";
import { DialogoMoverParaFila, ItemMoverParaFila, podeMoverParaFila } from "@/components/inbox/MoverParaFila";
import { DialButton } from "@/components/voice/DialButton";
import { VideoCallButton } from "@/components/inbox/VideoCallButton";
import { ItemReservarServico, ReservarServicoNaConversa } from "@/components/agenda/ReservarServicoNaConversa";
import { motivoDoContato } from "@/lib/inbox/motivo-do-envio-bloqueado";
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { conversaSemMensagemDireta } from "@/lib/inbox/travas-do-composer";

interface Props {
  conversation: ConversationWithContact;
  onBuscar?: () => void;
  buscaAberta?: boolean;
  /** A busca dentro da conversa ocupa o lugar da fita (`BuscaNaConversa`). */
  campoDeBusca?: ReactNode;
  botaoBuscaRef?: RefObject<HTMLButtonElement | null>;
  onAbrirConversa?: (id: string) => void;
  /** A PORTA DA FICHA (#4822): o estado e a gaveta são do `InboxLayout`. */
  onAbrirFicha?: (porta: HTMLElement) => void;
  fichaAberta?: boolean;
  onMarcarNaoLida?: (id: string) => void;
  onSelecionarVarias?: () => void;
  onAtalhos?: () => void;
  onVoltar?: () => void;
  /** Nome do agente que falou por último, quando as mensagens o trazem. */
  nomeDaIa?: string | null;
  agora?: Date;
}

const BOTAO = "h-11 shrink-0 px-[13px] text-sm lg:h-[34px]";
const PORTA_DA_IDENTIDADE =
  "flex min-w-0 max-w-full items-center rounded-sm text-left text-inherit no-underline max-md:min-h-11 hover:text-cta-forte focus-visible:outline-2 focus-visible:outline-offset-2";

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return (partes[0] ?? "").slice(0, 2).toUpperCase();
  return ((partes[0]?.[0] ?? "") + (partes[partes.length - 1]?.[0] ?? "")).toUpperCase();
}

/**
 * "Ligar": pelo navegador quando a organização tem voz pareada, senão pelo
 * aparelho (`tel:`). Contato sem telefone não ganha botão que não faz nada.
 */
function BotaoLigar({ contactId, telefone }: { contactId: string; telefone: string | null }) {
  const t = useT();
  const { data: voz } = useVoiceSessionStatus();
  if (!telefone) return null;
  if (voz?.configured && voz.paired) return <BotaoLigarPeloNavegador contactId={contactId} />;
  return (
    <Button asChild variant="outline" className={cn(BOTAO, "max-md:hidden")} data-testid="acao-ligar">
      <a href={`tel:+${telefone.replace(/\D/g, "")}`} title={t("Liga para o telefone deste contato pelo aparelho.")}>
        <Phone aria-hidden />
        {t("Ligar")}
      </a>
    </Button>
  );
}

function BotaoLigarPeloNavegador({ contactId }: { contactId: string }) {
  const t = useT();
  const { call, startCall } = useVoiceCall();
  return (
    <Button
      variant="outline"
      className={cn(BOTAO, "max-md:hidden")}
      data-testid="acao-ligar"
      disabled={!!call && call.status !== "ended"}
      title={t("Liga para o telefone deste contato pelo navegador.")}
      onClick={() => void startCall(contactId)}
    >
      <Phone aria-hidden />
      {t("Ligar")}
    </Button>
  );
}

/** No celular a ligação mora no menu. */
function ItemLigar({ contactId, telefone }: { contactId: string; telefone: string }) {
  const t = useT();
  const { data: voz } = useVoiceSessionStatus();
  if (voz?.configured && voz.paired) return <DialButton contactId={contactId} hasPhone comoItemDeMenu />;
  return (
    <DropdownMenuItem asChild>
      <a href={`tel:+${telefone.replace(/\D/g, "")}`} data-testid="acao-ligar-menu">
        {t("Ligar")}
      </a>
    </DropdownMenuItem>
  );
}

function GrupoDoMenu({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <DropdownMenuGroup className="break-inside-avoid max-md:border-t max-md:border-border max-md:pt-1 max-md:first:border-t-0">
      <DropdownMenuLabel className="px-3 pt-2.5 pb-1 font-display text-sm font-semibold text-text-muted">{titulo}</DropdownMenuLabel>
      {children}
    </DropdownMenuGroup>
  );
}

/**
 * Digitação em andamento? A tecla `Ctrl+F` busca na conversa, mas dentro de um
 * campo ela continua sendo do navegador (issue #3003).
 */
function focoEstaEmCampoDeTexto(): boolean {
  const alvo = document.activeElement;
  if (!(alvo instanceof HTMLElement)) return false;
  if (alvo.isContentEditable) return true;
  return alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.tagName === "SELECT";
}

/** Há diálogo aberto por cima? O atalho não abre a busca atrás dele. */
function haDialogoAberto(): boolean {
  return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
}

/**
 * O TOPO DA CONVERSA: nome, Ligar, a ação que resolve a situação de agora
 * (Assumir, Fechar ou Reabrir), o menu "…" e a FITA, que conta quem cuidou e
 * quanto o cliente esperou. O que pede decisão fica no rodapé (`AvisosDaConversa`).
 */
export function ConversationHeader({
  conversation,
  onAbrirConversa,
  onBuscar,
  buscaAberta,
  campoDeBusca,
  botaoBuscaRef,
  onAbrirFicha,
  fichaAberta,
  onMarcarNaoLida,
  onSelecionarVarias,
  onAtalhos,
  onVoltar,
  nomeDaIa = null,
  agora: agoraDaTela,
}: Props) {
  const t = useT();
  const celular = useTelaDeCelular();
  const [agoraProprio] = useState(() => new Date());
  const agora = agoraDaTela ?? agoraProprio;
  const { alternar: alternarExemplo } = useMarcarComoExemplo();
  const exemploMarcado = Boolean(conversation.usable_for_rag);
  const { user, activeOrg } = useAuth();
  const claim = useClaimConversation();
  const release = useReleaseConversation();
  const close = useCloseConversation();
  const reopen = useReopenConversation();
  const arquivar = useArchiveConversation();
  const retomar = useResumeAiAttendance();
  const pausar = usePauseAiAttendance();
  const iaComDono = useIaComDono();
  const [reassignOpen, setReassignOpen] = useState(false);
  const [confirmFecharOpen, setConfirmFecharOpen] = useState(false);
  // Nasce em "devolver": quem fecha uma conversa resolvida quer o cliente de
  // volta no automático. Quem discorda desliga a chave.
  const [devolverAoFechar, setDevolverAoFechar] = useState(true);
  const [confirmArquivarOpen, setConfirmArquivarOpen] = useState(false);
  const [confirmPessoalOpen, setConfirmPessoalOpen] = useState(false);
  const [conviteAberto, setConviteAberto] = useState(false);
  const [reservaAberta, setReservaAberta] = useState(false);
  const [filaAberta, setFilaAberta] = useState(false);
  const [tarefaAberta, setTarefaAberta] = useState(false);
  const [lembrarAberto, setLembrarAberto] = useState(false);

  const c = conversation.contacts ?? null;
  const status = conversation.status;
  const situacao = useSituacaoDaConversa(conversation);
  const { comando, automaticoAtivo, travaVigente, motivo, fatos, encerrada, minha: isMineAssigned, podeAssumir, iaConduz } = situacao;
  const plataforma = user.is_platform_admin && !user.support;
  const temPapel = (papel: "agent" | "manager") =>
    plataforma || (activeOrg != null && ROLE_RANK[activeOrg.role] >= ROLE_RANK[papel]);
  const podeCriarTarefa = temPapel("agent");
  const podeMarcarPessoal = temPapel("manager");
  const podeConvidar = isMineAssigned || temPapel("manager");
  const podeReservar =
    !conversation.is_group && !!c?.id && activeOrg != null && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent;
  const contatoTravadoComEquipe = c?.force_human === true;
  const displayName = rotuloParaAEquipe(c, t);
  const primeiroNome = displayName.split(/\s+/)[0] ?? displayName;
  const ehPessoal = c?.is_personal === true;
  const marcarPessoal = useMarkPersonalContact(c?.id ?? "");
  const desmarcarPessoal = useUnmarkPersonalContact(c?.id ?? "");
  // O cabeçalho do acesso de suporte só-leitura não tem ação nenhuma, então
  // também não toma o Ctrl+F do navegador.
  const leituraSo = user.support?.access_mode === "support_readonly";

  useEffect(() => {
    if (!onBuscar || leituraSo) return;
    const abrir = onBuscar;
    function aoTeclar(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "f") return;
      if (focoEstaEmCampoDeTexto() || haDialogoAberto()) return;
      event.preventDefault();
      if (buscaAberta) return;
      abrir();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onBuscar, buscaAberta, leituraSo]);

  // "Liberar" só promete o automático de volta quando ele de fato volta.
  const liberarDevolveAoAutomatico =
    comandoDaConversa({
      ...fatos,
      status: "open",
      assigned_to_user_id: null,
      assigned_to_user_name: null,
      assignee_kind: null,
      bot_silenced_until: conversation.last_handoff_at ? fatos.bot_silenced_until : null,
    }).comando.quem === "automatico";
  const podeDevolver = travaVigente && !conversaSemMensagemDireta(conversation);
  const podePausar = automaticoAtivo && !encerrada && conversation.assigned_to_user_id !== null;
  const modoLigado = conversation.metadata?.ai_com_dono === true;
  const podeModoIaComDono =
    !encerrada &&
    conversation.assigned_to_user_id !== null &&
    fatos.force_human !== true &&
    fatos.is_blocked !== true;

  // O menu devolve o foco ao "…" ao fechar; abrir a busca por ele levaria o foco
  // para longe do campo recém-aberto.
  const abrindoBuscaRef = useRef(false);
  const nomeRef = useRef<HTMLButtonElement | null>(null);
  const assumir = () =>
    claim.mutate({ conversation_id: conversation.id, expected_assignee: conversation.assigned_to_user_id });
  const reabrir = () =>
    reopen.mutate({ conversation_id: conversation.id, expected_revision: conversation.service_revision });
  const pedirParaFechar = () => {
    setDevolverAoFechar(true);
    setConfirmFecharOpen(true);
  };
  const hrefMarcarHorario =
    c?.id && !conversation.is_group ? `/app/agenda?contato=${c.id}&conversa=${conversation.id}` : null;

  /**
   * Com a coluna da ficha na tela, o clique a mostra e entrega o foco nela, em vez
   * de abrir a gaveta por cima da mesma ficha.
   */
  const abrirFicha = (alvo: HTMLElement) => {
    if (!onAbrirFicha) return;
    const coluna = document.querySelector<HTMLElement>('[data-testid="ficha-em-coluna"]');
    if (coluna && coluna.getClientRects().length > 0) {
      coluna.scrollIntoView({ block: "nearest" });
      coluna.querySelector<HTMLElement>("a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])")?.focus();
      return;
    }
    onAbrirFicha(alvo);
  };

  const tituloDaPorta = `${t("Ver dados de")} ${displayName}`;
  const textoDaPorta = (
    <>
      <span className="sr-only">{t("Ver dados de")} </span>
      <h2 className="min-w-0 truncate font-display text-[23px] leading-tight font-semibold max-md:text-[19px]" title={displayName}>
        {displayName}
      </h2>
    </>
  );
  const porta = onAbrirFicha ? (
    <button
      ref={nomeRef}
      type="button"
      className={PORTA_DA_IDENTIDADE}
      data-testid="acao-abrir-ficha"
      title={tituloDaPorta}
      aria-haspopup="dialog"
      aria-expanded={fichaAberta ?? false}
      onClick={(e) => abrirFicha(e.currentTarget)}
    >
      {textoDaPorta}
    </button>
  ) : c?.id ? (
    <Link href={`/app/contacts/${c.id}`} className={PORTA_DA_IDENTIDADE} title={tituloDaPorta}>
      {textoDaPorta}
    </Link>
  ) : (
    <span className={PORTA_DA_IDENTIDADE}>{textoDaPorta}</span>
  );

  if (leituraSo)
    return (
      <header
        data-testid="cabecalho-da-conversa"
        className="flex items-center justify-between gap-3 border-b border-border bg-surface px-[22px] py-3.5 max-md:px-3.5"
      >
        <strong className="min-w-0 truncate font-display text-[23px] font-semibold max-md:text-[19px]">{displayName}</strong>
        <span className="shrink-0 text-sm text-text-muted">
          {encerrada ? t("Fechada") : t("Aberta")}, {t("somente leitura")}
        </span>
      </header>
    );

  const quemNaFita = {
    ia: nomeDaIa,
    dono: comando.quem === "humano" ? (comando.nome ?? null) : null,
    minha: isMineAssigned,
    iaConduz,
  };
  const pedacos = conversation.is_group
    ? [{ cor: "equipe" as const, peso: 1, texto: t("Grupo") }]
    : pedacosDaConversa(conversation, comando.quem, agora, true).map((p) => ({
        cor: p.cor,
        peso: p.peso,
        texto: textoDoPedaco(p, quemNaFita, agora, t),
      }));
  // O motivo da IA estar calada não ocupa a tela: quem lê com leitor de tela
  // ouve, e quem passa o mouse na fita vê.
  const porque = !encerrada && motivo !== null ? t(ROTULO_DO_MOTIVO[motivo]) : null;
  const iaJunto = podeModoIaComDono && modoLigado && motivo === null ? t("IA com o dono") : null;

  return (
    <div className="flex shrink-0 flex-col">
      <div
        data-testid="cabecalho-da-conversa"
        className="relative z-[6] border-b border-border bg-surface px-[22px] pt-3.5 pb-3 max-md:px-3.5 max-md:py-3"
      >
        <div className="mb-[11px] flex items-center gap-3 max-md:gap-2">
          {onVoltar && (
            <button
              type="button"
              onClick={onVoltar}
              aria-label={t("Voltar para a lista")}
              data-testid="voltar-para-a-lista"
              className="quina-p -ml-2 grid size-11 shrink-0 place-items-center text-cta-forte md:hidden"
            >
              <CaretLeft size={22} aria-hidden />
            </button>
          )}
          <div data-testid="identidade-da-conversa" className="flex min-w-0 flex-1 items-center gap-3">
            {/* A foto é toque também, mas não é um segundo botão com o mesmo nome:
                repassa o clique para o nome, que é a porta de verdade. */}
            <span
              data-testid="avatar-da-conversa"
              className={cn("shrink-0 max-md:hidden", onAbrirFicha && "cursor-pointer")}
              onClick={onAbrirFicha ? () => nomeRef.current && abrirFicha(nomeRef.current) : undefined}
            >
              <Avatar className="size-[34px] rounded-[50%_50%_50%_12px]">
                {c?.avatar_storage_path && !c?.is_anonymized ? (
                  <AvatarImage src={`/api/v1/contacts/${c.id}/avatar`} alt="" className="object-cover" />
                ) : null}
                <AvatarFallback
                  className="rounded-[inherit] bg-surface-elevated text-sm font-semibold text-text-muted"
                  style={estiloDoAvatar(c?.is_anonymized ? null : c?.id)}
                >
                  {iniciais(displayName)}
                </AvatarFallback>
              </Avatar>
            </span>
            {porta}
          </div>
          <div className="flex shrink-0 items-center gap-3 max-md:gap-2">
            <ParticipantesDaConversa
              conversationId={conversation.id}
              podeConvidar={podeConvidar}
              atendenteId={user.id}
              modo="presenca"
            />
            <span className="contents md:hidden">
              <VagaDoAssistente />
            </span>
            {onAbrirFicha && (
              <Button
                variant="outline"
                className={cn(BOTAO, "md:hidden")}
                data-testid="acao-ficha-no-celular"
                aria-haspopup="dialog"
                aria-expanded={fichaAberta ?? false}
                onClick={(e) => abrirFicha(e.currentTarget)}
              >
                {t("Ficha")}
              </Button>
            )}
            {!conversation.is_group && c?.id && <BotaoLigar contactId={c.id} telefone={c.phone_number ?? null} />}
            {encerrada ? (
              <Button className={BOTAO} data-testid="acao-reabrir" disabled={reopen.isPending} onClick={reabrir}
                title={t("Reabre o atendimento desta conversa, que estava encerrada.")}>
                {t("Reabrir")}
              </Button>
            ) : podeAssumir ? (
              <Button className={BOTAO} data-testid="acao-assumir" disabled={claim.isPending} onClick={assumir}
                title={t("Você passa a responder esta conversa e o atendimento automático para aqui.")}>
                {t("Assumir")}
              </Button>
            ) : (
              <Button className={BOTAO} data-testid="acao-fechar" disabled={close.isPending} onClick={pedirParaFechar}
                title={t("Encerra o atendimento. Depois você pode reabrir a conversa.")}>
                {t("Fechar")}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  ref={botaoBuscaRef}
                  variant="outline"
                  className="size-11 shrink-0 p-0"
                  aria-label={t("Mais ações da conversa")}
                  title={t("Mais ações da conversa")}
                  data-testid="menu-de-acoes"
                >
                  <span aria-hidden className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <i key={i} className="size-[5px] rounded-full bg-current" />
                    ))}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={6}
                className={cn(
                  "quina p-2 md:w-[270px] lg:w-[520px] lg:columns-2 lg:gap-3",
                  // As linhas do protótipo não têm ícone; o visto do que está ligado fica.
                  "[&_[role^=menuitem]]:quina-p [&_[role^=menuitem]]:min-h-[42px] [&_[role^=menuitem]]:px-3 [&_[role^=menuitem]]:font-medium [&_[role^=menuitem]:focus]:bg-cta-leve",
                  "[&_[role^=menuitem]>svg:first-child]:hidden [&_[role=separator]]:hidden",
                )}
                data-testid="menu-de-acoes-conteudo"
                data-folha-no-celular=""
                onCloseAutoFocus={(e) => {
                  if (abrindoBuscaRef.current) {
                    abrindoBuscaRef.current = false;
                    e.preventDefault();
                  }
                }}
              >
                <GrupoDoMenu titulo={t("Atendimento")}>
                  {!encerrada && (
                    <DropdownMenuItem
                      data-testid="acao-transferir"
                      title={t("Passa esta conversa para outro atendente. Se houver outro número conectado, dá para continuar o atendimento por ele.")}
                      onSelect={() => setReassignOpen(true)}
                    >
                      {t("Transferir")}
                    </DropdownMenuItem>
                  )}
                  <ItemMoverParaFila encerrada={encerrada} onAbrir={() => setFilaAberta(true)} />
                  {podeConvidar && (
                    <DropdownMenuItem
                      data-testid="convidar-participante"
                      title={t("Convida um colega para atender junto — o responsável pela conversa não muda.")}
                      onSelect={() => setConviteAberto(true)}
                    >
                      {t("Convidar colega")}
                    </DropdownMenuItem>
                  )}
                  {podeDevolver && (
                    <DropdownMenuItem
                      data-testid="devolver-ao-automatico"
                      disabled={retomar.isPending}
                      title={
                        motivo === "contato_travado"
                          ? t("Religa o atendimento automático para este cliente — vale para todas as conversas dele.")
                          : t("Devolve esta conversa ao atendimento automático.")
                      }
                      onSelect={() => retomar.mutate({ conversation_id: conversation.id })}
                    >
                      {t("Devolver para a IA")}
                    </DropdownMenuItem>
                  )}
                  {podePausar && (
                    <DropdownMenuItem
                      data-testid="pausar-o-automatico"
                      disabled={pausar.isPending}
                      title={t("O atendimento automático para nesta conversa. O dono não muda.")}
                      onSelect={() => pausar.mutate({ conversation_id: conversation.id })}
                    >
                      {t("Pausar a IA")}
                    </DropdownMenuItem>
                  )}
                  {podeModoIaComDono && (
                    <DropdownMenuItem
                      role="menuitemcheckbox"
                      aria-checked={modoLigado}
                      disabled={iaComDono.isPending}
                      data-testid="ia-com-o-dono"
                      title={
                        modoLigado
                          ? t("Desliga a IA nesta conversa. Ela volta a ficar calada e continua sua.")
                          : t("A IA responde esta conversa sem tirar o dono de você. Se ela passar para uma pessoa, a conversa continua com o mesmo atendente.")
                      }
                      onSelect={() => iaComDono.mutate({ conversation_id: conversation.id, ligado: !modoLigado })}
                    >
                      <span>{t("IA com o dono")}</span>
                      {modoLigado && <Check size={16} aria-hidden className="ml-auto" />}
                    </DropdownMenuItem>
                  )}
                  {isMineAssigned && (
                    <DropdownMenuItem
                      data-testid="acao-liberar"
                      disabled={release.isPending}
                      title={
                        liberarDevolveAoAutomatico
                          ? t("Solta esta conversa: ela fica sem dono e o atendimento automático volta a responder.")
                          : t("Solta esta conversa: ela fica sem dono e volta para a fila, esperando um atendente.")
                      }
                      onSelect={() => release.mutate({ conversation_id: conversation.id })}
                    >
                      {t("Liberar conversa")}
                    </DropdownMenuItem>
                  )}
                  {!encerrada && (
                    <ItemLembrar
                      conversationId={conversation.id}
                      snoozeUntil={conversation.snooze_until ?? null}
                      onAbrir={() => setLembrarAberto(true)}
                    />
                  )}
                </GrupoDoMenu>
                <GrupoDoMenu titulo={conversation.is_group ? t("Grupo") : t("Cliente")}>
                  {celular && !conversation.is_group && c?.id && c.phone_number && (
                    <ItemLigar contactId={c.id} telefone={c.phone_number} />
                  )}
                  {c?.id && (
                    <DropdownMenuItem asChild>
                      <Link href={`/app/contacts/${c.id}`} data-testid="acao-ver-contato" title={t("Abre a ficha completa deste contato.")}>
                        {t("Ver contato")}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {!conversation.is_group && c?.id && (
                    <DropdownMenuItem asChild>
                      <Link
                        href={`/app/contacts/${c.id}/lead-aberto`}
                        data-testid="acao-abrir-lead"
                        title={t("Abre o negócio aberto deste contato no funil.")}
                      >
                        {t("Abrir negócio")}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {hrefMarcarHorario && (
                    <DropdownMenuItem asChild>
                      <Link
                        href={hrefMarcarHorario}
                        data-testid="acao-marcar-horario"
                        title={t("Abre a agenda já com este contato para marcar um compromisso.")}
                      >
                        {t("Marcar horário")}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {podeReservar && <ItemReservarServico onSelect={() => setReservaAberta(true)} />}
                  {c?.id && podeCriarTarefa && (
                    <DropdownMenuItem
                      data-testid="acao-criar-tarefa"
                      title={t("Cria uma tarefa para este atendimento com prazo e responsável")}
                      onSelect={() => setTarefaAberta(true)}
                    >
                      {t("Criar tarefa")}
                    </DropdownMenuItem>
                  )}
                  <VideoCallButton
                    conversationId={conversation.id}
                    provider={conversation.channel_sessions?.provider ?? null}
                    lastInboundAt={conversation.last_inbound_at}
                    agora={agoraDaTela}
                    bloqueio={motivoDoContato(c, t)}
                    encerrada={status === "closed"}
                    comoItemDeMenu
                  />
                </GrupoDoMenu>
                <GrupoDoMenu titulo={t("Organizar")}>
                  {onBuscar && (
                    <DropdownMenuItem
                      data-testid="buscar-na-conversa"
                      aria-expanded={buscaAberta}
                      title={t("Procura um texto nas mensagens já carregadas desta conversa.")}
                      onSelect={() => {
                        abrindoBuscaRef.current = true;
                        onBuscar();
                      }}
                    >
                      {t("Buscar nesta conversa")}
                    </DropdownMenuItem>
                  )}
                  {onMarcarNaoLida && (
                    <DropdownMenuItem data-testid="acao-marcar-nao-lida" onSelect={() => onMarcarNaoLida(conversation.id)}>
                      {t("Marcar como não lida")}
                    </DropdownMenuItem>
                  )}
                  {podeCriarTarefa && (
                    <DropdownMenuItem
                      data-testid="acao-exemplo-ia"
                      aria-pressed={exemploMarcado}
                      title={
                        exemploMarcado
                          ? t("O agente deixa de usar este atendimento como exemplo.")
                          : t("O agente passa a usar este atendimento como exemplo de resposta.")
                      }
                      onSelect={() => alternarExemplo(conversation.id, !exemploMarcado)}
                    >
                      {exemploMarcado ? t("Deixar de usar como exemplo") : t("Usar como exemplo para a IA")}
                    </DropdownMenuItem>
                  )}
                  {temPapel("agent") && (
                    <DropdownMenuItem asChild>
                      <a
                        href={`/api/v1/conversations/${conversation.id}/export?formato=pdf`}
                        download
                        data-testid="exportar-conversa"
                        title={t("Baixa o histórico desta conversa em PDF, datado e em ordem, para arquivar. Notas internas não entram.")}
                      >
                        {t("Baixar em PDF")}
                      </a>
                    </DropdownMenuItem>
                  )}
                  {podeMarcarPessoal && c?.id && !ehPessoal && (
                    <DropdownMenuItem
                      data-testid="marcar-pessoal"
                      disabled={marcarPessoal.isPending}
                      title={t("Tira este contato da operação: a conversa sai do inbox.")}
                      onSelect={() => setConfirmPessoalOpen(true)}
                    >
                      {t("Marcar como pessoal")}
                    </DropdownMenuItem>
                  )}
                  {podeMarcarPessoal && c?.id && ehPessoal && (
                    <DropdownMenuItem
                      data-testid="desmarcar-pessoal"
                      disabled={desmarcarPessoal.isPending}
                      title={t("Devolve este contato à operação: a conversa volta ao inbox.")}
                      onSelect={() => desmarcarPessoal.mutate()}
                    >
                      {t("Desmarcar pessoal")}
                    </DropdownMenuItem>
                  )}
                  {onSelecionarVarias && (
                    <DropdownMenuItem data-testid="acao-selecionar-varias" onSelect={onSelecionarVarias}>
                      {t("Selecionar várias conversas")}
                    </DropdownMenuItem>
                  )}
                  {onAtalhos && !celular && (
                    <DropdownMenuItem data-testid="acao-atalhos" onSelect={onAtalhos}>
                      {t("Atalhos do teclado")}
                    </DropdownMenuItem>
                  )}
                </GrupoDoMenu>
                {status !== "archived" && (
                  <GrupoDoMenu titulo={t("Encerrar")}>
                    {!encerrada && (
                      <DropdownMenuItem
                        data-testid="acao-fechar-menu"
                        disabled={close.isPending}
                        title={t("Encerra o atendimento. Depois você pode reabrir a conversa.")}
                        onSelect={pedirParaFechar}
                      >
                        {t("Fechar conversa")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      data-testid="acao-arquivar"
                      disabled={arquivar.isPending}
                      title={t("Guarda a conversa em Arquivadas. Se ainda estiver aberta, o atendimento é encerrado.")}
                      onSelect={() => setConfirmArquivarOpen(true)}
                    >
                      {t("Arquivar")}
                    </DropdownMenuItem>
                  </GrupoDoMenu>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {campoDeBusca ?? (
          <div data-testid="fita-da-conversa" title={porque ?? iaJunto ?? undefined}>
            <Fita
              pedacos={pedacos}
              descricao={`${t("Quem cuidou desta conversa")}: ${pedacos.map((p) => p.texto).join(", ")}`}
              className="text-sm [--fita-h:30px] max-md:text-[13px] max-md:[--fita-h:26px]"
            />
            {porque && <span className="sr-only" data-testid="badge-atendimento-humano">{porque}</span>}
            {iaJunto && <span className="sr-only" data-testid="badge-ia-com-o-dono">{iaJunto}</span>}
          </div>
        )}
      </div>
      <ReassignDialog
        conversationId={conversation.id}
        open={reassignOpen}
        onOpenChange={setReassignOpen}
        podeTransferirParaFila={podeMoverParaFila({
          papel: activeOrg?.role,
          modulos: activeOrg?.modulos_ligados ?? [],
          encerrada,
          plataformaAdmin: user.is_platform_admin === true && !user.support,
        })}
        filaAtual={conversation.sector_id ?? null}
        // #4950: só o DONO pode soltar — `POST /release` devolve 409 a quem não
        // é o `assigned_to_user_id` atual. Conversa sem dono já é redistribuída
        // pelo próprio `PUT /sector`, então ali o interruptor não é oferecido.
        conversaEhMinha={isMineAssigned}
        numero={
          onAbrirConversa && c?.id
            ? {
                contactId: c.id,
                contactPhone: c.phone_number ?? null,
                channelSessionId: conversation.channel_session_id,
                onAbrirConversa,
              }
            : undefined
        }
      />
      {/* O diálogo do convite, FORA do menu ⋯ (ver `DialogoDeConvite`): ele é
          modal, e modal dentro de modal esconde a página de quem usa leitor de
          tela. O item do menu só levanta `conviteAberto`. */}
      <DialogoDeConvite
        conversationId={conversation.id}
        aberto={conviteAberto}
        onAbertoChange={setConviteAberto}
      />
      {/* O diálogo da fila, FORA do menu ⋯ — o mesmo desenho do convite acima —
          e montado só quando abre. Aberto é o único estado em que ele existe, e
          um diálogo fechado que consultasse setores em toda conversa seria uma
          requisição por cabeçalho montado para quem nunca tocou no ⋯. */}
      {lembrarAberto && <DialogoLembrar conversationId={conversation.id} onFechar={() => setLembrarAberto(false)} />}
      {filaAberta && (
        <DialogoMoverParaFila
          conversationId={conversation.id}
          filaAtual={conversation.sector_id ?? null}
          aberto
          onAbertoChange={setFilaAberta}
        />
      )}
      {podeReservar && c?.id && activeOrg && (
        <ReservarServicoNaConversa
          key={`${activeOrg.orgId}:${conversation.id}`}
          contactId={c.id}
          conversationId={conversation.id}
          contactName={displayName}
          aberto={reservaAberta}
          onAbertoChange={setReservaAberta}
        />
      )}
      <AlertDialog open={confirmFecharOpen} onOpenChange={setConfirmFecharOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Fechar esta conversa?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("O atendimento termina. Se {nome} escrever de novo, a conversa reabre.").replace("{nome}", primeiroNome)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {/* Só pergunta quando o contato está travado com a equipe: nos outros
              casos a IA já volta sozinha e a chave não mudaria nada. */}
          {contatoTravadoComEquipe ? (
            <label className="flex cursor-pointer items-center justify-between gap-4 text-[15px] font-semibold" data-testid="escolha-ao-fechar">
              {t("Deixar a IA atender na próxima vez")}
              <Switch data-testid="fechar-devolver-ao-automatico" checked={devolverAoFechar} onCheckedChange={setDevolverAoFechar} />
            </label>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                // A chave só entra no corpo quando a escolha existe: sem contato
                // travado a tela não pergunta nada, e o fechamento é o de sempre.
                const escolha: {
                  conversation_id: string;
                  expected_revision?: number;
                  devolver_ao_automatico?: boolean;
                } = {
                  conversation_id: conversation.id,
                  expected_revision: conversation.service_revision,
                };
                if (contatoTravadoComEquipe) {
                  escolha.devolver_ao_automatico = devolverAoFechar;
                }
                close.mutate(escolha);
              }}
            >
              {t("Fechar conversa")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* A confirmação precisa dizer o que ACONTECE, e o que acontece depende
          do estado. `fn_conversation_set_status` trata `archived` como
          terminal: encerra o atendimento (grava `service_closed_at`,
          incrementa a revisão) e, com isso, desfaz a pausa do automático. Um
          atendente que leia "arquivar = tirar da vista, volto depois"
          encerraria o atendimento sem saber — e o robô voltaria a responder
          no próximo "oi" do cliente. Por isso a descrição só aparece quando
          `!encerrada`: quando já está encerrada, arquivar não muda o
          atendimento, só o lugar onde a conversa mora. */}
      <AlertDialog open={confirmArquivarOpen} onOpenChange={setConfirmArquivarOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Arquivar esta conversa?")}</AlertDialogTitle>
            {!encerrada && (
              <AlertDialogDescription>
                {t("O atendimento é encerrado e a conversa vai para Arquivadas. Nada é apagado.")}
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                arquivar.mutate({
                  conversation_id: conversation.id,
                  expected_revision: conversation.service_revision,
                })
              }
            >
              {t("Arquivar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* A confirmação diz o que ACONTECE ao marcar: a conversa fecha e sai do
          atendente, e o contato fica inutilizado para envio — sem apagar nada.
          Desmarcar é direto no botão porque só relista o que já está lá. */}
      <AlertDialog open={confirmPessoalOpen} onOpenChange={setConfirmPessoalOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Marcar como pessoal?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "A conversa sai do atendimento e a IA deixa de responder. Campanhas e retomadas param. O histórico volta se você desmarcar; o que foi cancelado não volta.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => marcarPessoal.mutate()}>
              {t("Marcar como pessoal")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {tarefaAberta && c?.id && (
        <NovaTarefaDaConversa
          contactId={c.id}
          demandaId={conversation.current_demanda_id ?? null}
          responsavelPadrao={user?.id}
          aoFechar={() => setTarefaAberta(false)}
        />
      )}
    </div>
  );
}

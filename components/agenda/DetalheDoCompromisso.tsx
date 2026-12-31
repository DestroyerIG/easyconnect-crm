"use client";
import { MeetDoCompromisso, type MeetingDetail } from "./MeetDoCompromisso";
import { SincronizacaoDoCompromisso, type SyncDetail } from "./SincronizacaoDoCompromisso";
import { SincronizacaoDoOutlook } from "./SincronizacaoDoOutlook";
import type { SincronizacaoNoOutlook } from "@/lib/agenda/microsoft/cartao";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CAMPO, Campo, LINHA_DE_ACAO, MaisOpcoes } from "@/components/tela/Campo";
import { usePessoasDaAgenda } from "@/hooks/agenda/usePessoasDaAgenda";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { erroComNomeDoResponsavel } from "@/lib/agenda/erro-de-responsavel";
import { rotuloDoLocal } from "@/lib/agenda/locais";
import { ResponsaveisDoCompromisso } from "./ResponsaveisDoCompromisso";
import type { Pessoa } from "./tipos";

type Detalhe = {
  meeting?: MeetingDetail | null;
  google_sync?: SyncDetail;
  /** Presente quando a agenda do compromisso é a do Outlook: o cartão deixa de falar do Google. */
  outlook_sync?: SincronizacaoNoOutlook | null;
  id: string;
  title: string;
  description: string | null;
  /**
   * A anotação INTERNA do compromisso — o resumo que o assistente grava ao
   * marcar. Distinta de `description`, que é a observação publicável e sobe
   * para o calendário do cliente; esta fica no CRM, e é o que quem vai atender
   * precisa ler. A coluna era gravada e não aparecia em tela nenhuma.
   */
  notes: string | null;
  location_kind: string | null;
  location_details: string | null;
  service_space_id: string | null;
  calendar_resources: { name: string } | { name: string }[] | null;
  starts_at: string;
  ends_at: string;
  time_zone: string;
  status: string;
  created_by_kind?: string | null;
  revision: number;
  contact_id: string | null;
  conversation_id: string | null;
  /** Quem conduz (#3067): o principal e os adicionais, por id. */
  principal_user_id?: string | null;
  responsaveis?: string[];
  /** Sessão coletiva: a equipe é travada por quem abre a sessão (#3067). */
  equipe_travada?: boolean;
  outcome_source_kind: string | null;
  outcome_recorded_at: string | null;
  recovery: {
    result: string;
    enrollment_id: string | null;
    invalidated_at: string | null;
    enrollment_status: string | null;
    cancel_reason: string | null;
  } | null;
  evidence_messages: Array<{ id: string; body: string | null; sent_at: string }>;
  /** O contato, para os atalhos da equipe (ligar, conversa, e-mail). */
  contato?: { nome: string | null; telefone: string | null; email: string | null } | null;
  /**
   * O último lembrete que SAIU de verdade (mensagem de saída do cron com status
   * enviado/entregue/lido). Ausente = a faixa não aparece.
   */
  lembrete_enviado?: { sent_at: string; status: string } | null;
};
const LINK = "font-semibold text-cta-forte underline underline-offset-4";

const RESULTS: Record<string, string> = {
  started: "Recuperação iniciada",
  other_flow: "Não iniciada: outro acompanhamento já está ativo.",
  ambiguous: "Não iniciada: mais de um fluxo foi configurado para esta falta.",
  not_configured: "Não iniciada: configure um fluxo e habilite-o em um assistente publicado.",
  stale: "Não iniciada: o atendimento ou a resposta do cliente mudou.",
  no_contact: "Sem contato vinculado. Este compromisso não inicia uma recuperação.",
};
export function DetalheDoCompromisso({
  id,
  onClose,
  onRemarcar,
  podeEditar = true,
}: {
  id: string | null;
  onClose: () => void;
  /** Sem ele a linha "Mudar o horário" não aparece. */
  onRemarcar?: (id: string) => void;
  podeEditar?: boolean;
}) {
  const t = useT();
  const tagDoIdioma = useTagDeIdioma();
  const qc = useQueryClient();
  const [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState("");
  const [passo, setPasso] = useState<"inicio" | "presenca" | "cancelar">("inicio");
  const [draftRevision, setDraftRevision] = useState<number | null>(null);
  const [conflict, setConflict] = useState(false);
  const [equipe, setEquipe] = useState<string[] | null>(null);
  const query = useQuery({
    queryKey: ["agenda", "detalhe", id],
    enabled: !!id,
    refetchInterval: 5000,
    queryFn: async () =>
      (await apiClient.get<{ data: Detalhe }>(`/api/v1/agenda/agendamentos/${id}`)).data,
  });
  const a = query.data;
  const formatoDeData =
    a &&
    new Intl.DateTimeFormat(tagDoIdioma, {
      timeZone: a.time_zone,
      dateStyle: "medium",
      timeStyle: "short",
      hourCycle: "h23",
    });
  const staleDraft = conflict || (draftRevision !== null && a?.revision !== draftRevision);
  function beginDraft() {
    if (draftRevision === null && a) setDraftRevision(a.revision);
  }
  function resetDraft() {
    setEvidence("");
    setReason("");
    setDraftRevision(null);
    setConflict(false);
    setEquipe(null);
  }
  function mutationFailed(error: unknown) {
    showApiError(
      erroComNomeDoResponsavel(
        error,
        qc.getQueryData<Pessoa[]>(["agenda", "pessoas"]) ?? [],
        t("{nome} não está disponível neste horário. Escolha outro horário ou retire essa pessoa de Quem mais atende."),
      ),
    );
    setConflict(true);
    void query.refetch();
  }
  const mutation = useMutation({
    mutationFn: async (decision: { revision: number; patch: Record<string, unknown> }) =>
      apiClient.patch("/api/v1/agenda/agendamentos", {
        id,
        revision: decision.revision,
        ...decision.patch,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["agenda"] });
      void qc.invalidateQueries({ queryKey: ["agent-inbox"] });
      resetDraft();
      setPasso("inicio");
    },
    onError: mutationFailed,
  });
  const cancel = useMutation({
    mutationFn: async (decision: { revision: number; reason: string }) =>
      apiClient.delete("/api/v1/agenda/agendamentos", { id, ...decision }),
    onSuccess: () => {
      resetDraft();
      setPasso("inicio");
      void qc.invalidateQueries({ queryKey: ["agenda"] });
    },
    onError: mutationFailed,
  });
  function decide(patch: Record<string, unknown>) {
    if (a && !staleDraft) mutation.mutate({ revision: draftRevision ?? a.revision, patch });
  }
  const { data: pessoas = [] } = usePessoasDaAgenda();
  const quem = a ? (a.contato?.nome ?? a.title) : "";
  const principal = pessoas.find((p) => p.id === a?.principal_user_id)?.nome;
  const lugar = a
    ? [
        rotuloDoLocal(a.location_kind, a.location_details),
        (Array.isArray(a.calendar_resources) ? a.calendar_resources[0] : a.calendar_resources)?.name,
      ]
        .filter(Boolean)
        .join(", ")
    : "";
  const jaComecou = !!a && Date.parse(a.starts_at) <= query.dataUpdatedAt;
  const emAberto = !!a && ["pending", "confirmed"].includes(a.status);
  const agendaExternaPedeAtencao = !!(a?.google_sync?.conflict || a?.google_sync?.error || a?.outlook_sync?.error);
  const travado = mutation.isPending || staleDraft;

  const titulo = !a
    ? t("Compromisso")
    : passo === "presenca"
      ? t("{nome} veio?").replace("{nome}", quem)
      : passo === "cancelar"
        ? t("Cancelar o horário de {nome}?").replace("{nome}", quem)
        : quem;

  const linha = (nome: string, valor: React.ReactNode, testId?: string) => (
    <div className="flex justify-between gap-4 py-1">
      <dt className="shrink-0 text-text-muted">{nome}</dt>
      <dd data-testid={testId} className="min-w-0 text-right font-semibold">
        {valor}
      </dd>
    </div>
  );

  return (
    <Dialog
      open={!!id}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-[calc(100%-2rem)]" data-testid="detalhe-do-compromisso">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {a && formatoDeData ? (
            <DialogDescription>
              {passo === "presenca" ? (
                t("Enquanto ninguém responder, o CRM não conta como falta.")
              ) : (
                <>
                  {a.contato?.nome ? `${a.title}, ` : null}
                  {principal ? `${t("com")} ${principal}, ` : null}
                  <span data-testid="compromisso-horario">
                    {formatoDeData.formatRange(new Date(a.starts_at), new Date(a.ends_at))}
                  </span>
                </>
              )}
            </DialogDescription>
          ) : null}
        </DialogHeader>
        {query.isPending ? (
          <p>{t("Carregando…")}</p>
        ) : query.isError ? (
          <div role="alert" className="grid justify-items-start gap-3">
            <p>{t("Este compromisso está indisponível para você.")}</p>
            <Button onClick={() => void query.refetch()}>{t("Tentar novamente")}</Button>
          </div>
        ) : a && formatoDeData ? (
          <>
            {staleDraft ? (
              <div role="alert" className="quina-p grid justify-items-start gap-3 bg-warning-bg p-3.5">
                <p>
                  {t(
                    "O compromisso mudou ou a alteração não foi concluída. Revise os dados antes de decidir novamente.",
                  )}
                </p>
                <Button variant="outline" onClick={resetDraft}>
                  {t("Descartar e revisar")}
                </Button>
              </div>
            ) : null}
            {passo === "inicio" ? (
              <>
                <dl>
                  {linha(
                    t("Situação"),
                    a.status === "confirmed" && a.created_by_kind === "ai"
                      ? t("Marcado pela IA")
                      : t(
                          (
                            {
                              pending: "Falta confirmar",
                              confirmed: "Confirmado",
                              completed: "Veio",
                              no_show: "Não veio",
                              cancelled: "Cancelado",
                            } as Record<string, string>
                          )[a.status] ?? a.status,
                        ),
                  )}
                  {lugar ? linha(t("Lugar"), lugar, "compromisso-lugar") : null}
                  {a.lembrete_enviado
                    ? linha(
                        t("Lembrete"),
                        `${t("Enviado em")} ${formatoDeData.format(new Date(a.lembrete_enviado.sent_at))}`,
                        "lembrete-enviado",
                      )
                    : null}
                  {a.contact_id
                    ? linha(
                        t("Contato"),
                        <span className="flex flex-wrap justify-end gap-x-3.5">
                          <Link href={`/app/contacts/${a.contact_id}`} className={LINK}>
                            {t("Ver ficha")}
                          </Link>
                          {a.contato?.telefone ? (
                            <a
                              href={`tel:${a.contato.telefone}`}
                              aria-label={t("Ligar para o cliente")}
                              data-testid="contato-ligar"
                              className={LINK}
                            >
                              {t("Ligar")}
                            </a>
                          ) : null}
                          {a.contato?.email ? (
                            <a
                              href={`mailto:${a.contato.email}`}
                              aria-label={t("Escrever e-mail")}
                              data-testid="contato-email"
                              className={LINK}
                            >
                              {t("E-mail")}
                            </a>
                          ) : null}
                        </span>,
                        "compromisso-contato",
                      )
                    : linha(t("Cliente"), t("Nenhum, é compromisso pessoal"))}
                  {a.outcome_recorded_at
                    ? // `api_token` é presença declarada por integração: dizer "pela
                      // equipe" atribuiria a uma pessoa o que ela não fez (#4515).
                      linha(
                        a.outcome_source_kind === "api_token"
                          ? t("Presença registrada por uma integração")
                          : t("Presença registrada pela equipe"),
                        formatoDeData.format(new Date(a.outcome_recorded_at)),
                        "compromisso-autoria-da-presenca",
                      )
                    : null}
                </dl>
                {a.description?.trim() ? (
                  <p data-testid="compromisso-observacao" className="whitespace-pre-wrap">
                    {a.description}
                  </p>
                ) : null}
                {/* A anotação INTERNA: a observação acima vai para a agenda do cliente, esta não. */}
                {a.notes?.trim() ? (
                  <div data-testid="compromisso-anotacao" className="quina-p bg-accent-50 dark:bg-accent-soft p-3.5">
                    <p className="font-semibold">{t("Anotação da equipe")}</p>
                    <p className="whitespace-pre-wrap">{a.notes}</p>
                  </div>
                ) : null}
                {a.recovery ? (
                  <div className="quina-p bg-accent-50 dark:bg-accent-soft p-3.5" role="status">
                    <p>
                      {t(
                        a.recovery.invalidated_at && a.recovery.result === "started"
                          ? "Recuperação iniciada e interrompida porque o cliente respondeu."
                          : a.recovery.enrollment_status &&
                              ["cancelled", "completed", "dead"].includes(a.recovery.enrollment_status)
                            ? "Recuperação encerrada. Revise o próximo passo."
                            : (RESULTS[a.recovery.result] ?? "Revise o próximo passo."),
                      )}
                    </p>
                    {a.recovery.cancel_reason ? <p className="mt-1">{a.recovery.cancel_reason}</p> : null}
                    {a.recovery.enrollment_id ? (
                      <Link className={LINK} href={`/app/ai/followups/enrollments/${a.recovery.enrollment_id}`}>
                        {t("Abrir acompanhamento")}
                      </Link>
                    ) : (
                      <Link className={LINK} href="/app/ai/followups">
                        {t("Revisar acompanhamentos")}
                      </Link>
                    )}
                  </div>
                ) : a.status === "no_show" && a.contact_id && a.outcome_recorded_at ? (
                  <div role="status" className="quina-p bg-accent-50 dark:bg-accent-soft p-3.5">
                    <p>{t("Falta confirmada. O resultado da recuperação ainda não está disponível.")}</p>
                    <Link className={LINK} href="/app/ai/followups">
                      {t("Revisar acompanhamentos")}
                    </Link>
                  </div>
                ) : null}
                <div className="grid gap-2">
                  {podeEditar && a.status === "pending" ? (
                    <button
                      type="button"
                      data-testid="confirmar-compromisso"
                      className={LINHA_DE_ACAO}
                      disabled={travado}
                      onClick={() => decide({ status: "confirmed" })}
                    >
                      {t("Confirmar horário")}
                    </button>
                  ) : null}
                  {a.conversation_id ? (
                    <Link
                      href={`/app/inbox?id=${a.conversation_id}`}
                      data-testid="contato-conversa"
                      className={LINHA_DE_ACAO}
                    >
                      {t("Abrir conversa")}
                    </Link>
                  ) : null}
                  {podeEditar && emAberto && onRemarcar ? (
                    <button type="button" className={LINHA_DE_ACAO} onClick={() => onRemarcar(a.id)}>
                      {t("Mudar o horário")}
                    </button>
                  ) : null}
                  {podeEditar && a.status !== "cancelled" ? (
                    <>
                      <button type="button" className={LINHA_DE_ACAO} onClick={() => setPasso("presenca")}>
                        {t("Registrar presença")}
                        {jaComecou ? null : (
                          <span className="font-normal text-text-muted">{t("Depois do horário")}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        data-testid="abrir-cancelamento"
                        className={LINHA_DE_ACAO}
                        onClick={() => setPasso("cancelar")}
                      >
                        {t("Cancelar horário")}
                      </button>
                    </>
                  ) : null}
                </div>
                {a.principal_user_id || a.meeting || a.google_sync || a.outlook_sync ? (
                  <MaisOpcoes aberto={agendaExternaPedeAtencao || undefined} testId="mais-do-compromisso">
                    {a.principal_user_id ? (
                      <ResponsaveisDoCompromisso
                        principalId={a.principal_user_id}
                        gravados={a.responsaveis ?? []}
                        rascunho={equipe}
                        podeEditar={podeEditar && emAberto}
                        desabilitado={travado}
                        travada={a.equipe_travada === true}
                        onChange={(ids) => {
                          beginDraft();
                          setEquipe(ids);
                        }}
                        onSalvar={(ids) => decide({ responsible_user_ids: ids })}
                      />
                    ) : null}
                    {a.meeting ? (
                      <MeetDoCompromisso
                        id={a.id}
                        revision={a.google_sync?.revision ?? String(a.revision)}
                        meeting={a.meeting}
                        onSaved={() => void query.refetch()}
                      />
                    ) : null}
                    {a.outlook_sync ? (
                      <SincronizacaoDoOutlook key={a.id} sync={a.outlook_sync} />
                    ) : a.google_sync ? (
                      <SincronizacaoDoCompromisso
                        key={a.id}
                        id={a.id}
                        sync={a.google_sync}
                        onSaved={() => void query.refetch()}
                      />
                    ) : null}
                  </MaisOpcoes>
                ) : null}
                <DialogFooter>
                  <Button variant="outline" onClick={onClose}>
                    {t("Fechar")}
                  </Button>
                </DialogFooter>
              </>
            ) : passo === "presenca" ? (
              <>
                <div className="grid gap-2">
                  {(
                    [
                      ["completed", t("Veio")],
                      ["no_show", t("Não veio")],
                    ] as const
                  ).map(([status, nome]) => (
                    <button
                      key={status}
                      type="button"
                      className={LINHA_DE_ACAO}
                      disabled={travado || !jaComecou || a.status === status}
                      onClick={() =>
                        decide({ status, ...(evidence ? { outcome_message_id: evidence } : {}) })
                      }
                    >
                      {nome}
                      <span className="text-right font-normal text-text-muted">
                        {a.status === status
                          ? t("Já registrado")
                          : !jaComecou
                            ? t("Depois do horário")
                            : status === "no_show" && a.contact_id
                              ? t("A IA pode oferecer outro horário")
                              : null}
                      </span>
                    </button>
                  ))}
                  {emAberto ? (
                    <button
                      type="button"
                      className={LINHA_DE_ACAO}
                      disabled={travado}
                      onClick={() =>
                        decide({
                          confirmation_next_at: new Date(Date.now() + 60 * 60_000).toISOString(),
                        })
                      }
                    >
                      {t("Perguntar daqui a 1 hora")}
                    </button>
                  ) : null}
                </div>
                {a.evidence_messages.length > 0 ? (
                  <Campo
                    nome={t("Mensagem que confirma")}
                    para="mensagem-de-evidencia"
                    opcional
                    ajuda={t("Fica guardada junto da presença.")}
                  >
                    <select
                      id="mensagem-de-evidencia"
                      className={CAMPO}
                      value={evidence}
                      onChange={(e) => {
                        beginDraft();
                        setEvidence(e.target.value);
                      }}
                    >
                      <option value="">{t("Nenhuma")}</option>
                      {a.evidence_messages.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.body?.slice(0, 140) ?? t("Mensagem sem texto")}
                        </option>
                      ))}
                    </select>
                  </Campo>
                ) : null}
                <DialogFooter>
                  <Button variant="outline" onClick={() => setPasso("inicio")}>
                    {t("Voltar")}
                  </Button>
                </DialogFooter>
              </>
            ) : (
              <>
                <Campo nome={t("Motivo")} para="motivo-do-cancelamento" ajuda={t("A equipe lê este motivo na agenda.")}>
                  <input
                    id="motivo-do-cancelamento"
                    className={CAMPO}
                    placeholder={t("Ex.: pediu para remarcar")}
                    value={reason}
                    onChange={(e) => {
                      beginDraft();
                      setReason(e.target.value);
                    }}
                  />
                </Campo>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => {
                      resetDraft();
                      setPasso("inicio");
                    }}
                  >
                    {t("Voltar")}
                  </Button>
                  <Button
                    variant="destructive"
                    data-perigo=""
                    disabled={reason.trim().length < 3 || cancel.isPending || staleDraft}
                    onClick={() => cancel.mutate({ revision: draftRevision ?? a.revision, reason: reason.trim() })}
                  >
                    {cancel.isPending ? t("Cancelando…") : t("Cancelar horário")}
                  </Button>
                </DialogFooter>
              </>
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

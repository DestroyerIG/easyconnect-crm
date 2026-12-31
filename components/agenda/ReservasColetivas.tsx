"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, format } from "date-fns";
import Link from "next/link";
import * as React from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Fita } from "@/components/marca/Fita";
import { CAMPO, Campo, LINHA_DE_ACAO } from "@/components/tela/Campo";
import { Selo } from "@/components/tela/Selo";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import type { AgendamentoListado } from "@/lib/agenda/consulta";
import { dataDeParede, instanteDe } from "@/lib/agenda/fuso";
import { apiClient } from "@/lib/api/client";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { CaretLeft, CaretRight } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { DetalheDoCompromisso } from "./DetalheDoCompromisso";
import { diaEHora } from "./hora";
import { iniciaisDe } from "./paleta";

const ROTA = "/api/v1/agenda/agendamentos";
function instanteCivil(value: string, zone: string) {
  const [date = "", time = "00:00"] = value.split("T");
  const [ano = Number.NaN, mes = Number.NaN, dia = Number.NaN] = date.split("-").map(Number);
  const [hora = 0, minuto = 0] = time.split(":").map(Number);
  return instanteDe({ ano, mes, dia, hora, minuto }, zone);
}

const ativa = (r: AgendamentoListado) => r.situacao === "pending" || r.situacao === "confirmed";
const nomeDe = (r: AgendamentoListado) => r.servico?.participant_name ?? r.contatoNome ?? r.titulo;

/** Vagas livres; `null` quando a turma não tem limite. */
function vagasDe(rows: AgendamentoListado[]): number | null {
  const limite = rows[0]?.servico?.capacity_limit;
  return limite == null ? null : Math.max(0, limite - rows.filter(ativa).length);
}

/** Cada pessoa tem a própria reserva; a turma junta quem está na mesma ocorrência. */
export function ReservasColetivas({
  today,
  zone,
  canWrite,
  voltar,
}: {
  today: string;
  zone: string;
  canWrite: boolean;
  voltar?: { href: string; nome: string };
}) {
  const t = useT();
  const locale = useLocaleDeData();
  const qc = useQueryClient();
  const { activeOrg } = useAuth();
  const [day, setDay] = React.useState(today);
  const [gerenciando, setGerenciando] = React.useState<string | null>(null);
  const [passo, setPasso] = React.useState<"inicio" | "outro" | "tirar">("inicio");
  const [novoHorario, setNovoHorario] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [detailId, setDetailId] = React.useState<string | null>(null);

  const de = instanteCivil(day, zone).toISOString();
  const ate = new Date(instanteCivil(day, zone).getTime() + 7 * 86400000).toISOString();
  const query = useQuery({
    queryKey: ["agenda", "coletivas", activeOrg?.orgId, de, ate],
    enabled: !!activeOrg,
    queryFn: async () =>
      (
        await apiClient.get<{ data: AgendamentoListado[] }>(
          `${ROTA}?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}&limite=500&collective_only=true`,
        )
      ).data,
  });

  const groups = new Map<string, AgendamentoListado[]>();
  for (const row of query.data ?? [])
    if (row.servico && row.servico.booking_mode !== "individual") {
      const members = groups.get(row.servico.occurrence_id) ?? [];
      members.push(row);
      groups.set(row.servico.occurrence_id, members);
    }

  const quando = (r: AgendamentoListado) =>
    diaEHora(dataDeParede(new Date(r.iniciaEm), r.fuso), t, locale);
  const nomeDaTurma = (r: AgendamentoListado) => `${r.tipo?.nome ?? r.titulo}, ${quando(r)}`;
  const mudarSemana = (dias: number) =>
    setDay(format(addDays(new Date(`${day}T12:00:00`), dias), "yyyy-MM-dd"));

  const reserva = gerenciando ? query.data?.find((r) => r.id === gerenciando) : undefined;
  const outrasTurmas = reserva
    ? [...groups.values()].filter(
        (g) =>
          g[0]!.servico!.occurrence_id !== reserva.servico!.occurrence_id &&
          g[0]!.tipo?.id === reserva.tipo?.id &&
          vagasDe(g) !== 0,
      )
    : [];

  function fechar() {
    setGerenciando(null);
    setPasso("inicio");
    setNovoHorario("");
    setMotivo("");
  }
  async function execute(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      fechar();
      void qc.invalidateQueries({ queryKey: ["agenda"] });
    } catch (e) {
      showApiError(e);
    } finally {
      setBusy(false);
    }
  }
  const mudarPara = (r: AgendamentoListado, starts_at: string) =>
    execute(() => apiClient.patch(ROTA, { id: r.id, revision: r.revision, starts_at }));

  return (
    <div className="flex flex-col gap-[18px]">
      <TopoDaTela
        voltar={voltar}
        titulo={t("Turmas")}
        frase={t("Horários com várias pessoas. Mudar um não mexe nos outros.")}
      >
        {canWrite ? (
          <Button asChild>
            <Link href="/app/agenda?marcar=1">{t("Colocar alguém")}</Link>
          </Button>
        ) : null}
      </TopoDaTela>

      <div className="flex items-center gap-2.5">
        <button type="button" className={BOTAO_MAIS} aria-label={t("Semana anterior")} onClick={() => mudarSemana(-7)}>
          <CaretLeft size={18} weight="bold" aria-hidden />
        </button>
        <label className="sr-only" htmlFor="semana-das-turmas">
          {t("Semana a partir de")}
        </label>
        <input
          id="semana-das-turmas"
          className={cn(CAMPO, "w-auto")}
          type="date"
          value={day}
          onChange={(e) => e.target.value && setDay(e.target.value)}
        />
        <button type="button" className={BOTAO_MAIS} aria-label={t("Próxima semana")} onClick={() => mudarSemana(7)}>
          <CaretRight size={18} weight="bold" aria-hidden />
        </button>
      </div>

      {query.isError && (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{t("Não foi possível carregar as turmas.")}</p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("Tentar novamente")}
          </Button>
        </div>
      )}
      {query.isLoading && <p>{t("Carregando…")}</p>}
      {(query.data?.length ?? 0) >= 500 && (
        <p role="status" className="quina-p bg-warning-bg p-3.5">
          {t("São mais de 500 reservas nesta semana. As contas abaixo mostram só as primeiras 500.")}
        </p>
      )}
      {query.isSuccess && groups.size === 0 && (
        <p className="quina border border-border bg-surface p-6 text-text-muted">
          {t("Nenhuma turma nesta semana.")}
        </p>
      )}

      <div className="grid items-start gap-[18px] md:grid-cols-2">
        {[...groups.entries()].map(([id, rows]) => {
          const first = rows[0]!;
          const confirmadas = rows.filter((r) => r.situacao === "confirmed").length;
          const pendentes = rows.filter((r) => r.situacao === "pending").length;
          const vagas = vagasDe(rows);
          const n = (um: string, varios: string, q: number) =>
            (q === 1 ? t(um) : t(varios)).replace("{n}", String(q));
          const pedacos = [
            { cor: "equipe" as const, peso: confirmadas, texto: n("{n} confirmada", "{n} confirmadas", confirmadas) },
            { cor: "esperando" as const, peso: pendentes, texto: n("{n} sem confirmar", "{n} sem confirmar", pendentes) },
            { cor: "vazio" as const, peso: vagas ?? 0, texto: n("{n} vaga", "{n} vagas", vagas ?? 0) },
          ].filter((p) => p.peso > 0);
          return (
            <section key={id} className="quina border border-border bg-surface p-5 shadow-sm">
              <h2 className="font-display text-xl leading-tight font-semibold">{nomeDaTurma(first)}</h2>
              <p className="text-text-muted">
                {format(dataDeParede(new Date(first.iniciaEm), first.fuso), t("d 'de' MMMM"), { locale })}
                {vagas === null ? `, ${t("sem limite de vagas")}` : null}
              </p>
              {pedacos.length > 0 && (
                <Fita
                  className="mt-2.5 mb-3 max-md:mb-1.5"
                  descricao={pedacos.map((p) => p.texto).join(", ")}
                  pedacos={pedacos}
                />
              )}
              {/* No celular o texto não cabe dentro dos pedaços: ele vai embaixo. */}
              <p aria-hidden className="mb-1 text-[15px] text-text-muted md:hidden">
                {pedacos.map((p) => p.texto).join(", ")}
              </p>
              <ul>
                {rows.map((r) => {
                  // Só o que pede atenção: o resto está em "Ver detalhes".
                  const problema =
                    r.servico!.google_publication === "failed"
                      ? t("não foi para o Google")
                      : r.servico!.google_publication === "conflict"
                        ? t("diferente no Google")
                        : null;
                  const conteudo = (
                    <>
                      <span
                        aria-hidden
                        className="grid size-[34px] shrink-0 place-items-center rounded-[50%_50%_50%_12px] font-display text-sm font-semibold"
                        style={estiloDoAvatar(r.contatoId ?? r.id)}
                      >
                        {iniciaisDe(nomeDe(r))}
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate font-semibold">{nomeDe(r)}</b>
                        <small className="block text-[15px] text-text-muted">
                          {t(
                            r.situacao === "pending"
                              ? "Falta confirmar"
                              : r.situacao === "confirmed"
                                ? "Confirmada"
                                : "Encerrada",
                          )}
                          {r.servico!.lugar ? `, ${r.servico!.lugar}` : null}
                          {problema ? `, ${problema}` : null}
                        </small>
                      </span>
                      <Selo tom={r.situacao === "pending" || problema ? "espera" : "neutro"}>
                        {canWrite && ativa(r) ? t("Gerenciar") : t("Ver detalhes")}
                      </Selo>
                    </>
                  );
                  return (
                    <li key={r.id} className="border-b border-border last:border-b-0">
                      <button
                        type="button"
                        className="flex min-h-[62px] w-full items-center justify-between gap-3 rounded-sm py-2.5 text-left hover:bg-accent-soft/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => (canWrite && ativa(r) ? setGerenciando(r.id) : setDetailId(r.id))}
                      >
                        {conteudo}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <Dialog open={!!reserva} onOpenChange={(aberto) => !aberto && fechar()}>
        {reserva && (
          <DialogContent className="w-[calc(100%-2rem)]">
            <DialogHeader>
              <DialogTitle>
                {(passo === "tirar" ? t("Tirar {nome} da turma?") : t("{nome} na turma")).replace(
                  "{nome}",
                  nomeDe(reserva),
                )}
              </DialogTitle>
              <DialogDescription>{nomeDaTurma(reserva)}.</DialogDescription>
            </DialogHeader>
            {passo === "inicio" ? (
              <>
                <div className="grid gap-2">
                  {reserva.situacao === "pending" && (
                    <button
                      type="button"
                      className={LINHA_DE_ACAO}
                      disabled={busy}
                      onClick={() =>
                        void execute(() =>
                          apiClient.patch(ROTA, { id: reserva.id, revision: reserva.revision, status: "confirmed" }),
                        )
                      }
                    >
                      {t("Confirmar presença na turma")}
                    </button>
                  )}
                  {outrasTurmas.map((g) => {
                    const livres = vagasDe(g);
                    const nomeDaTroca = t("Trocar para {quando}").replace("{quando}", quando(g[0]!));
                    return (
                      <button
                        key={g[0]!.servico!.occurrence_id}
                        type="button"
                        className={LINHA_DE_ACAO}
                        disabled={busy}
                        onClick={() => void mudarPara(reserva, g[0]!.iniciaEm)}
                      >
                        {nomeDaTroca}
                        {livres !== null && (
                          <span className="font-normal text-text-muted">
                            {(livres === 1 ? t("{n} vaga") : t("{n} vagas")).replace("{n}", String(livres))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  <button type="button" className={LINHA_DE_ACAO} onClick={() => setPasso("outro")}>
                    {t("Trocar para outro horário")}
                  </button>
                  <button type="button" className={LINHA_DE_ACAO} onClick={() => setPasso("tirar")}>
                    {t("Tirar da turma")}
                    <span className="font-normal text-text-muted">{t("Libera a vaga")}</span>
                  </button>
                  <button
                    type="button"
                    className={LINHA_DE_ACAO}
                    onClick={() => {
                      setDetailId(reserva.id);
                      fechar();
                    }}
                  >
                    {t("Ver detalhes e conversa")}
                  </button>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={fechar}>
                    {t("Fechar")}
                  </Button>
                </DialogFooter>
              </>
            ) : passo === "outro" ? (
              <>
                <Campo nome={t("Novo horário")} para="novo-horario-da-turma">
                  <input
                    id="novo-horario-da-turma"
                    className={CAMPO}
                    type="datetime-local"
                    value={novoHorario}
                    onChange={(e) => setNovoHorario(e.target.value)}
                  />
                </Campo>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setPasso("inicio")}>
                    {t("Voltar")}
                  </Button>
                  <Button
                    disabled={!novoHorario || busy}
                    onClick={() =>
                      void mudarPara(reserva, instanteCivil(novoHorario, reserva.fuso).toISOString())
                    }
                  >
                    {t("Trocar horário")}
                  </Button>
                </DialogFooter>
              </>
            ) : (
              <>
                <Campo nome={t("Motivo")} para="motivo-da-turma" ajuda={t("A equipe lê este motivo na agenda.")}>
                  <input
                    id="motivo-da-turma"
                    className={CAMPO}
                    placeholder={t("Ex.: pediu para sair")}
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                  />
                </Campo>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setPasso("inicio")}>
                    {t("Voltar")}
                  </Button>
                  <Button
                    variant="destructive"
                    data-perigo=""
                    disabled={motivo.trim().length < 3 || busy}
                    onClick={() =>
                      void execute(() =>
                        apiClient.delete(ROTA, {
                          id: reserva.id,
                          revision: reserva.revision,
                          reason: motivo.trim(),
                        }),
                      )
                    }
                  >
                    {t("Tirar da turma")}
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        )}
      </Dialog>
      <DetalheDoCompromisso
        key={detailId}
        id={detailId}
        podeEditar={canWrite}
        onClose={() => {
          setDetailId(null);
          void query.refetch();
        }}
      />
    </div>
  );
}

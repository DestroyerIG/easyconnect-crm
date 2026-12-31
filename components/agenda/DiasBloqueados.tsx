"use client";
/**
 * A tela dos dias fora da rotina — os que FECHAM e os que ABREM.
 *
 * Existe porque `calendar_availability_exceptions` era respeitada pelo motor de
 * horários livres desde a migration 0177 e **não tinha como receber uma linha**:
 * nem rota, nem tela, nem action. Quem precisasse fechar a agenda num feriado
 * marcava um compromisso falso de dia inteiro — que polui a agenda, conta como
 * atendimento e aparece na timeline do lead.
 *
 * ## Por que ABRIR também mora aqui
 *
 * A coluna `is_unavailable` sempre teve os dois sentidos, a rota sempre aceitou
 * os dois (`POST /api/v1/agenda/excecoes` audita `agenda.dia_bloqueado` OU
 * `agenda.dia_aberto`) e a lista abaixo sempre soube rotular o segundo
 * ("aberto excepcionalmente"). Só o formulário não: ele mandava
 * `is_unavailable: true` e dia inteiro, fixos. Metade da capacidade existia no
 * banco, na rota, no motor e na listagem, e não tinha por onde entrar —
 * invariante 6 do Sistema Vivo.
 *
 * Quem paga por isso é quem NÃO trabalha em jornada semanal fixa. Medido numa
 * instalação real (clínica com atendimento em dias irregulares, cada dia numa
 * unidade): a jornada semanal fica vazia de propósito, para todo dia nascer
 * fechado, e cada data de atendimento é uma exceção ABERTA. Essa agenda não
 * tinha como ser montada pela tela — só por SQL.
 *
 * ## Por que FECHAR SÓ ALGUMAS HORAS é um terceiro modo
 *
 * O formulário fechava sempre o dia inteiro, com a justificativa de que "fechar
 * meio dia é o caso de quem ABRE o outro meio". Não é: uma exceção ABERTA
 * SUBSTITUI a jornada do dia (`janelasDoDia`), então para tirar UMA hora do meio
 * de uma jornada 08–19 era preciso abrir duas faixas (08–14 e 15–19) — e errar
 * uma delas apagava o resto do dia em silêncio. Já o fechamento PARCIAL sempre
 * funcionou abaixo da tela: a rota aceita `is_unavailable: true` com faixa, e o
 * motor trata a faixa fechada como um compromisso (DECISÃO 12 de
 * `horarios-livres.ts`, buffer incluído) — o resto do dia segue a jornada.
 *
 * Pedido real numa instalação em 02/11/2026: a dona da agenda tinha um
 * compromisso pessoal numa tarde e queria tirar só aquela hora da oferta, sem
 * inventar um agendamento falso nem fechar o dia.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addMonths, format } from "date-fns";
import { useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CAMPO, Campo, Segmento } from "@/components/tela/Campo";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

import { horaFalada } from "./hora";
import { diaCurto } from "./ListaDeCompromissos";

/**
 * Os três gestos da tela. Os dois FECHAR mandam `is_unavailable: true`; o que
 * muda entre eles é só a faixa (o dia inteiro ou a que a pessoa escolheu).
 */
type Modo = "fechar" | "fechar-horas" | "abrir";

type Excecao = {
  id: string;
  user_id: string;
  exception_date: string;
  is_unavailable: boolean;
  start_minute: number;
  end_minute: number;
  reason: string | null;
};

const TODA_A_EQUIPE = "todos";

const DIA_INTEIRO = { start_minute: 0, end_minute: 1440 };

/**
 * Um ano de repetição semanal, e o motivo é o dedo escorregando na data: um
 * "2036" digitado sem querer viraria 520 requisições e 520 linhas para apagar
 * uma a uma. Cinquenta e três cobre o ano inteiro, que é o horizonte de quem
 * publica agenda.
 */
const TETO_DA_REPETICAO = 53;

function ehDiaInteiro(e: Excecao): boolean {
  return e.start_minute === DIA_INTEIRO.start_minute && e.end_minute === DIA_INTEIRO.end_minute;
}

const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Uma linha da tabela: a exceção de uma pessoa, ou a mesma para a equipe inteira. */
type Linha = Excecao & { ids: string[]; equipe: boolean };

/** Quando TODO MUNDO tem a mesma exceção, ela vira uma linha só: "Toda a equipe". */
function juntarEquipe(lista: Excecao[], pessoas: Array<{ id: string }>): Linha[] {
  const chave = (e: Excecao) =>
    [e.exception_date, e.is_unavailable, e.start_minute, e.end_minute, e.reason ?? ""].join("|");
  const grupos = new Map<string, Excecao[]>();
  for (const e of lista) grupos.set(chave(e), [...(grupos.get(chave(e)) ?? []), e]);
  return [...grupos.values()].flatMap((g): Linha[] => {
    const donos = new Set(g.map((e) => e.user_id));
    if (pessoas.length > 1 && pessoas.every((p) => donos.has(p.id)))
      return [{ ...g[0]!, ids: g.map((e) => e.id), equipe: true }];
    return g.map((e) => ({ ...e, ids: [e.id], equipe: false }));
  });
}

/**
 * As datas de uma repetição SEMANAL, da primeira até o limite, inclusive.
 *
 * Meio-dia UTC de propósito: `new Date("2026-10-01")` nasce à meia-noite UTC e,
 * somado a fusos a oeste, volta um dia ao ser formatado. Ancorar no meio-dia tira
 * o horário de verão e a virada de dia da conta — a aritmética aqui é de DIAS.
 */
function datasSemanais(inicio: string, ate: string, teto: number): string[] {
  const fim = new Date(`${ate}T12:00:00Z`).getTime();
  const datas: string[] = [];
  for (let d = new Date(`${inicio}T12:00:00Z`); d.getTime() <= fim; d.setUTCDate(d.getUTCDate() + 7)) {
    if (datas.length >= teto) break;
    datas.push(d.toISOString().slice(0, 10));
  }
  return datas;
}

/** "14:00" vira 840 — o caminho inverso do `faixa` acima. */
function emMinutos(hhmm: string): number {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

export function DiasBloqueados({
  podeEditar,
  usuarioAtualId,
  pessoas,
  podeMexerNaEquipe = false,
  voltar,
}: {
  podeEditar: boolean;
  usuarioAtualId: string;
  pessoas: Array<{ id: string; nome: string }>;
  /** Gerente fecha a agenda dos outros; quem atende, só a própria (é a regra do banco). */
  podeMexerNaEquipe?: boolean;
  voltar?: { href: string; nome: string };
}) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const qc = useQueryClient();
  const [data, setData] = useState("");
  const [motivo, setMotivo] = useState("");
  const [modo, setModo] = useState<Modo>("fechar");
  const [de, setDe] = useState("08:00");
  const [ate, setAte] = useState("12:00");
  const [repetirAte, setRepetirAte] = useState("");
  const [paraQuem, setParaQuem] = useState(usuarioAtualId);
  const [aberta, setAberta] = useState(false);
  const [resultado, setResultado] = useState<{ criados: number; pulados: number } | null>(null);

  const abrindo = modo === "abrir";
  // Abrir e fechar só algumas horas pedem a faixa; fechar o dia não.
  const comFaixa = modo !== "fechar";
  // O CHECK do banco é `end_minute > start_minute`; barrar aqui troca um 422 por
  // um botão que não deixa errar.
  const faixaInvalida = comFaixa && emMinutos(ate) <= emMinutos(de);

  const query = useQuery({
    queryKey: ["agenda", "excecoes"],
    queryFn: async () =>
      (await apiClient.get<{ data: Excecao[] }>("/api/v1/agenda/excecoes")).data,
  });

  const lista = query.data ?? [];
  const names = new Map(pessoas.map((person) => [person.id, person.nome]));

  const invalidar = () => {
    // A saved exception also changes the available slots in the calendar.
    return qc.invalidateQueries({ queryKey: ["agenda"] });
  };

  const criar = useMutation({
    mutationFn: async () => {
      // "Fechar o dia" segue mandando o dia INTEIRO: é o caminho de feriado e
      // férias, e a regressão mais cara seria um dia de férias virar meio dia.
      const faixa = comFaixa
        ? { start_minute: emMinutos(de), end_minute: emMinutos(ate) }
        : DIA_INTEIRO;
      const alvos = repetirAte ? datasSemanais(data, repetirAte, TETO_DA_REPETICAO) : [data];

      // O QUE JÁ EXISTE É PULADO, e não recusado.
      //
      // A tabela não tem unicidade por data — de propósito, porque um dia pode
      // ter duas faixas abertas (manhã num lugar, tarde noutro). Sem esta
      // conferência, repetir duas vezes o mesmo trimestre dobraria cada linha
      // em silêncio, e o dono só descobriria pela lista crescendo.
      // GET lists the team's exceptions. POST without user_id writes to the
      // signed-in person's calendar, even when a colleague has the same slot.
      const donos = paraQuem === TODA_A_EQUIPE ? pessoas.map((p) => p.id) : [paraQuem];
      const jaTem = new Set(
        lista
          .filter((e) => e.is_unavailable === !abrindo)
          .map((e) => `${e.user_id}|${e.exception_date}|${e.start_minute}|${e.end_minute}`),
      );
      const pares = alvos.flatMap((dia) => donos.map((dono) => ({ dia, dono })));
      const novos = pares.filter(
        ({ dia, dono }) => !jaTem.has(`${dono}|${dia}|${faixa.start_minute}|${faixa.end_minute}`),
      );

      // Em série, e não em paralelo: são poucas requisições e o servidor de
      // quem se auto-hospeda é pequeno. Cada dia é uma linha real e uma linha
      // de auditoria: o lote é da tela, não do banco.
      for (const { dia, dono } of novos) {
        await apiClient.post("/api/v1/agenda/excecoes", {
          exception_date: dia,
          is_unavailable: !abrindo,
          ...faixa,
          ...(dono === usuarioAtualId ? {} : { user_id: dono }),
          ...(motivo.trim() ? { reason: motivo.trim() } : {}),
        });
      }
      return {
        criados: new Set(novos.map((n) => n.dia)).size,
        pulados: alvos.filter((dia) => !novos.some((n) => n.dia === dia)).length,
      };
    },
    onSuccess: (r) => {
      setData("");
      setMotivo("");
      setRepetirAte("");
      setResultado(r);
      setAberta(false);
    },
    onError: showApiError,
    // A failed batch may have saved earlier dates. Refresh that prefix before
    // enabling retry so it skips those dates instead of stopping at a conflict.
    onSettled: invalidar,
  });

  const remover = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await apiClient.delete("/api/v1/agenda/excecoes", { id });
    },
    onError: showApiError,
    onSettled: invalidar,
  });

  const linhas = juntarEquipe(lista, pessoas);
  // O ano só aparece quando faria falta: daqui a mais de dez meses.
  const semAnoAte = format(addMonths(new Date(), 10), "yyyy-MM-dd");
  const diaEscrito = (iso: string) =>
    diaCurto(
      format(
        new Date(`${iso}T12:00:00`),
        iso < semAnoAte ? t("EEEE, d 'de' MMMM") : t("EEEE, d 'de' MMMM 'de' yyyy"),
        { locale: localeDaData },
      ),
    );
  const oQueMuda = (e: Excecao) => {
    const horas = ehDiaInteiro(e)
      ? null
      : t("{de} às {ate}")
          .replace("{de}", horaFalada(hhmm(e.start_minute), t))
          .replace("{ate}", horaFalada(hhmm(e.end_minute), t));
    const estado = e.is_unavailable ? t("Fechado") : t("Aberto");
    return horas ? `${estado}, ${horas}` : estado;
  };

  return (
    <section className="flex flex-col gap-[18px]" data-testid="dias-bloqueados">
      <TopoDaTela
        voltar={voltar}
        titulo={t("Dias fechados")}
        frase={t("Feriados, férias e dias extras. O que já estava marcado continua marcado.")}
      >
        {podeEditar ? (
          <Button
            onClick={() => {
              setResultado(null);
              setAberta(true);
            }}
          >
            {t("Fechar ou abrir um dia")}
          </Button>
        ) : null}
      </TopoDaTela>

      {resultado ? (
        // Dizer QUANTOS, e quantos já existiam, é o que diferencia "repeti
        // sem querer" de "não aconteceu nada".
        <p role="status" className="quina-p bg-accent-50 dark:bg-accent-soft p-3.5" data-testid="resultado-do-lote">
          {(resultado.criados === 1 ? t("{n} dia salvo.") : t("{n} dias salvos.")).replace(
            "{n}",
            String(resultado.criados),
          )}
          {resultado.pulados > 0
            ? ` ${(resultado.pulados === 1 ? t("{n} já estava na lista.") : t("{n} já estavam na lista.")).replace("{n}", String(resultado.pulados))}`
            : null}
        </p>
      ) : null}

      {query.isError ? (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{t("Não foi possível carregar os dias fechados.")}</p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : query.isLoading ? (
        <p>{t("Carregando…")}</p>
      ) : linhas.length === 0 ? (
        <p className="quina border border-border bg-surface p-6 text-text-muted">
          {t("Nenhum dia fechado ou extra daqui para a frente.")}
        </p>
      ) : (
        <TabelaDaTela
          rotulo={t("Dias fechados")}
          linhas={linhas}
          chave={(e) => e.id}
          colunas={[
            {
              nome: t("Dia"),
              celula: (e) => (
                <span className="block first-letter:uppercase max-md:font-semibold">{diaEscrito(e.exception_date)}</span>
              ),
            },
            {
              nome: t("O que muda"),
              celula: (e) => <Selo tom={e.is_unavailable ? "espera" : "ok"}>{oQueMuda(e)}</Selo>,
            },
            {
              nome: t("Para quem"),
              celula: (e) =>
                e.equipe
                  ? t("Toda a equipe")
                  : e.user_id === usuarioAtualId
                    ? t("Você")
                    : (names.get(e.user_id) ?? t("Sem nome")),
            },
            { nome: t("Motivo"), celula: (e) => e.reason ?? "" },
            ...(podeEditar
              ? [
                  {
                    nome: t("Ação"),
                    soLeitor: true,
                    celula: (e: Linha) =>
                      podeMexerNaEquipe || e.user_id === usuarioAtualId ? (
                        <button
                          type="button"
                          className="min-h-11 font-semibold text-cta-forte underline-offset-4 hover:underline disabled:text-text-subtle md:min-h-9"
                          disabled={remover.isPending}
                          onClick={() => remover.mutate(e.ids)}
                        >
                          {e.is_unavailable ? t("Reabrir") : t("Voltar ao normal")}
                        </button>
                      ) : null,
                  },
                ]
              : []),
          ]}
        />
      )}

      <Dialog open={aberta} onOpenChange={setAberta}>
        <DialogContent className="w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle>{t("Fechar ou abrir um dia")}</DialogTitle>
            <DialogDescription>
              {t("A equipe e a IA deixam de oferecer horários em dias fechados.")}
            </DialogDescription>
          </DialogHeader>
          <Segmento<Modo>
            nome={t("O que fazer")}
            testId="modo-do-dia"
            valor={modo}
            aoMudar={setModo}
            opcoes={[
              { valor: "fechar", nome: t("Fechar o dia") },
              { valor: "fechar-horas", nome: t("Fechar algumas horas") },
              { valor: "abrir", nome: t("Abrir um dia extra") },
            ]}
          />
          {modo === "fechar-horas" ? (
            // O que acontece com o RESTO do dia é a dúvida de quem fecha só um pedaço.
            <p className="text-text-muted" data-testid="explica-fechar-horas">
              {t("O resto do dia segue a jornada de sempre.")}
            </p>
          ) : null}
          <Campo nome={t("Dia")} para="dia-da-excecao">
            <input
              id="dia-da-excecao"
              className={CAMPO}
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </Campo>
          {comFaixa ? (
            <div>
              <div className="grid grid-cols-2 gap-3">
                <Campo nome={t("Das")} para="das">
                  <input id="das" className={CAMPO} type="time" value={de} onChange={(e) => setDe(e.target.value)} />
                </Campo>
                <Campo nome={t("Até")} para="ate">
                  <input
                    id="ate"
                    className={CAMPO}
                    type="time"
                    value={ate}
                    aria-invalid={faixaInvalida || undefined}
                    onChange={(e) => setAte(e.target.value)}
                  />
                </Campo>
              </div>
              {faixaInvalida ? (
                <p role="alert" className="mt-1 text-sm text-error-fg">
                  {t("A hora final precisa ser maior que a inicial.")}
                </p>
              ) : null}
            </div>
          ) : null}
          {podeMexerNaEquipe && pessoas.length > 1 ? (
            <Campo nome={t("Para quem")} para="para-quem">
              <select
                id="para-quem"
                className={CAMPO}
                value={paraQuem}
                onChange={(e) => setParaQuem(e.target.value)}
              >
                <option value={TODA_A_EQUIPE}>{t("Toda a equipe")}</option>
                <option value={usuarioAtualId}>{t("Você")}</option>
                {pessoas
                  .filter((p) => p.id !== usuarioAtualId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
              </select>
            </Campo>
          ) : null}
          <Campo nome={t("Motivo")} para="motivo-da-excecao" opcional>
            <input
              id="motivo-da-excecao"
              className={CAMPO}
              maxLength={200}
              placeholder={t("Ex.: feriado")}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </Campo>
          <Campo nome={t("Repetir toda semana até")} para="repetir-ate" opcional>
            <input
              id="repetir-ate"
              className={CAMPO}
              type="date"
              min={data || undefined}
              value={repetirAte}
              onChange={(e) => setRepetirAte(e.target.value)}
            />
          </Campo>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberta(false)}>
              {t("Cancelar")}
            </Button>
            <Button disabled={!data || criar.isPending || faixaInvalida} onClick={() => criar.mutate()}>
              {criar.isPending ? t("Salvando…") : t("Salvar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

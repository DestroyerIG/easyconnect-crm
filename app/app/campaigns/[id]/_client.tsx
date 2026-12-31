"use client";
/**
 * A campanha por dentro (PRD §25): quanto já saiu, quem respondeu, a mensagem, quem
 * está na lista e as ações que cabem NO ESTADO ATUAL.
 *
 * ═══ Por que os botões somem em vez de desabilitar ═══
 *
 * "Iniciar" numa campanha concluída não é uma ação bloqueada, é uma ação que não
 * existe. A máquina de estados já sabe o que cabe, e a tela mostra só isso (PRD §34).
 *
 * ═══ Por que quem ficou de fora aparece com o motivo ═══
 *
 * É a pergunta que o operador faz primeiro quando 500 viram 80. Sem o motivo ao
 * lado, ele conclui que o sistema comeu a lista.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AVISO } from "@/components/campanhas/aviso";
import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { Fita, TOM_DA_FITA } from "@/components/marca/Fita";
import { CAMPO, Campo } from "@/components/tela/Campo";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { DadosEmPares, NumerosDaTela, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Liga, SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAcaoDeCampanha,
  useCampanha,
  useDestinatarios,
  useEditarCampanha,
  useMetricasDaCampanha,
  useModelosDaCampanha,
  useQuemRespondeu,
  type AcaoDeCampanha,
  type CampanhaDetalhada,
  type Destinatario,
  type Metricas,
} from "@/hooks/campanhas/useCampanhas";
import { useAgentesPublicados, useFunis } from "@/hooks/campanhas/useDestinoDaCampanha";
import { channelLabel, useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useContactList } from "@/hooks/contacts/useContactList";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import { TEXTO_DA_EXCLUSAO, type StatusDaCampanha } from "@/lib/campanhas/tipos";
import { oQueSegura } from "@/lib/campanhas/o-que-segura";
import { formatSomaDeNegocios } from "@/lib/money";
import { DotsThree } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { AvisoDeModoDeTeste } from "../_components/AvisoDeModoDeTeste";
import { ModeloDaCampanhaNoDetalhe } from "../_components/ModeloDaCampanhaNoDetalhe";
import { JanelaDeEnvio, janelaIncompleta, type HorasDeEnvio } from "../_components/JanelaDeEnvio";
import {
  VelocidadeDaCampanha,
  minutosParaEnviar,
  variaveisParaOBroadcast,
  variaveisQueImpedemOBroadcast,
  type Velocidade,
} from "../_components/VelocidadeDaCampanha";

/** A ação que cada estado pede primeiro; as outras vão para o "…". */
const PRINCIPAL: Partial<Record<StatusDaCampanha, AcaoDeCampanha>> = {
  draft: "preparar",
  ready: "iniciar",
  scheduled: "pausar",
  running: "pausar",
  paused: "retomar",
};
/** Pedem uma confirmação na tela antes de valer. */
const PEDEM_CONFIRMACAO: ReadonlySet<AcaoDeCampanha> = new Set(["iniciar", "pausar", "cancelar"]);

export function DetalheDaCampanha({ id }: { id: string }) {
  const t = useT();
  const data = useDataEscrita();
  const router = useRouter();
  const campanha = useCampanha(id);
  const metricas = useMetricasDaCampanha(id, campanha.data?.status);
  const [filtroDeStatus, setFiltroDeStatus] = useState("");
  const destinatarios = useDestinatarios(
    id,
    filtroDeStatus === "skipped" || filtroDeStatus === "failed"
      ? { status: filtroDeStatus }
      : { grupo: filtroDeStatus || undefined },
  );
  const acao = useAcaoDeCampanha(id);
  const [confirmando, setConfirmando] = useState<AcaoDeCampanha | null>(null);
  const [testando, setTestando] = useState(false);
  const [agendando, setAgendando] = useState(false);
  const [edicao, setEdicao] = useState<{ id: string; janela: HorasDeEnvio } | null>(null);
  // Antes dos retornos de carregamento, para a ordem dos hooks não mudar. O nome do
  // número é o que a pessoa reconhece em Conexões (#5386).
  const canais = useChannelSessions();

  if (campanha.isLoading) {
    return (
      <div className="grid gap-5" role="status" aria-label={t("Carregando…")}>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="quina h-64 w-full" />
      </div>
    );
  }
  if (campanha.isError || !campanha.data) {
    return (
      <QuadroDaTela>
        <p role="alert" className="mb-3 text-error-fg">
          {t("Não consegui abrir a campanha.")}
        </p>
        <Button size="sm" variant="outline" onClick={() => void campanha.refetch()}>
          {t("Tentar de novo")}
        </Button>
      </QuadroDaTela>
    );
  }

  const c = campanha.data;
  const janela = edicao?.id === id
    ? edicao.janela
    : { inicio: texto(c.janela_inicio_hora), fim: texto(c.janela_fim_hora) };
  // Start and resume use the saved hours, even while a correction is being saved.
  const envioBloqueado =
    janelaIncompleta(janela) ||
    numero(janela.inicio) !== (c.janela_inicio_hora ?? null) ||
    numero(janela.fim) !== (c.janela_fim_hora ?? null);
  const m = metricas.data;
  const linhas = destinatarios.data?.pages.flatMap((p) => p.data) ?? [];
  // Campanha de e-mail não tem número (`channel_session_id` nulo, baseline
  // `campaigns_numero_ou_email_check`): o nome só existe quando há número, e o
  // `.slice` no nulo derrubava o detalhe de toda campanha de e-mail.
  const canalDaCampanha = (canais.data ?? []).find((x) => x.id === c.channel_session_id);
  const nomeDoNumero = canalDaCampanha
    ? channelLabel(canalDaCampanha, t)
    : (c.channel_session_id?.slice(0, 8) ?? "");

  // As ações que cabem NO ESTADO: a mesma tabela da máquina de estados do servidor,
  // que é quem recusa de verdade. Cancelar vale também de rascunho e de preparada:
  // desistir é decisão legítima antes do fim (`lib/campanhas/maquina-de-estados.ts`).
  const disponiveis: AcaoDeCampanha[] = [];
  if (c.status === "draft") disponiveis.push("preparar", "cancelar");
  if (c.status === "ready") disponiveis.push("testar", "iniciar", "agendar", "cancelar");
  if (c.status === "running") disponiveis.push("pausar", "cancelar");
  if (c.status === "scheduled") disponiveis.push("pausar", "cancelar");
  if (c.status === "paused") disponiveis.push("retomar", "cancelar");
  // Cancelada com gente ainda na fila: o fechamento dos destinatários falhou
  // depois de a campanha ser gravada. Repetir o cancelamento termina o serviço.
  if (c.status === "cancelled" && (m?.contagem.pendentes ?? 0) + (m?.contagem.naFila ?? 0) > 0) {
    disponiveis.push("cancelar");
  }
  disponiveis.push("duplicar");

  const principal = PRINCIPAL[c.status];
  const noMenu = disponiveis.filter((a) => a !== principal && a !== "testar" && a !== "cancelar");
  const podeCancelar = disponiveis.includes("cancelar");
  const parada = (a: AcaoDeCampanha) =>
    acao.isPending || (envioBloqueado && (a === "iniciar" || a === "retomar" || a === "agendar"));

  function fazer(a: AcaoDeCampanha) {
    if (a === "agendar") setAgendando(true);
    else if (PEDEM_CONFIRMACAO.has(a)) setConfirmando(a);
    else if (a === "duplicar") {
      acao.mutate(
        { acao: a },
        {
          onSuccess: (r) => {
            const nova = (r.data as { id?: unknown } | undefined)?.id;
            if (typeof nova === "string") router.push(`/app/campaigns/${nova}`);
          },
        },
      );
    } else acao.mutate({ acao: a });
  }

  const comecou = c.started_at !== null || (m?.contagem.enviados ?? 0) > 0;
  const naFila = m ? m.contagem.pendentes + m.contagem.naFila + m.contagem.enviando : 0;

  // Quem ainda não recebeu está na fila, ou não recebe mais porque a campanha acabou.
  const acabou = c.status === "cancelled" || c.status === "completed" || c.status === "failed";
  const resto = naFila + (m?.contagem.cancelados ?? 0);
  const conta = (n: number, um: string, varios: string) => (n === 1 ? um : varios.replace("{n}", String(n)));
  const pedacos = m
    ? ([
        { cor: "equipe", n: m.contagem.enviados, frase: conta(m.contagem.enviados, t("1 enviada"), t("{n} enviadas")) },
        { cor: "esperando", n: m.contagem.falharam, frase: conta(m.contagem.falharam, t("1 falhou"), t("{n} falharam")) },
        {
          cor: "vazio",
          n: resto,
          frase: acabou
            ? conta(resto, t("1 não enviada"), t("{n} não enviadas"))
            : t("{n} na fila").replace("{n}", String(resto)),
        },
      ] as const).filter((p) => p.n > 0)
    : [];

  return (
    <div className="grid gap-5 md:gap-[26px]">
      <TopoDaTela
        voltar={{ href: "/app/campaigns", nome: t("Campanhas") }}
        titulo={c.name}
        frase={fraseDoEstado(c, t, data)}
      >
        {disponiveis.includes("testar") && (
          // O teste precisa saber PARA QUEM: mandar para o primeiro da lista
          // transformaria um teste num envio real a um prospect.
          <Button variant="outline" disabled={acao.isPending} onClick={() => setTestando(true)}>
            {t(ROTULO_DA_ACAO.testar)}
          </Button>
        )}
        {c.status === "draft" && (
          <Button variant="outline" asChild>
            <Link href={`/app/campaigns/${c.id}/edit`}>{t("Editar")}</Link>
          </Button>
        )}
        {(c.status === "running" || c.status === "paused" || c.status === "scheduled") && (
          <Button variant="outline" asChild>
            <a href="#ritmo">{t("Mudar ritmo")}</a>
          </Button>
        )}
        {principal ? (
          <Button disabled={parada(principal)} onClick={() => fazer(principal)}>
            {t(ROTULO_DA_ACAO[principal])}
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-so-icone=""
              className={BOTAO_MAIS}
              aria-label={t("Ações da campanha")}
              disabled={acao.isPending}
            >
              <DotsThree weight="bold" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {noMenu.map((a) => (
              <DropdownMenuItem key={a} className="min-h-11" disabled={parada(a)} onSelect={() => fazer(a)}>
                {t(ROTULO_DA_ACAO[a])}
              </DropdownMenuItem>
            ))}
            {podeCancelar && (
              <>
                {noMenu.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem className="min-h-11 text-error-fg" onSelect={() => setConfirmando("cancelar")}>
                  {t(ROTULO_DA_ACAO.cancelar)}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </TopoDaTela>

      {c.failure_code && (
        <p role="note" className={AVISO} data-testid="motivo-da-pausa">
          {t("Último problema")}: {c.failure_detail ? t(c.failure_detail) : c.failure_code}
          {c.status === "paused" && c.failure_detail ? ` ${t("Corrija a causa e use Retomar envio.")}` : ""}
        </p>
      )}

      {envioBloqueado && (c.status === "ready" || c.status === "paused") && (
        <p role="alert" className={AVISO}>
          {t("Antes de enviar, confira e salve os horários em “Ritmo desta campanha”.")}
        </p>
      )}

      {/* O aviso do modo de teste fica perto dos botões, não depois do clique:
          quem vai apertar "Iniciar envio" precisa saber ANTES que a fila inteira
          vai falhar por causa do número (#5386, saída 2). */}
      {c.modo_de_teste && <AvisoDeModoDeTeste numero={nomeDoNumero} vaoFalhar={c.modo_de_teste.vao_falhar} />}

      {metricas.isError && (
        <div role="status" className={cn(AVISO, "flex flex-wrap items-center gap-3")}>
          <p>{t("Não consegui atualizar os números da campanha.")}</p>
          <Button variant="outline" size="sm" disabled={metricas.isFetching} onClick={() => void metricas.refetch()}>
            {t("Tentar de novo")}
          </Button>
        </div>
      )}

      {m && m.contagem.elegiveis > 0 && (
        <section aria-label={t("Progresso do envio")} className="grid gap-2.5">
          <Fita
            className="[--fita-h:48px] text-[15px] max-md:[&>span>span]:hidden"
            descricao={pedacos.map((p) => p.frase).join(", ")}
            pedacos={pedacos.map((p) => ({ cor: p.cor, peso: p.n, texto: p.frase }))}
          />
          {/* No celular o texto não cabe dentro da fita: vira legenda embaixo. */}
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[15px] font-semibold md:hidden">
            {pedacos.map(({ cor, frase }) => (
              <li key={cor} className="flex items-center gap-2">
                <span aria-hidden className="fita-amostra" data-cor={cor}>
                  <span className={cor === "vazio" ? "bg-accent-200" : TOM_DA_FITA[cor]} />
                </span>
                {frase}
              </li>
            ))}
          </ul>
          <OQueSeguraOEnvio campanha={c} metricas={m} />
        </section>
      )}

      {c.snapshot_total > 0 && (
        <NumerosDaTela
          numeros={[
            {
              nome: t("Entregues"),
              valor: m?.contagem.entregues ?? SEM_NUMERO,
              detalhe: m && m.contagem.entregues > 0 ? t("{n} lidas").replace("{n}", String(m.contagem.lidos)) : undefined,
            },
            {
              nome: t("Responderam"),
              valor: m?.contagem.responderam ?? SEM_NUMERO,
              detalhe:
                m && m.contagem.enviados > 0
                  ? t("{n}% das enviadas").replace(
                      "{n}",
                      String(Math.round((m.contagem.responderam / m.contagem.enviados) * 100)),
                    )
                  : undefined,
            },
            {
              nome: t("Pediram para sair"),
              valor: m?.contagem.optOut ?? SEM_NUMERO,
              detalhe: m && m.contagem.optOut > 0 ? t("já fora da lista") : undefined,
            },
            {
              nome: t("Vendas"),
              valor: m?.vendas ? (m.vendas.somas.length ? formatSomaDeNegocios(m.vendas.somas) : 0) : SEM_NUMERO,
              detalhe:
                m?.vendas && m.vendas.negocios > 0
                  ? m.vendas.negocios === 1
                    ? t("1 negócio")
                    : t("{n} negócios").replace("{n}", String(m.vendas.negocios))
                  : undefined,
            },
          ]}
        />
      )}

      <div className="grid items-start gap-3.5 md:gap-5 lg:grid-cols-2">
        {comecou ? <QuemRespondeu campanha={c} /> : <ComoVaiSair campanha={c} nomeDoNumero={nomeDoNumero} />}
        <div className="grid min-w-0 gap-3.5 md:gap-5">
          <QuadroDaTela calmo titulo={t("Mensagem")} data-testid="mensagem-da-campanha">
            {c.email_subject ? <p className="mb-2 font-semibold wrap-anywhere">{c.email_subject}</p> : null}
            {c.message_mode === "template" ? (
              <ModeloDaCampanhaNoDetalhe campanha={c} />
            ) : (
              <p className="wrap-anywhere whitespace-pre-wrap">{c.message_body || t("Ainda sem texto.")}</p>
            )}
          </QuadroDaTela>
          {comecou ? <ComoVaiSair campanha={c} nomeDoNumero={nomeDoNumero} /> : null}
        </div>
      </div>

      <section className="grid gap-3" aria-labelledby="quem-esta-na-lista">
        <h2 id="quem-esta-na-lista" className="font-display text-[23px] leading-[1.15] font-semibold">
          {t("Quem está na lista")}
        </h2>
        {c.snapshot_total === 0 ? (
          <QuadroDaTela frase={t("A lista ainda não foi montada. Use “Preparar lista” para ver quem entra.")} titulo={t("Ninguém ainda")} />
        ) : (
          <>
            <div
              role="group"
              aria-label={t("Filtrar quem está na lista")}
              className="flex gap-1 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:py-0.5 max-md:[scrollbar-width:none] md:flex-wrap"
            >
              {(
                [
                  ["", t("Todos")],
                  ["fila", t("Na fila")],
                  ["enviadas", t("Enviadas")],
                  ["entregues", t("Entregues")],
                  ["lidas", t("Lidas")],
                  ["responderam", t("Responderam")],
                  ["skipped", t("Fora da lista")],
                  ["failed", t("Falharam")],
                ] as const
              ).map(([valor, rotulo]) => (
                <button
                  key={valor || "todos"}
                  type="button"
                  aria-pressed={filtroDeStatus === valor}
                  onClick={() => setFiltroDeStatus(valor)}
                  className={cn(FILTRO, filtroDeStatus === valor && FILTRO_LIGADO)}
                >
                  {rotulo}
                  {/* A contagem sai das métricas, que já contam cada situação. */}
                  {m ? <span className="tabular-nums"> {contagemDoFiltro(valor, m.contagem)}</span> : null}
                </button>
              ))}
            </div>
            {destinatarios.isError ? (
              <QuadroDaTela>
                <p role="alert" className="mb-3 text-error-fg">
                  {t("Não consegui ler a lista.")}
                </p>
                <Button size="sm" variant="outline" onClick={() => void destinatarios.refetch()}>
                  {t("Tentar de novo")}
                </Button>
              </QuadroDaTela>
            ) : destinatarios.isLoading ? (
              <Skeleton className="quina h-40 w-full" />
            ) : linhas.length === 0 ? (
              <QuadroDaTela titulo={t("Ninguém nesta situação")} />
            ) : (
              <TabelaDaTela
                rotulo={t("Quem está na lista")}
                testId="destinatarios"
                linhas={linhas}
                chave={(d) => d.id}
                colunas={[
                  {
                    nome: t("Contato"),
                    celula: (d) => (
                      <Link
                        href={`/app/contacts/${d.contact_id}`}
                        className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                      >
                        {rotuloDoContato(d.contacts, t)}
                      </Link>
                    ),
                  },
                  {
                    nome: t("Situação"),
                    celula: (d) => {
                      const fora = d.eligibility_status === "excluded";
                      return (
                        <Selo tom={fora ? "neutro" : (TOM_DO_DESTINATARIO[d.status] ?? "neutro")}>
                          {fora ? t("Fora da lista") : t(ROTULO_DO_DESTINATARIO[d.status] ?? d.status)}
                        </Selo>
                      );
                    },
                  },
                  {
                    nome: t("Motivo"),
                    faixa: true,
                    celula: (d) => motivoDoDestinatario(d, nomeDoNumero, t),
                  },
                  {
                    nome: t("Quando"),
                    celula: (d) => {
                      const iso = d.replied_at ?? d.read_at ?? d.delivered_at ?? d.sent_at;
                      return iso ? data(iso, { hora: true, perto: true }) : "";
                    },
                  },
                ]}
              />
            )}
            {destinatarios.hasNextPage && (
              <Button
                variant="outline"
                className="justify-self-center"
                onClick={() => void destinatarios.fetchNextPage()}
                disabled={destinatarios.isFetchingNextPage}
              >
                {t("Carregar mais")}
              </Button>
            )}
          </>
        )}
      </section>

      <RitmoDaCampanha
        campanha={c}
        janela={janela}
        onJanelaChange={(horas) => setEdicao({ id, janela: horas })}
      />

      {/* Iniciar, pausar e cancelar pedem confirmação em janela pequena sobre a tela. */}
      <AlertDialog open={confirmando !== null} onOpenChange={(aberto) => !aberto && setConfirmando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmando === "iniciar"
                ? c.snapshot_eligible === 1
                  ? t("Começar a enviar para 1 pessoa?")
                  : t("Começar a enviar para {n} pessoas?").replace("{n}", String(c.snapshot_eligible))
                : confirmando === "pausar"
                  ? c.status === "scheduled"
                    ? t("Pausar a campanha?")
                    : t("Pausar o envio?")
                  : t("Cancelar a campanha?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmando === "iniciar"
                ? c.velocidade === "transmissao"
                  ? t("A lista inteira sai de uma vez, em poucos minutos.")
                  : c.velocidade === "rapida"
                    ? t("Sai tudo em cerca de {n} min.").replace(
                        "{n}",
                        String(minutosParaEnviar(c.snapshot_eligible ?? 0, "rapida")),
                      )
                    : t("O envio segue o ritmo do número e pode levar horas.")
                : confirmando === "pausar"
                  ? m && naFila > 0
                    ? naFila === 1
                      ? t("1 pessoa ainda não recebeu.")
                      : t("{n} pessoas ainda não receberam.").replace("{n}", String(naFila))
                    : t("Nada mais sai até você retomar.")
                  : t("Quem ainda não recebeu não recebe mais, e a campanha não volta a enviar.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirmando === "pausar" ? (
            <p>{t("Elas continuam na fila. Quem já recebeu segue sendo atendido.")}</p>
          ) : confirmando === "iniciar" && c.snapshot_excluded > 0 ? (
            <DadosEmPares pares={[[t("Ficam de fora"), String(c.snapshot_excluded)]]} />
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>{confirmando === "pausar" ? t("Cancelar") : t("Voltar")}</AlertDialogCancel>
            <Button
              variant={confirmando === "cancelar" ? "destructive" : "primary"}
              disabled={acao.isPending || (envioBloqueado && confirmando === "iniciar")}
              onClick={() => {
                if (confirmando) acao.mutate({ acao: confirmando });
                setConfirmando(null);
              }}
            >
              {confirmando ? t(ROTULO_DA_ACAO[confirmando]) : null}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={testando} onOpenChange={setTestando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Enviar teste")}</DialogTitle>
            <DialogDescription>
              {t("Sai pelo mesmo número e com o mesmo texto do envio real. Não entra nos números da campanha.")}
            </DialogDescription>
          </DialogHeader>
          {testando && (
            <TesteDaCampanha
              numero={nomeDoNumero}
              vaoFalhar={c.modo_de_teste?.vao_falhar ?? 0}
              onCancelar={() => setTestando(false)}
              onEnviar={(contactId) => {
                acao.mutate({ acao: "testar", corpo: { contact_id: contactId } });
                setTestando(false);
              }}
              enviando={acao.isPending}
            />
          )}
        </DialogContent>
      </Dialog>

      {agendando && (
        <AgendarCampanha
          campanha={c}
          nomeDoNumero={nomeDoNumero}
          ocupado={acao.isPending}
          aoFechar={() => setAgendando(false)}
          aoAgendar={(iso) => {
            acao.mutate({ acao: "agendar", corpo: { scheduled_at: iso } });
            setAgendando(false);
          }}
        />
      )}
    </div>
  );
}

/** Quem respondeu, o que disse e com quem a conversa está agora. A linha abre a conversa. */
function QuemRespondeu({ campanha }: { campanha: CampanhaDetalhada }) {
  const t = useT();
  const q = useQuemRespondeu(campanha.id, campanha.status);
  const linhas = q.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <QuadroDaTela titulo={t("Quem respondeu")} data-testid="quem-respondeu">
      {q.isError ? (
        <div className="grid justify-items-start gap-3">
          <p role="alert" className="text-error-fg">
            {t("Não consegui ler as respostas.")}
          </p>
          <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
            {t("Tentar de novo")}
          </Button>
        </div>
      ) : q.isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : linhas.length === 0 ? (
        <p className="text-text-muted">{t("Ninguém respondeu ainda.")}</p>
      ) : (
        <ul>
          {linhas.map((d) => {
            const nome = rotuloDoContato(d.contacts, t);
            return (
              <li key={d.id} className="border-b border-border last:border-b-0">
                <Link
                  href={d.conversa ? `/app/inbox?id=${d.conversa.id}` : `/app/contacts/${d.contact_id}`}
                  className="flex min-h-[60px] items-center gap-3 rounded-sm py-2.5 hover:bg-accent-soft/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                >
                  <FotoDoContato contato={{ id: d.contact_id, avatar_updated_at: null }} nome={nome} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold wrap-anywhere">{nome}</span>
                    {d.conversa?.resposta ? (
                      <span className="line-clamp-2 block text-sm text-text-muted wrap-anywhere">“{d.conversa.resposta}”</span>
                    ) : null}
                  </span>
                  <ComQuemEsta conversa={d.conversa} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {q.hasNextPage && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => void q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
        >
          {t("Ver mais respostas")}
        </Button>
      )}
    </QuadroDaTela>
  );
}

function ComQuemEsta({ conversa }: { conversa: Destinatario["conversa"] }) {
  const t = useT();
  if (!conversa) return null;
  if (conversa.encerrada || conversa.quem === "encerrada") return <Selo tom="ok">{t("Encerrada")}</Selo>;
  switch (conversa.quem) {
    case "humano":
      return (
        <Selo tom="equipe">
          {conversa.nome ? t("Com {nome}").replace("{nome}", () => conversa.nome!.split(" ")[0]!) : t("Com a equipe")}
        </Selo>
      );
    case "automatico":
      return <Selo tom="ia">{t("Com a IA")}</Selo>;
    default:
      return <Selo tom="espera">{t("Espera você")}</Selo>;
  }
}

/** Por onde sai, por que pode sair e o que acontece com quem responde. */
function ComoVaiSair({ campanha, nomeDoNumero }: { campanha: CampanhaDetalhada; nomeDoNumero: string }) {
  const t = useT();
  const funis = useFunis();
  const agentes = useAgentesPublicados();
  const canais = useChannelSessions();
  const extras = campanha.channel_session_ids ?? [];
  const nome = (id: string) => {
    const canal = (canais.data ?? []).find((x) => x.id === id);
    return canal ? channelLabel(canal, t) : id.slice(0, 8);
  };
  const numeros = campanha.channel_session_id ? [nomeDoNumero, ...extras.map(nome)] : [];
  const funil = (funis.data ?? []).find((f) => f.id === campanha.pipeline_id);
  const agente = (agentes.data ?? []).find((a) => a.id === campanha.agent_id);

  return (
    <QuadroDaTela titulo={t("Como sai")} data-testid="como-sai">
      <DadosEmPares
        pares={[
          [
            numeros.length > 1 ? t("Números") : t("Número"),
            numeros.length > 0 ? numeros.join(", ") : campanha.message_mode === "email" ? t("Por e-mail") : null,
          ],
          [
            t("Por que pode enviar"),
            campanha.base_legal === "consent" ? t("A pessoa autorizou") : t("Interesse legítimo"),
          ],
          [t("Documento"), campanha.lia_ref],
          [t("Negócio nasce em"), campanha.pipeline_id ? (funil?.name ?? t("funil removido")) : null],
          [t("Quem atende a resposta"), campanha.agent_id ? (agente?.name ?? t("assistente indisponível")) : null],
        ]}
      />
      {numeros.length > 1 && (
        <p className="mt-3 text-sm text-text-muted">
          {t(
            "Cada envio usa o número com mais folga no dia, ou o que a pessoa já conhece quando ela já conversou com algum deles.",
          )}{" "}
          <Link href="/app/connections" className="font-semibold text-cta-forte underline underline-offset-4">
            {t("Abrir Conexões")}
          </Link>
        </p>
      )}
    </QuadroDaTela>
  );
}

/** Marcar dia e hora para começar. O horário é o de quem está na tela, como o dos outros campos. */
function AgendarCampanha({
  campanha,
  nomeDoNumero,
  ocupado,
  aoFechar,
  aoAgendar,
}: {
  campanha: CampanhaDetalhada;
  nomeDoNumero: string;
  ocupado: boolean;
  aoFechar: () => void;
  aoAgendar: (iso: string) => void;
}) {
  const t = useT();
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("09:00");
  const [agora] = useState(() => new Date());
  const quando = dia && hora ? new Date(`${dia}T${hora}`) : null;
  const passou = quando !== null && !(quando.getTime() > agora.getTime());
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent data-testid="agendar-campanha">
        <DialogHeader>
          <DialogTitle>
            {campanha.snapshot_eligible === 1
              ? t("Agendar para 1 contato?")
              : t("Agendar para {n} contatos?").replace("{n}", String(campanha.snapshot_eligible))}
          </DialogTitle>
          <DialogDescription>
            {nomeDoNumero
              ? t("Começa no dia e na hora escolhidos, pelo número {numero}.").replace("{numero}", () => nomeDoNumero)
              : t("Começa no dia e na hora escolhidos.")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo nome={t("Dia")} para="agendar-dia">
            <input id="agendar-dia" type="date" min={hoje} className={CAMPO} value={dia} onChange={(e) => setDia(e.target.value)} />
          </Campo>
          <Campo nome={t("Início")} para="agendar-hora">
            <input id="agendar-hora" type="time" className={CAMPO} value={hora} onChange={(e) => setHora(e.target.value)} />
          </Campo>
        </div>
        {passou && (
          <p role="alert" className="text-error-fg">
            {t("Escolha um horário que ainda não passou.")}
          </p>
        )}
        {campanha.snapshot_excluded > 0 && (
          <DadosEmPares pares={[[t("Ficam de fora"), String(campanha.snapshot_excluded)]]} />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Voltar")}
          </Button>
          <Button disabled={ocupado || quando === null || passou} onClick={() => quando && aoAgendar(quando.toISOString())}>
            {t("Agendar campanha")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Para quem vai o teste.
 *
 * Um campo de busca sobre os contatos que a organização já tem, e não um campo
 * de telefone livre: o envio de teste passa pela MESMA cadeia do envio real
 * (mesma conexão, mesmo renderizador, mesmos vetos), e essa cadeia fala com
 * contato do CRM. Número digitado à mão criaria cadastro fantasma a cada teste.
 */
function TesteDaCampanha({
  numero,
  vaoFalhar,
  onCancelar,
  onEnviar,
  enviando,
}: {
  /** O nome do número da campanha, para o aviso do modo de teste (#5386). */
  numero: string;
  /** Quantos destinatários da fila vão falhar; `0` = sem aviso. */
  vaoFalhar: number;
  onCancelar: () => void;
  onEnviar: (contactId: string) => void;
  enviando: boolean;
}) {
  const t = useT();
  const [busca, setBusca] = useState("");
  const contatos = useContactList({ search: busca || undefined, limit: 10 });
  const encontrados = contatos.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <div className="grid gap-4">
      {/* "Enviar teste" também passa pela trava: com o número em modo de teste, o
          teste falha do mesmo jeito, e o aviso diz quantos da fila vão falhar
          quando a campanha começar (#5386, saída 2). */}
      <AvisoDeModoDeTeste numero={numero} vaoFalhar={vaoFalhar} />
      <Campo nome={t("Para quem")} para="contato-do-teste">
        <input
          id="contato-do-teste"
          className={CAMPO}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={t("Nome ou telefone")}
        />
      </Campo>
      <ul>
        {encontrados.slice(0, 8).map((c) => (
          <li key={c.id} className="flex min-h-[52px] items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
            <span className="min-w-0 font-semibold wrap-anywhere">{rotuloDoContato(c, t)}</span>
            <Button size="sm" variant="outline" disabled={enviando} onClick={() => onEnviar(c.id)}>
              {t("Enviar para este")}
            </Button>
          </li>
        ))}
      </ul>
      {encontrados.length === 0 && <p className="text-text-muted">{t("Nenhum contato encontrado.")}</p>}
      <DialogFooter>
        <Button variant="outline" onClick={onCancelar}>
          {t("Fechar")}
        </Button>
      </DialogFooter>
    </div>
  );
}

/**
 * O QUE SEGURA O ENVIO, no card de Progresso.
 *
 * A pessoa da #5421 viu "Na fila" e 0% por ~5 minutos e pausou sem saber o que
 * travava. O motivo FINO da rodada (`canal:sem_numero_livre`, `ritmo:*`, teto)
 * mora só na memória do worker — não há coluna e esta onda não abre migration.
 * O que a tela tem é o estado das conexões: com nenhum número `WORKING` a frase
 * é um fato, não um palpite; com todos no ar ela aponta onde conferir o resto.
 */
function OQueSeguraOEnvio({
  campanha,
  metricas,
}: {
  campanha: CampanhaDetalhada;
  metricas: Metricas;
}) {
  const t = useT();
  const canais = useChannelSessions();
  // O pool são só os ids que existem: campanha de e-mail tem
  // `channel_session_id` NULO (#5440, `campaigns_numero_ou_email_check`) e não
  // tem número nenhum. "Número sem id" não é número — entrando na lista, ele
  // virava um item sem rótulo (o `.slice` abaixo estourava no nulo) e diria
  // "nenhum número conectado" para uma campanha que não usa número.
  const ids = [campanha.channel_session_id, ...(campanha.channel_session_ids ?? [])].filter(
    (id): id is string => id !== null,
  );
  const numeros = ids.map((id) => {
    const canal = (canais.data ?? []).find((x) => x.id === id);
    return {
      id,
      rotulo: canal ? channelLabel(canal, t) : id.slice(0, 8),
      status: canal?.status ?? null,
    };
  });
  const espera = oQueSegura({
    status: campanha.status,
    pendentes: metricas.contagem.pendentes,
    enviados: metricas.contagem.enviados,
    numeros,
  });
  if (!espera) return null;

  return (
    <p className="text-[15px] text-text-muted" data-testid="o-que-segura">
      {espera.tipo === "sem_numero_conectado" ? (
        <>
          <strong>{t("Nenhum número desta campanha está conectado agora")}</strong>{" "}
          ({espera.numeros.join(", ")}).{" "}
          {t("Reconecte em Conexões: enquanto nenhum número estiver no ar, a fila não anda.")}
        </>
      ) : (
        <>
          {t(
            "O número está conectado, então o que segura é o ritmo dele: o horário de envio, o aquecimento ou o limite do dia. Confira em Conexões, na proteção de envio.",
          )}
        </>
      )}
    </p>
  );
}

/**
 * O ritmo, editável com a campanha EM PÉ.
 *
 * A API aceita mexer no ritmo em qualquer estado vivo (só conteúdo e público
 * ficam presos ao rascunho), e a tela precisa oferecer isso: quem vê a campanha
 * andando rápido demais tem de poder desacelerá-la agora, não duplicá-la. Em
 * branco herda o número — que é onde mora a proteção de envio da conexão.
 */
function RitmoDaCampanha({
  campanha,
  janela,
  onJanelaChange,
}: {
  campanha: CampanhaDetalhada;
  janela: HorasDeEnvio;
  onJanelaChange: (horas: HorasDeEnvio) => void;
}) {
  const t = useT();
  const editar = useEditarCampanha(campanha.id);
  const [intervalo, setIntervalo] = useState(texto(campanha.intervalo_segundos));
  const [intervaloMax, setIntervaloMax] = useState(texto(campanha.intervalo_max_segundos ?? null));
  const [tetoDia, setTetoDia] = useState(texto(campanha.teto_diario));
  const [tetoHora, setTetoHora] = useState(texto(campanha.teto_horario));
  const [velocidade, setVelocidade] = useState<Velocidade>(campanha.velocidade ?? "gradual");
  const [emBaloes, setEmBaloes] = useState(campanha.split_messages === true);
  const ehOficial = campanha.message_mode === "template";
  // O broadcast só existe quando o provedor do número o faz (migration 0712), e
  // as variáveis que decidem se ele serve são as do modelo desta campanha.
  const doCanal = useModelosDaCampanha(ehOficial ? (campanha.channel_session_id ?? "") : "");
  const transmissaoNoNumero = ehOficial && doCanal.data?.transmissao === true;
  const modeloDaCampanha =
    doCanal.data?.modelos.find(
      (m) => m.name === campanha.provider_template_name && m.language === campanha.provider_template_language,
    ) ?? null;
  const variaveisDoBroadcast = variaveisParaOBroadcast(modeloDaCampanha, campanha.provider_template_variables);
  const velocidadeEfetiva: Velocidade = !ehOficial
    ? "gradual"
    : velocidade === "transmissao" && !transmissaoNoNumero && !doCanal.isLoading
      ? "rapida"
      : velocidade;
  const emBroadcast = velocidadeEfetiva === "transmissao";
  const broadcastTravado = emBroadcast && variaveisQueImpedemOBroadcast(variaveisDoBroadcast).length > 0;
  // A lista já está com o provedor: a velocidade não muda mais (a rota recusa).
  const listaEntregue = !!campanha.provider_broadcast_id;

  const encerrada = campanha.status === "completed" || campanha.status === "cancelled";
  if (encerrada) return null;

  return (
    <div id="ritmo" className="scroll-mt-28">
      <SecaoDaTela
        titulo={t("Ritmo desta campanha")}
        frase={t("Em branco, vale o ritmo do número. O que você puser aqui só deixa mais devagar.")}
      >
        <VelocidadeDaCampanha
          valor={velocidadeEfetiva}
          onChange={setVelocidade}
          ehOficial={ehOficial}
          nome="r-velocidade"
          desabilitado={listaEntregue}
          transmissao={transmissaoNoNumero ? { variaveis: variaveisDoBroadcast } : null}
        />
        {listaEntregue && (
          <p className="text-sm text-text-muted" data-testid="broadcast-entregue">
            {t("A lista já foi entregue de uma vez. Para parar o envio, cancele a campanha.")}
          </p>
        )}
        {!emBroadcast && (
          <CampoDeRitmo id="r-hora" rotulo={t("Mensagens por hora")} valor={tetoHora} onChange={setTetoHora} />
        )}
        {!emBroadcast && (
          <CampoDeRitmo id="r-dia" rotulo={t("Mensagens por dia")} valor={tetoDia} onChange={setTetoDia} />
        )}
        {velocidadeEfetiva === "gradual" && (
          <CampoDeRitmo
            id="r-intervalo"
            rotulo={t("Pausa mínima entre mensagens (segundos)")}
            valor={intervalo}
            onChange={setIntervalo}
          />
        )}
        {velocidadeEfetiva === "gradual" && (
          <CampoDeRitmo
            id="r-intervalo-max"
            rotulo={t("Pausa máxima entre mensagens (segundos)")}
            opcional
            valor={intervaloMax}
            onChange={setIntervaloMax}
          />
        )}
        <JanelaDeEnvio prefixo="r" valor={janela} onChange={onJanelaChange} />
        {/* Modelo aprovado sai como a plataforma aprovou: nunca se divide. */}
        {!ehOficial && (
          <Liga
            id="r-baloes"
            nome={t("Mandar cada parágrafo numa mensagem")}
            marcado={emBaloes}
            aoMudar={setEmBaloes}
          >
            {t("Até 3 por pessoa. Cada uma conta no limite do dia.")}
          </Liga>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={editar.isPending || broadcastTravado || janelaIncompleta(janela)}
            onClick={() =>
              editar.mutate({
                // Na rápida o intervalo não vale: a rajada tem o próprio espaçamento.
                // No broadcast a tela não oferece os máximos da campanha: a lista sai inteira,
                // e quem freia é o teto diário do número (`tetoDaTransmissao`).
                intervalo_segundos: velocidadeEfetiva === "gradual" ? numero(intervalo) : null,
                intervalo_max_segundos:
                  velocidadeEfetiva === "gradual" && numero(intervalo) !== null ? numero(intervaloMax) : null,
                ...(ehOficial && !listaEntregue ? { velocidade: velocidadeEfetiva } : {}),
                teto_diario: emBroadcast ? null : numero(tetoDia),
                teto_horario: emBroadcast ? null : numero(tetoHora),
                janela_inicio_hora: numero(janela.inicio),
                janela_fim_hora: numero(janela.fim),
                ...(ehOficial ? {} : { split_messages: emBaloes }),
              })
            }
          >
            {editar.isPending ? t("Salvando…") : t("Salvar ritmo")}
          </Button>
          {editar.isSuccess && !editar.isPending && (
            <span role="status" className="text-text-muted">
              {t("Ritmo salvo.")}
            </span>
          )}
        </div>
      </SecaoDaTela>
    </div>
  );
}

function CampoDeRitmo({
  id,
  rotulo,
  opcional,
  valor,
  onChange,
}: {
  id: string;
  rotulo: string;
  opcional?: boolean;
  valor: string;
  onChange: (v: string) => void;
}) {
  return (
    <Campo nome={rotulo} para={id} opcional={opcional}>
      <input id={id} type="number" min={0} className={CAMPO} value={valor} onChange={(e) => onChange(e.target.value)} />
    </Campo>
  );
}

/** `null` vira campo vazio — e campo vazio volta a ser `null`, que é "herda o número". */
function texto(valor: number | null): string {
  return valor === null || valor === undefined ? "" : String(valor);
}

function numero(valor: string): number | null {
  const limpo = valor.trim();
  if (limpo === "") return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

const ROTULO_DA_ACAO: Record<AcaoDeCampanha, string> = {
  preparar: "Preparar lista",
  iniciar: "Iniciar envio",
  agendar: "Agendar para depois",
  pausar: "Pausar envio",
  retomar: "Retomar envio",
  cancelar: "Cancelar campanha",
  duplicar: "Duplicar",
  testar: "Enviar teste",
};

const ROTULO_DO_DESTINATARIO: Record<string, string> = {
  pending: "Na fila",
  queued: "Na fila",
  sending: "Enviando",
  sent: "Enviada",
  delivered: "Entregue",
  read: "Lida",
  replied: "Respondeu",
  failed: "Falhou",
  skipped: "Fora da lista",
  cancelled: "Cancelada",
  opted_out: "Pediu para sair",
  personal: "Contato pessoal",
};

const TOM_DO_DESTINATARIO: Record<string, TomDoSelo> = {
  replied: "ok",
  read: "equipe",
  delivered: "equipe",
  sent: "equipe",
  failed: "espera",
};

/** O que não dá para ler agora: em branco, nunca zero. */
const SEM_NUMERO = "–";

function fraseDoEstado(
  c: CampanhaDetalhada,
  t: (s: string) => string,
  data: ReturnType<typeof useDataEscrita>,
): string {
  const com = (frase: string, iso: string | null, hora = true) =>
    iso ? t(frase).replace("{data}", () => data(iso, { hora })) : null;
  switch (c.status) {
    case "draft":
      return t("Rascunho. Prepare a lista para ver quem recebe.");
    case "preparing":
      return t("Montando a lista de quem recebe.");
    case "ready":
      return t("Lista pronta. Nada foi enviado ainda.");
    case "scheduled":
      return com("Agendada para {data}.", c.scheduled_at) ?? t("Agendada.");
    case "running":
      return com("Enviando desde {data}, com pausas entre as mensagens.", c.started_at) ?? t("Enviando.");
    case "paused":
      return com("Pausada em {data}. Quem falta continua na fila.", c.paused_at) ?? t("Pausada.");
    case "completed":
      return com("Terminou em {data}.", c.completed_at) ?? t("Concluída.");
    case "cancelled":
      return com("Cancelada em {data}. Quem faltava não recebe mais.", c.cancelled_at) ?? t("Cancelada.");
    default:
      return t("O envio parou por um problema.");
  }
}

/** Por que ficou de fora ou por que falhou. */
function motivoDoDestinatario(d: Destinatario, nomeDoNumero: string, t: (s: string) => string) {
  if (d.eligibility_status === "excluded") return t(d.legenda_da_exclusao ?? rotuloDoMotivo(d.exclusion_reason));
  // A falha do MODO DE TESTE DO CANAL não se explica sozinha: a frase diz o número,
  // a regra e o caminho (#5386).
  if (d.codigo_da_falha === "pre_go_live" || d.codigo_da_falha === "pre_go_live_indisponivel") {
    return (
      <span className="block text-sm md:max-w-md" data-testid="motivo-da-falha">
        {t(
          d.codigo_da_falha === "pre_go_live"
            ? "O número {numero} desta campanha está em modo de teste: só os números da lista de teste recebem. Libere em Conexões › esse número › “Configurar acesso da IA”."
            : "Não foi possível verificar o acesso do número {numero}: nenhuma mensagem foi enviada. Confira em Conexões › esse número › “Configurar acesso da IA”.",
        ).replace("{numero}", () => nomeDoNumero)}{" "}
        <Link href="/app/connections" className="font-semibold text-cta-forte underline underline-offset-4">
          {t("Abrir Conexões")}
        </Link>
      </span>
    );
  }
  return d.motivo_da_falha ? (
    <span className="block text-sm md:max-w-md" data-testid="motivo-da-falha">
      {t(d.motivo_da_falha)}
    </span>
  ) : (
    ""
  );
}

function rotuloDoMotivo(motivo: string | null): string {
  if (!motivo) return "Fora da lista";
  return (TEXTO_DA_EXCLUSAO as Record<string, string>)[motivo] ?? motivo;
}

/** Quantos o filtro conta, pelas métricas da campanha. */
function contagemDoFiltro(
  valor: string,
  c: { total: number; excluidos: number; pendentes: number; naFila: number; enviando: number; enviados: number; entregues: number; lidos: number; responderam: number; falharam: number },
): number {
  switch (valor) {
    case "":
      return c.total;
    case "fila":
      return c.pendentes + c.naFila + c.enviando;
    case "enviadas":
      return c.enviados;
    case "entregues":
      return c.entregues;
    case "lidas":
      return c.lidos;
    case "responderam":
      return c.responderam;
    case "skipped":
      return c.excluidos;
    case "failed":
      return c.falharam;
    default:
      return 0;
  }
}

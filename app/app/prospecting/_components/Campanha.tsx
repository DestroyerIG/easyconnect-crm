"use client";

import Link from "next/link";
import { useState } from "react";

import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { NOME_DO_CAMPO, Segmento } from "@/components/tela/Campo";
import { FILTRO, FILTRO_LIGADO, FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { LinhaDaLista, NumerosDaTela, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Paginacao } from "@/components/ui/paginacao";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { FILTROS_DA_LISTA, type FiltroDaLista } from "@/lib/prospecting/filtros-da-lista";
import { TETO_DIARIO_DE_MIDIA_POR_NUMERO } from "@/lib/prospecting/midia-da-abordagem";
import { previaAprovadaDoAgente, previaValida } from "@/lib/prospecting/previa";
import { ROTULOS_DAS_OFERTAS } from "@/lib/prospecting/schema";
import { cn } from "@/lib/utils";

import { Avisos } from "./Avisos";
import { ListaDeEscolha } from "./ListaDeEscolha";
import { MenuDaCampanha } from "./MenuDaCampanha";
import { Conta, Faixa, LIGACAO, usePedacosDaConta } from "./Partes";
import { nomeDoNumero } from "./PassoQuem";
import {
  contaDaCampanha,
  fraseDaEmpresa,
  grupoDaEmpresa,
  janelaEmTexto,
  nomeDaCampanha,
  origemDaCampanha,
  situacaoDaEmpresa,
  situacaoDoSite,
  type Campaign,
  type Candidate,
  type GrupoDaEmpresa,
} from "./regras";
import type { Prospeccao } from "./useProspeccao";
import { useRitmoEmFrase } from "./useRitmoEmFrase";

type Parte = "campanha" | "respostas" | "configuracao";

/** Uma campanha que já começou: andando, pausada ou concluída. */
export function Campanha({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const ritmo = useRitmoEmFrase(p);
  const parte: Parte =
    p.lugar.passo === "respostas" || p.lugar.passo === "configuracao" ? p.lugar.passo : "campanha";
  const concluida = c.status === "completed";
  const pausada = c.status === "paused";
  const total = p.marcadas.length;

  const frase = concluida
    ? t("A fila terminou. Quem responder continua sendo atendido.")
    : pausada
      ? p.campanhaArquivada
        ? t("Arquivada. Traga de volta para retomar os envios.")
        : p.aprovacoesPendentes > 0
          ? t("Pausada até você aprovar as mensagens.")
          : c.pausada_pela_janela
            ? t("Fora do horário da campanha. Ela volta sozinha na próxima abertura.")
            : t("Pausada. Nenhuma empresa nova recebe mensagem.")
      : ritmo(c);

  // Escolher quem fica na fila de uma campanha pausada: a mesma lista do preparo.
  if (p.lugar.passo === "empresas" && p.naFilaPausada)
    return (
      <div className="grid gap-5">
        <TopoDaTela
          voltar={{ href: `/app/prospecting?campanha=${c.id}`, nome: nomeDaCampanha(c, t) }}
          titulo={t("Quem fica na fila")}
          frase={t("A campanha está pausada. Mude o que precisar e depois retome.")}
        >
          <Button onClick={() => p.ir({ campanha: c.id })}>{t("Pronto")}</Button>
          <MenuDaCampanha p={p} c={c} />
        </TopoDaTela>
        <Avisos p={p} />
        <ListaDeEscolha p={p} />
      </div>
    );

  return (
    <div className="grid gap-5">
      <TopoDaTela
        voltar={{
          href: p.campanhaArquivada ? "/app/prospecting?passo=arquivadas" : "/app/prospecting",
          nome: p.campanhaArquivada ? t("Arquivadas") : t("Prospecção"),
        }}
        titulo={nomeDaCampanha(c, t)}
        frase={frase}
      >
        {p.campanhaArquivada ? (
          <Button disabled={p.busy} onClick={() => p.setArquivando(c)}>
            {t("Trazer de volta")}
          </Button>
        ) : (
          <>
            {p.podePausar || c.status === "running" ? (
              <Button
                variant="outline"
                disabled={!p.podePausar}
                onClick={() => {
                  p.setDepoisDePausar(null);
                  p.setConfirmando("pausar");
                }}
              >
                {t("Pausar")}
              </Button>
            ) : null}
            {pausada && p.configCompleta ? (
              <Button disabled={p.busy} onClick={() => p.setConfirmando("retomar")}>
                {t("Retomar")}
              </Button>
            ) : null}
          </>
        )}
        <MenuDaCampanha p={p} c={c} />
      </TopoDaTela>
      <AbasDaTela
        rotulo={t("Partes da campanha")}
        abas={[
          { id: "campanha", nome: t("Empresas") },
          { id: "respostas", nome: t("Respostas") },
          { id: "configuracao", nome: t("Como foi configurada") },
        ]}
        atual={parte}
        aoMudar={(id: Parte) => p.ir({ campanha: c.id, passo: id === "campanha" ? null : id })}
      />
      <Avisos p={p} />
      {/* O motivo da pausa é gravado em português pelo worker (`motivo-da-pausa.ts`) e o
          dicionário devolve o espanhol; texto fora dele volta como veio. */}
      {c.error ? (
        <Faixa tom="espera" papel="alert" titulo={t("Por que parou")}>
          <span className="text-text">{t(c.error)}</span>
        </Faixa>
      ) : null}
      {/* Só enquanto pausada: depois de retomar, "retome" seria mentira. */}
      {p.reciboAdicionar?.campaignId === c.id && pausada ? (
        <Faixa tom="ok" papel="status">
          <span className="text-text">{p.reciboAdicionar.texto}</span>
        </Faixa>
      ) : null}
      {pausada && p.aprovacoesPendentes > 0 ? (
        <Faixa
          tom="espera"
          testId="mensagens-por-ler"
          titulo={
            p.aprovacoesPendentes === 1
              ? t("1 mensagem espera a sua leitura")
              : t("{n} mensagens esperam a sua leitura").replace("{n}", () => String(p.aprovacoesPendentes))
          }
          acoes={
            <Button size="sm" onClick={() => p.ir({ campanha: c.id, empresa: p.aprovacoes[0]!.id })}>
              {t("Ler a primeira")}
            </Button>
          }
        >
          {t("A fila só continua depois da aprovação.")}
        </Faixa>
      ) : null}
      {parte === "respostas" ? (
        <Respostas p={p} />
      ) : parte === "configuracao" ? (
        <Configuracao p={p} c={c} />
      ) : (
        <Empresas p={p} c={c} total={total} concluida={concluida} />
      )}
    </div>
  );
}

function Empresas({ p, c, total, concluida }: { p: Prospeccao; c: Campaign; total: number; concluida: boolean }) {
  const t = useT();
  const pedacos = usePedacosDaConta();
  const conta = contaDaCampanha(p.candidates);
  const responderam = conta.responderam + conta.querem;
  const abordadas = conta.abordadas + responderam + conta.pararam;
  const funil = p.stages.find((s) => s.pipeline_id === p.config.pipeline_id)?.pipeline_name;
  const lendo = c.status === "paused" && p.config.exigir_aprovacao_da_previa === true;

  const grupos: { id: GrupoDaEmpresa | "todas"; nome: string; quantos: number }[] = [
    { id: "todas", nome: t("Todas"), quantos: p.candidates.length },
    { id: "fila", nome: t("Na fila"), quantos: conta.fila },
    { id: "abordadas", nome: t("Abordadas"), quantos: conta.abordadas },
    { id: "responderam", nome: t("Responderam"), quantos: responderam },
    { id: "pararam", nome: t("Pararam"), quantos: conta.pararam },
    { id: "fora", nome: t("De fora"), quantos: conta.fora },
  ];

  return (
    <>
      <Conta pedacos={pedacos(conta, concluida)} />
      {!concluida && (conta.pararam > 0 || conta.fora > 0) ? (
        <p>
          {conta.pararam === 1
            ? t("Outra 1 pediu para parar e saiu da campanha.")
            : conta.pararam > 1
              ? t("Outras {n} pediram para parar e saíram da campanha.").replace("{n}", () => String(conta.pararam))
              : null}{" "}
          {conta.fora > 0
            ? t("{n} ficaram de fora ou não puderam receber.").replace("{n}", () => String(conta.fora))
            : null}
        </p>
      ) : null}
      {concluida ? (
        <>
          <NumerosDaTela
            numeros={[
              {
                nome: t("Responderam"),
                valor: abordadas > 0 ? `${Math.round((responderam / abordadas) * 100)}%` : "0%",
                detalhe: t("{n} de {total}")
                  .replace("{n}", () => String(responderam))
                  .replace("{total}", () => String(abordadas)),
              },
              {
                nome: t("Querem conversar"),
                valor: conta.querem,
                detalhe: funil ? t("no funil {nome}").replace("{nome}", () => funil) : undefined,
              },
              ...(c.cost_usd !== null
                ? [{ nome: t("Gasto na busca"), valor: `US$ ${Number(c.cost_usd).toFixed(2).replace(".", ",")}` }]
                : []),
            ]}
          />
          <div className="flex flex-wrap gap-2.5">
            {c.search?.niche ? (
              <Button
                onClick={() => {
                  p.setBuscaInicial({ niche: c.search?.niche ?? "", location: c.search?.location ?? "" });
                  p.ir({ passo: "nova" });
                }}
              >
                {t("Buscar mais empresas")}
              </Button>
            ) : null}
            <Button variant="outline" disabled={total === 0} onClick={() => p.setBaixarAberto(true)}>
              {t("Baixar a lista")}
            </Button>
          </div>
        </>
      ) : null}
      {p.configCompleta?.midia_da_abordagem ? <AvisoDoArquivo /> : null}
      <FiltrosDaTela
        busca={p.procura}
        aoBuscar={p.setProcura}
        rotuloDaBusca={t("Buscar empresa")}
        rotuloDosFiltros={t("Situação das empresas")}
        filtros={grupos.filter((g) => g.id === "todas" || g.quantos > 0 || g.id === p.grupo)}
        atual={p.grupo}
        aoEscolher={(id) => p.setGrupo(id as GrupoDaEmpresa | "todas")}
      >
        <MaisFiltros p={p} />
      </FiltrosDaTela>
      {p.visiveis.length === 0 ? (
        <QuadroDaTela titulo={t("Nada encontrado")} frase={t("Tente outro nome ou outro filtro.")} />
      ) : (
        <TabelaDaTela
          rotulo={t("Empresas da campanha")}
          testId="empresas-da-campanha"
          linhas={p.visiveisDaPagina}
          chave={(x) => x.id}
          aoAbrir={(x) => p.ir({ campanha: c.id, empresa: x.id })}
          colunas={[
            {
              nome: t("Empresa"),
              celula: (x) => (
                <span className="block min-w-0">
                  <button
                    type="button"
                    onClick={() => p.ir({ campanha: c.id, empresa: x.id })}
                    className="rounded-sm text-left font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                  >
                    {x.data.name}
                  </button>
                  {x.data.category ? <span className="block text-sm text-text-muted">{x.data.category}</span> : null}
                </span>
              ),
            },
            { nome: t("Situação"), celula: (x) => <SituacaoDaLinha p={p} c={c} x={x} lendo={lendo} /> },
            lendo
              ? {
                  nome: t("Primeira mensagem"),
                  celula: (x: Candidate) => {
                    const texto = previaValida(x.data, p.fonteDaCampanha)?.texto;
                    return texto ? (
                      <span className="line-clamp-2 max-w-[44ch] text-text-muted">{texto}</span>
                    ) : (
                      <span className="text-text-muted">{t("Ainda não escrita")}</span>
                    );
                  },
                }
              : {
                  nome: t("O que falta no site"),
                  celula: (x: Candidate) => situacaoDoSite(x.data, p.agora, t).nome,
                },
            { nome: t("Próximo passo"), celula: (x) => <ProximoPasso x={x} /> },
          ]}
        />
      )}
      {p.visiveis.length > 20 ? <Paginacao {...p.paginacao} /> : null}
      {c.skipped_count > 0 ? (
        <p className="text-[15px] text-text-muted">
          {t("{n} resultados repetidos ou indisponíveis foram desconsiderados.").replace("{n}", () =>
            String(c.skipped_count),
          )}
        </p>
      ) : null}
    </>
  );
}

function SituacaoDaLinha({ p, c, x, lendo }: { p: Prospeccao; c: Campaign; x: Candidate; lendo: boolean }) {
  const t = useT();
  const dia = useDataEscrita();
  const s = situacaoDaEmpresa(x, t);
  const porAprovar = lendo && p.aprovacoes.some((a) => a.id === x.id);
  const aprovada =
    lendo &&
    !porAprovar &&
    grupoDaEmpresa(x) === "fila" &&
    !!previaAprovadaDoAgente(x.data, p.config.agent_id, p.config.briefing_editado_em, p.fonteDaCampanha);
  const entrega: Record<string, string> = {
    failed: t("O WhatsApp não entregou"),
    delivered: t("Entregue"),
    read: t("Lida"),
  };
  return (
    <span className="grid justify-items-start gap-1 max-md:justify-items-end">
      {porAprovar ? (
        <Selo tom="espera">{t("Aprovar")}</Selo>
      ) : aprovada ? (
        <Selo tom="ok">{t("Aprovada")}</Selo>
      ) : (
        <Selo tom={s.tom}>{s.nome}</Selo>
      )}
      {x.progress === "sent" && x.attempted_at ? (
        <span className="text-sm text-text-muted">{dia(x.attempted_at, { hora: true })}</span>
      ) : null}
      {x.error ? <span className="text-sm text-text-muted">{t(x.error)}</span> : null}
      {x.message_status && entrega[x.message_status] && !x.error ? (
        <span className="text-sm text-text-muted">{entrega[x.message_status]}</span>
      ) : null}
      {/* Só quem já recebeu a 1ª mensagem: o worker grava automatic_sends=1 quando ela sai. */}
      {c.config?.exit_offer === "second_message" && (x.automatic_sends ?? 0) > 0 ? (
        <span className="text-sm text-text-muted">
          {x.exit_offered_at ? t("Saída oferecida") : t("Saída ainda não oferecida")}
        </span>
      ) : null}
    </span>
  );
}

function ProximoPasso({ x }: { x: Candidate }) {
  const t = useT();
  const grupo = grupoDaEmpresa(x);
  const conversa = x.conversation_id ? `/app/inbox?id=${x.conversation_id}` : null;
  if ((grupo === "responderam" || grupo === "querem") && conversa)
    return (
      <Link className={LIGACAO} href={conversa}>
        {grupo === "querem" ? t("Marcar conversa") : t("Responder agora")}
      </Link>
    );
  return (
    <>
      {grupo === "abordadas"
        ? t("A IA espera resposta")
        : grupo === "pararam"
          ? t("Não recebe mais")
          : grupo === "fila"
            ? t("Espera a vez")
            : ""}
    </>
  );
}

/** Filtros que somam com a situação, e a ordem da lista. */
function MaisFiltros({ p }: { p: Prospeccao }) {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  const nomes: Record<FiltroDaLista, string> = {
    whatsapp: t("Tem WhatsApp"),
    sem_site: t("Sem site"),
    so_rede_social: t("Só rede social"),
    com_email: t("Com e-mail"),
  };
  const ligados = p.filtros.size + (p.ordenar ? 1 : 0);
  return (
    <>
      <button
        type="button"
        data-testid="mais-filtros"
        className={cn(FILTRO, ligados > 0 && FILTRO_LIGADO)}
        onClick={() => setAberto(true)}
      >
        {t("Mais filtros")} {ligados > 0 ? <span className="tabular-nums">{ligados}</span> : null}
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("Filtrar empresas")}</DialogTitle>
          </DialogHeader>
          <div>
            <span id="filtros-de-empresas" className={NOME_DO_CAMPO}>
              {t("Só as empresas")}
            </span>
            <div role="group" aria-labelledby="filtros-de-empresas" className="flex flex-wrap gap-1">
              {FILTROS_DA_LISTA.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={p.filtros.has(f)}
                  className={cn(FILTRO, p.filtros.has(f) && FILTRO_LIGADO)}
                  onClick={() =>
                    p.setFiltros((atuais) => {
                      const proximos = new Set(atuais);
                      if (!proximos.delete(f)) proximos.add(f);
                      return proximos;
                    })
                  }
                >
                  {nomes[f]} <span className="tabular-nums">{p.contagemDosFiltros[f]}</span>
                </button>
              ))}
            </div>
          </div>
          <Segmento
            nome={t("Ordem")}
            valor={p.ordenar || "recentes"}
            opcoes={[
              { valor: "recentes", nome: t("Mais novas primeiro") },
              { valor: "score", nome: t("Mais promissoras primeiro") },
            ]}
            aoMudar={(v) => p.setOrdenar(v === "score" ? "score" : "")}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                p.setFiltros(new Set());
                p.setOrdenar("");
              }}
            >
              {t("Limpar")}
            </Button>
            <Button onClick={() => setAberto(false)}>{t("Pronto")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** O mesmo arquivo para muitos números frios pesa no bloqueio (doc 358, 2A). */
function AvisoDoArquivo() {
  const t = useT();
  return (
    <Faixa tom="espera" papel="note">
      {t(
        "Atenção: esta campanha manda o mesmo arquivo junto da primeira mensagem. Quando muita gente que não conhece você recebe o mesmo arquivo, aumenta o risco de o WhatsApp bloquear o seu número. Por segurança, cada número manda o arquivo em no máximo {teto} abordagens por dia; depois disso, as abordagens do dia saem só com o texto.",
      ).replace("{teto}", String(TETO_DIARIO_DE_MIDIA_POR_NUMERO))}
    </Faixa>
  );
}

/** Quem respondeu, com o atalho para a conversa. */
function Respostas({ p }: { p: Prospeccao }) {
  const t = useT();
  const quem = p.candidates.filter((x) => ["querem", "responderam"].includes(grupoDaEmpresa(x)));
  const etapa = p.stages.find((s) => s.id === p.config.qualified_stage_id);
  if (quem.length === 0)
    return (
      <QuadroDaTela
        titulo={t("Ninguém respondeu ainda")}
        frase={t("Quando uma empresa responder, ela aparece aqui e na Caixa de entrada.")}
      />
    );
  return (
    <div className="max-w-[860px]">
      <QuadroDaTela className="py-1.5! md:py-2!">
        <ul className="m-0 list-none p-0">
          {quem.map((x) => {
            const quer = grupoDaEmpresa(x) === "querem";
            return (
              <LinhaDaLista key={x.id} titulo={x.data.name} detalhe={fraseDaEmpresa(x.data, t)}>
                <Selo tom={quer ? "ok" : "espera"} className="max-md:hidden">
                  {quer ? t("Quer conversar") : t("Respondeu")}
                </Selo>
                {x.conversation_id ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/app/inbox?id=${x.conversation_id}`}>{t("Abrir conversa")}</Link>
                  </Button>
                ) : null}
              </LinhaDaLista>
            );
          })}
        </ul>
      </QuadroDaTela>
      {etapa ? (
        <p className="mt-3.5 text-[15px] text-text-muted">
          {t("Quem quer conversar já está na etapa {etapa} do funil {funil}.")
            .replace("{etapa}", () => etapa.name)
            .replace("{funil}", () => etapa.pipeline_name)}
        </p>
      ) : null}
    </div>
  );
}

/** O que foi escolhido ao começar, com o atalho para o que ainda dá para mudar. */
function Configuracao({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const cfg = p.configCompleta;
  if (!cfg) return null;
  const agente = p.agents.find((a) => a.id === cfg.agent_id);
  const numero = p.channels.find((x) => x.id === cfg.channel_session_id);
  const etapa = (id: string) => p.stages.find((s) => s.id === id);
  const media = p.scoreMedio();
  const semFicha = cfg.usar_ficha_digital === false;
  /** Ritmo e oferta mudam com a campanha pausada: andando, o clique oferece a pausa. */
  const mudar = (fazer: () => void) => () => {
    if (p.podeMudar) return fazer();
    p.setDepoisDePausar({ fazer });
    p.setConfirmando("pausar");
  };
  const podeOferecer = c.status !== "completed";
  const botaoMudar = (oQue: string, aoClicar: () => void) =>
    podeOferecer ? (
      <button type="button" className={LIGACAO} aria-label={oQue} disabled={p.busy} onClick={aoClicar}>
        {t("Mudar")}
      </button>
    ) : null;
  const assunto = semFicha
    ? t("Só a sua oferta")
    : `${t("O que falta no site")}. ${(cfg.ofertas ?? ["site"]).map((o) => t(ROTULOS_DAS_OFERTAS[o])).join(", ")}`;
  return (
    <div className="max-w-[860px]">
      <QuadroDaTela className="py-1.5! md:py-2!">
        <ul className="m-0 list-none p-0">
          <LinhaDaLista titulo={t("Agente")} detalhe={agente?.name ?? t("Agente removido")}>
            <Link className={LIGACAO} href={`/app/ai/agents/${cfg.agent_id}`}>
              {t("Ver")}
            </Link>
          </LinhaDaLista>
          <LinhaDaLista titulo={t("Número")} detalhe={numero ? nomeDoNumero(numero) : t("Conexão removida.")}>
            {numero ? (
              <Selo tom={numero.status === "WORKING" ? "ok" : "espera"}>
                {numero.status === "WORKING" ? t("Conectado") : t("Desconectado")}
              </Selo>
            ) : null}
          </LinhaDaLista>
          <LinhaDaLista
            titulo={t("Ritmo")}
            detalhe={t("{n} por dia, {min} minutos entre uma e outra")
              .replace("{n}", () => String(cfg.daily_limit))
              .replace("{min}", () => String(cfg.interval_minutes))}
          >
            {botaoMudar(t("Mudar o ritmo"), mudar(() => p.alternarEdicaoDoRitmo(c)))}
          </LinhaDaLista>
          <LinhaDaLista
            titulo={t("Horário")}
            detalhe={cfg.janela ? janelaEmTexto(cfg.janela, t) : t("O do próprio número")}
          />
          <LinhaDaLista titulo={t("Oferta")} detalhe={cfg.instruction}>
            {botaoMudar(t("Mudar a oferta"), mudar(() => p.alternarEdicaoDaInstrucao(c)))}
          </LinhaDaLista>
          <LinhaDaLista titulo={t("Quando chamar você")} detalhe={cfg.qualification} />
          <LinhaDaLista
            titulo={t("Assunto da primeira mensagem")}
            detalhe={
              (cfg.fonte_da_abordagem ?? "estrategia") === "agente" ? t("O roteiro do agente") : assunto
            }
          />
          <LinhaDaLista
            titulo={t("Aprovar cada mensagem antes")}
            detalhe={
              cfg.exigir_aprovacao_da_previa
                ? t("Ninguém recebe sem você ler.")
                : t("Desligado. O agente envia sozinho.")
            }
          />
          <LinhaDaLista
            titulo={t("Funil")}
            detalhe={[etapa(cfg.stage_id), etapa(cfg.qualified_stage_id)].every(Boolean)
              ? t("{funil}: entra em {entra} e, se quiser conversar, vai para {vai}")
                  .replace("{funil}", () => etapa(cfg.stage_id)!.pipeline_name)
                  .replace("{entra}", () => etapa(cfg.stage_id)!.name)
                  .replace("{vai}", () => etapa(cfg.qualified_stage_id)!.name)
              : t("Uma das etapas foi removida")}
          />
          <LinhaDaLista
            titulo={t("Opção de parar")}
            detalhe={cfg.exit_offer === "second_message" ? t("Na segunda mensagem") : t("Na primeira mensagem")}
          >
            <Selo tom="ok">{t("Ligada")}</Selo>
          </LinhaDaLista>
          {cfg.midia_da_abordagem ? (
            <LinhaDaLista titulo={t("Arquivo")} detalhe={t("Vai junto da primeira mensagem")} />
          ) : null}
          {cfg.contact_tags?.length ? (
            <LinhaDaLista titulo={t("Etiquetas")} detalhe={cfg.contact_tags.join(", ")} />
          ) : null}
          <LinhaDaLista titulo={t("Avaliação de legítimo interesse")} detalhe={cfg.legal_basis_ref} />
          <LinhaDaLista
            titulo={t("Origem")}
            detalhe={[origemDaCampanha(c, t), c.search?.location].filter(Boolean).join(", ")}
          />
          {c.cost_usd !== null ? (
            <LinhaDaLista
              titulo={t("Gasto na busca")}
              detalhe={`US$ ${Number(c.cost_usd).toFixed(2).replace(".", ",")}`}
            />
          ) : null}
          {media ? (
            <LinhaDaLista
              titulo={t("Potencial médio das empresas")}
              detalhe={t("{n} de 100").replace("{n}", () => media)}
            />
          ) : null}
        </ul>
      </QuadroDaTela>
    </div>
  );
}

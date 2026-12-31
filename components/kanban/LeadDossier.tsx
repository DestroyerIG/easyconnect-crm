"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import type { CustomFieldDef } from "@/components/contacts/CustomFieldsEditor";
import { NiveisDaOrigem } from "@/components/contacts/NiveisDaOrigem";
import { FinanceiroDoVinculo } from "@/components/financeiro/FinanceiroDoVinculo";
import { AnotacoesDoCliente } from "@/components/inbox/AnotacoesDoCliente";
import { Fita, type CorDaFita } from "@/components/marca/Fita";
import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { CaixaDaIa } from "@/components/tela/CaixaDaIa";
import { DadosEmPares, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { VendasDoNegocio } from "@/components/vendas/VendasDoNegocio";
import { useActiveOrg, usePermission, useUser } from "@/hooks/auth/AuthProvider";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { useDecidirProximaAcao } from "@/hooks/kanban/useNextAction";
import { useContatosRelacionados } from "@/hooks/leads/useContatosRelacionados";
import { useLeadTimeline } from "@/hooks/leads/useLeadTimeline";
import { ROLE_RANK } from "@/lib/auth/types";
import { podeEditarDiagnostico } from "@/lib/contacts/diagnostico-do-contato";
import { rotuloDaOrigem } from "@/lib/contacts/rotulo-da-origem";
import { diasNaEtapa, ehDesfecho, montarBarraDeEtapas, type EtapaDaBarra } from "@/lib/kanban/barra-de-etapas";
import { resolveLeadOwner } from "@/lib/kanban/owner";
import type { AbaDoNegocio } from "@/lib/leads/abas-do-negocio";
import { actorName } from "@/lib/leads/activity-vocabulary";
import type { AtalhoDoCard } from "@/lib/leads/atalhos-do-card";
import { origemDoContato } from "@/lib/leads/origem-do-contato";
import { formatValorDoNegocio, MOEDA_PADRAO } from "@/lib/money";
import type { TimelineItemView } from "@/lib/types/contacts";
import type { Lead } from "@/lib/types/leads";
import { cn } from "@/lib/utils";

import { AcoesDoNegocio } from "./AcoesDoNegocio";
import { AnotarNoNegocio } from "./AnotarNoNegocio";
import { ArquivosDoNegocio } from "./ArquivosDoNegocio";
import { AtalhosDoNegocio } from "./AtalhosDoCard";
import { ClassificacaoComercial } from "./ClassificacaoComercial";
import { ContatoDoNegocio } from "./ContatoDoNegocio";
import { ConversasDosNumeros } from "./ConversasDosNumeros";
import { LeadFieldsForm, type ControleDosCamposDoNegocio } from "./LeadFieldsForm";
import { LeadTimeline } from "./LeadTimeline";
import { PropostasDoNegocio } from "./PropostasDoNegocio";
import { RetomarComoNovoNegocioDialog } from "./RetomarComoNovoNegocioDialog";
import { RevisaoDoDocumento } from "./RevisaoDoDocumento";
import { ScoreSlot } from "./ScoreSlot";
import { TarefasDoNegocio } from "./TarefasDoNegocio";

/**
 * A página do negócio: o topo com a próxima ação e quatro partes (resumo, dados,
 * propostas e arquivos, vendas). Negócio encerrado troca o alto do resumo por como
 * fechou e o que fazer agora; o resto continua à mão.
 */
export function LeadDossier({
  lead,
  pipelineId,
  nomeDoFunil,
  voltarHref,
  abaInicial = "resumo",
  fieldDefs = [],
  ownerNames,
  etapas,
  onMudarEtapa,
  aoMudar,
  aoAbrirNegocio,
  atalhos = [],
  arquivado = false,
}: {
  lead: Lead;
  pipelineId: string;
  nomeDoFunil: string;
  voltarHref: string;
  abaInicial?: AbaDoNegocio;
  fieldDefs?: CustomFieldDef[];
  ownerNames?: Map<string, string | null>;
  etapas: readonly EtapaDaBarra[];
  onMudarEtapa: (stageId: string) => void;
  /** Algo gravou fora do cache de consultas: a página relê o negócio. */
  aoMudar: () => void;
  aoAbrirNegocio: (leadId: string) => void;
  atalhos?: AtalhoDoCard[];
  /** Funil arquivado: só consulta. */
  arquivado?: boolean;
}) {
  const t = useT();
  const user = useUser();
  const org = useActiveOrg();
  const podeCriarContato = usePermission("contact.create");
  const [aba, setAba] = useState<AbaDoNegocio>(abaInicial);
  const formulario = useRef<ControleDosCamposDoNegocio | null>(null);
  const timeline = useLeadTimeline(lead.id, lead.contact_id);
  const relacionadas = useContatosRelacionados(lead.id);

  const papel = org ? ROLE_RANK[org.role] : 0;
  // O suporte temporário só lê, a mesma régua das rotas.
  const podeEditar = !arquivado && ((user.is_platform_admin && !user.support) || papel >= ROLE_RANK.agent);
  const podeCriarProposta = !arquivado && (user.is_platform_admin || papel >= ROLE_RANK.manager);
  const nome = lead.contact_name?.trim() || lead.contact_label?.trim() || null;
  const situacao = lead.status ?? "open";
  const moeda = (lead.currency ?? org?.currency ?? MOEDA_PADRAO).toUpperCase();

  function trocarDeAba(nova: AbaDoNegocio) {
    setAba(nova);
    const url = new URL(window.location.href);
    if (nova === "resumo") url.searchParams.delete("aba");
    else url.searchParams.set("aba", nova);
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <div
      className="grid gap-5"
      data-variante="pagina"
      // "A assinatura morreu" e "nada aconteceu" têm a mesma aparência: aqui se distinguem.
      data-realtime-status={timeline.realtimeStatus.toLowerCase()}
      data-refetch-divergencias={timeline.seguranca.divergencias}
    >
      <TopoDaTela
        titulo={
          <span data-testid="negocio-titulo">
            {nome ? t("Negócio de {nome}").replace("{nome}", () => nome) : lead.title}
          </span>
        }
        frase={<FraseDoNegocio lead={lead} etapas={etapas} comTitulo={nome !== null} />}
        voltar={{ href: voltarHref, nome: nomeDoFunil }}
      >
        <AcoesDoNegocio
          lead={lead}
          pipelineId={pipelineId}
          etapas={etapas}
          aoMudarEtapa={onMudarEtapa}
          aoMudar={aoMudar}
          voltarHref={voltarHref}
          podeEditar={podeEditar}
          podeCriarProposta={podeCriarProposta}
        />
      </TopoDaTela>

      <AbasDaTela
        rotulo={t("Partes do negócio")}
        abas={[
          { id: "resumo", nome: t("Resumo") },
          { id: "dados", nome: t("Dados") },
          { id: "documentos", nome: t("Propostas e arquivos") },
          { id: "vendas", nome: t("Vendas") },
        ]}
        atual={aba}
        aoMudar={trocarDeAba}
      />

      {aba === "resumo" && (
        <>
          <FitaDoNegocio lead={lead} etapas={etapas} />
          <ClassificacaoComercial lead={lead} podeEditar={podeEditar} aoMudar={aoMudar} />
          {situacao !== "open" && (
            <ComoTerminou
              lead={lead}
              pipelineId={pipelineId}
              etapas={etapas}
              itens={timeline.itens}
              podeEditar={podeEditar}
              aoAbrirNegocio={aoAbrirNegocio}
            />
          )}
          <SugestaoDaIa lead={lead} pipelineId={pipelineId} podeEditar={podeEditar} aoMudar={aoMudar} />
          <div className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" data-testid="negocio-colunas">
            <div className="grid min-w-0 gap-6">
              <section>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h2 className="font-display text-2xl leading-tight font-semibold">{t("O que aconteceu")}</h2>
                  {lead.conversa && (
                    <Link
                      href={`/app/inbox?id=${lead.conversa.id}`}
                      className="inline-flex min-h-9 items-center font-semibold text-cta-forte underline-offset-4 hover:underline max-md:min-h-11"
                    >
                      {t("Abrir conversa")}
                    </Link>
                  )}
                </div>
                <LeadTimeline
                  itens={timeline.itens}
                  chegouAoVivo={timeline.chegouAoVivo}
                  isLoading={timeline.isLoading}
                  isError={timeline.isError}
                />
                {podeEditar && <AnotarNoNegocio leadId={lead.id} />}
              </section>
              {(relacionadas.data?.data.length ?? 0) > 0 && (
                <QuadroDaTela titulo={t("Conversas e ligações dos outros números")}>
                  <ConversasDosNumeros leadId={lead.id} />
                </QuadroDaTela>
              )}
            </div>
            <div className="grid min-w-0 gap-4">
              <ValorECondicoes lead={lead} moeda={moeda} ownerNames={ownerNames} atalhos={atalhos} />
              <TarefasDoNegocio leadId={lead.id} contactId={lead.contact_id} podeEditar={podeEditar} aberto />
              {lead.contact_id && (
                <div data-testid="dossie-anotacoes">
                  <AnotacoesDoCliente
                    key={lead.contact_id}
                    contactId={lead.contact_id}
                    usuarioId={user.id}
                    podeEditar={podeEditarDiagnostico({}, user, org?.role ?? null)}
                  />
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {aba === "dados" && (
        <>
          <RevisaoDoDocumento
            leadId={lead.id}
            podeDecidir={podeEditar}
            aoDecidir={(confirmado) => {
              formulario.current?.confirmarCampo(confirmado);
              aoMudar();
            }}
          />
          <LeadFieldsForm
            lead={lead}
            pipelineId={pipelineId}
            fieldDefs={fieldDefs}
            controle={formulario}
            podeSalvar={podeEditar}
            depois={
              <SecaoDaTela titulo={t("Contato")} frase={t("Com quem este negócio é feito.")}>
                <ContatoDoNegocio
                  contactId={lead.contact_id}
                  pipelineId={pipelineId}
                  leadId={lead.id}
                  lead={lead}
                  podeCriarContato={podeCriarContato}
                />
              </SecaoDaTela>
            }
          />
        </>
      )}

      {aba === "documentos" && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <PropostasDoNegocio leadId={lead.id} podeCriar={podeCriarProposta} />
          <ArquivosDoNegocio
            leadId={lead.id}
            campos={fieldDefs}
            podeEditar={podeEditar}
            podeConfigurar={papel >= ROLE_RANK.manager}
          />
        </div>
      )}

      {aba === "vendas" && (
        <div className="grid gap-5">
          <QuadroDaTela>
            <VendasDoNegocio
              leadId={lead.id}
              titulo={lead.title}
              quem={nome?.split(" ")[0]}
              moeda={moeda}
              somenteLeitura={!podeEditar}
              aoMudar={aoMudar}
            />
          </QuadroDaTela>
          <FinanceiroDoVinculo
            org={org}
            vinculo={{ crm_lead_id: lead.id }}
            ocultarVazio
            moldura={(conteudo) => <QuadroDaTela titulo={t("Financeiro")}>{conteudo}</QuadroDaTela>}
          />
        </div>
      )}
    </div>
  );
}

/** "Botox completo, em Proposta há 2 dias." ou quando e como terminou. */
function FraseDoNegocio({ lead, etapas, comTitulo }: { lead: Lead; etapas: readonly EtapaDaBarra[]; comTitulo: boolean }) {
  const t = useT();
  const escrever = useDataEscrita();
  const etapa = etapas.find((e) => e.id === lead.stage_id)?.name ?? "";
  const dias = diasNaEtapa(lead) ?? 0;
  const situacao = lead.status ?? "open";
  let quando: string;
  if (situacao === "open") {
    const modelo =
      dias === 0 ? t("em {etapa} desde hoje") : dias === 1 ? t("em {etapa} há 1 dia") : t("em {etapa} há {n} dias");
    quando = modelo.replace("{etapa}", () => etapa).replace("{n}", String(dias));
  } else {
    const dia = lead.closed_at ? escrever(lead.closed_at) : null;
    quando =
      situacao === "won"
        ? dia
          ? t("ganho em {dia}").replace("{dia}", () => dia)
          : t("ganho")
        : dia
          ? t("perdido em {dia}").replace("{dia}", () => dia)
          : t("perdido");
  }
  return <>{comTitulo ? `${lead.title}, ${quando}.` : `${quando.charAt(0).toUpperCase()}${quando.slice(1)}.`}</>;
}

const AMOSTRA = "h-[9px] w-[18px] flex-none [clip-path:polygon(5px_0,100%_0,calc(100%_-_5px)_100%,0_100%)]";
const TOM_DA_AMOSTRA: Partial<Record<CorDaFita, string>> = {
  equipe: "bg-cta",
  fechado: "bg-[#0a1f8f] dark:bg-[#5f86ff]",
  vazio: "bg-border-strong",
};

/** O caminho do negócio pelas etapas: o que passou, onde está e o que falta. */
function FitaDoNegocio({ lead, etapas }: { lead: Lead; etapas: readonly EtapaDaBarra[] }) {
  const t = useT();
  const dias = diasNaEtapa(lead);
  const barra = montarBarraDeEtapas(etapas, lead.stage_id);
  let pedacos: { cor: CorDaFita; peso: number; texto: string }[];
  if (barra) {
    pedacos = barra.passos.map((p) =>
      p.estado === "atual"
        ? {
            cor: "equipe" as const,
            peso: 3,
            texto: !dias
              ? p.nome
              : dias === 1
                ? t("{etapa}, 1 dia").replace("{etapa}", () => p.nome)
                : t("{etapa}, {n} dias").replace("{etapa}", () => p.nome).replace("{n}", String(dias)),
          }
        : { cor: p.estado === "anterior" ? ("fechado" as const) : ("vazio" as const), peso: 2, texto: p.nome },
    );
  } else {
    // Encerrado: o caminho inteiro e o desfecho no fim.
    const fim = etapas.find((e) => e.id === lead.stage_id);
    if (!fim) return null;
    const ganhou = lead.status === "won";
    const valor = ganhou && lead.value_cents !== null ? formatValorDoNegocio(lead.value_cents, lead.currency ?? MOEDA_PADRAO, { semCentavos: true }) : null;
    pedacos = [
      ...etapas
        .filter((e) => !ehDesfecho(e))
        .map((e) => ({ cor: ganhou ? ("fechado" as const) : ("vazio" as const), peso: 2, texto: e.name })),
      { cor: "fechado", peso: 3, texto: [fim.name, valor].filter(Boolean).join(", ") },
    ];
  }
  return (
    <div data-testid="negocio-cabecalho">
      <Fita
        className="[--fita-h:46px] max-md:[&>span>span]:sr-only"
        pedacos={pedacos}
        descricao={t("Etapas do negócio: {etapas}").replace("{etapas}", () => pedacos.map((p) => p.texto).join(", "))}
      />
      {/* No celular o nome não cabe dentro do pedaço: vai para a legenda. */}
      <ul aria-hidden className="m-0 mt-2.5 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm font-semibold md:hidden">
        {pedacos.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <i className={cn(AMOSTRA, TOM_DA_AMOSTRA[p.cor])} />
            {p.texto}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ValorECondicoes({
  lead,
  moeda,
  ownerNames,
  atalhos,
}: {
  lead: Lead;
  moeda: string;
  ownerNames?: Map<string, string | null>;
  atalhos: AtalhoDoCard[];
}) {
  const t = useT();
  const escrever = useDataEscrita();
  const dono = resolveLeadOwner(lead, ownerNames);
  const origem = origemDoContato(lead.source_metadata, lead.source);
  const score = lead.score ?? null;
  return (
    <QuadroDaTela calmo titulo={t("Valor e condições")}>
      <p data-testid="dossie-valor" className="mb-2 font-display text-[38px] leading-tight font-semibold tabular-nums wrap-anywhere">
        {lead.value_cents === null ? t("Sem valor") : formatValorDoNegocio(lead.value_cents, moeda, { semCentavos: true })}
      </p>
      <DadosEmPares
        pares={[
          [
            t("Por mês"),
            lead.recurring_value_cents
              ? [
                  formatValorDoNegocio(lead.recurring_value_cents, moeda, { semCentavos: true }),
                  lead.recurring_months ? t("por {n} meses").replace("{n}", String(lead.recurring_months)) : null,
                ]
                  .filter(Boolean)
                  .join(" ")
              : null,
          ],
          [t("Fechamento previsto"), lead.expected_close_date ? escrever(diaSemHora(lead.expected_close_date)) : t("Sem data")],
          [t("Responsável"), <span key="dono" data-testid="dossie-responsavel">{dono.name ?? (dono.kind ? t("Sem nome") : t("Ninguém"))}</span>],
          [t("Origem"), origem.googleAds ? t("Google Ads") : rotuloDaOrigem(origem.origem, t)],
        ]}
      />
      {origem.googleAds && (
        <dl className="m-0 mt-[9px] grid gap-[9px]">
          <NiveisDaOrigem origem={origem} doKit />
        </dl>
      )}
      {score && (
        <div className="mt-2">
          <ScoreSlot
            forma="texto"
            probability={score.probability}
            band={score.band}
            reason={score.reason}
            factors={score.factors.slice(0, 3)}
          />
          {score.at && (
            <p className="text-sm text-text-muted">
              {t("Calculada em {quando}").replace("{quando}", () => escrever(score.at!, { hora: true }))}
            </p>
          )}
        </div>
      )}
      {atalhos.length > 0 && (
        <div className="mt-3.5">
          <AtalhosDoNegocio atalhos={atalhos} lead={lead} contactId={lead.contact_id} />
        </div>
      )}
    </QuadroDaTela>
  );
}

/** O próximo passo que a IA propôs, para alguém aceitar ou dispensar. */
function SugestaoDaIa({
  lead,
  pipelineId,
  podeEditar,
  aoMudar,
}: {
  lead: Lead;
  pipelineId: string;
  podeEditar: boolean;
  aoMudar: () => void;
}) {
  const t = useT();
  const decidir = useDecidirProximaAcao(pipelineId);
  const proposta = lead.next_action;
  if (!proposta) return null;
  const enviar = (decision: "approve" | "dismiss") =>
    decidir.mutate({ leadId: lead.id, decision, approvedSeq: proposta.seq }, { onSettled: aoMudar });
  return (
    <CaixaDaIa
      titulo={t("A IA sugere o próximo passo")}
      data-testid="sugestao-da-ia"
      acoes={
        podeEditar ? (
          <>
            <Button size="sm" disabled={decidir.isPending} onClick={() => enviar("approve")}>
              {t("Aceitar")}
            </Button>
            <Button size="sm" variant="outline" disabled={decidir.isPending} onClick={() => enviar("dismiss")}>
              {t("Dispensar")}
            </Button>
          </>
        ) : null
      }
    >
      <p className="wrap-anywhere">{proposta.label}</p>
    </CaixaDaIa>
  );
}

const UM_MINUTO = 60_000;

function ComoTerminou({
  lead,
  pipelineId,
  etapas,
  itens,
  podeEditar,
  aoAbrirNegocio,
}: {
  lead: Lead;
  pipelineId: string;
  etapas: readonly EtapaDaBarra[];
  itens: readonly TimelineItemView[];
  podeEditar: boolean;
  aoAbrirNegocio: (leadId: string) => void;
}) {
  const t = useT();
  const [abrindo, setAbrindo] = useState(false);
  const ganhou = lead.status === "won";
  const fechou = lead.closed_at ? new Date(lead.closed_at).getTime() : null;
  const abertas = etapas.filter((e) => !ehDesfecho(e));
  // Quem moveu o negócio na hora em que ele fechou. Sem o registro, a linha some.
  const mudanca = fechou
    ? itens.find((i) => i.type === "stage_changed" && Math.abs(new Date(i.performed_at).getTime() - fechou) < UM_MINUTO)
    : undefined;
  const quem = mudanca
    ? actorName(
        mudanca.actor_kind ?? null,
        { agente: mudanca.actor_agent_name ?? null, usuario: mudanca.actor_user_name ?? null },
        t,
      )
    : null;
  const dias =
    fechou && lead.created_at ? Math.max(0, Math.round((fechou - new Date(lead.created_at).getTime()) / 86_400_000)) : null;
  const duracao =
    dias === null ? null : dias === 0 ? t("No mesmo dia") : dias === 1 ? t("1 dia") : t("{n} dias").replace("{n}", String(dias));
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <QuadroDaTela titulo={ganhou ? t("Como fechou") : t("Por que não fechou")}>
        <DadosEmPares
          pares={[
            [t("Motivo"), (ganhou ? lead.won_reason : lead.lost_reason) || t("Não informado")],
            [ganhou ? t("Quem fechou") : t("Quem encerrou"), quem],
            [ganhou ? t("Tempo até fechar") : t("Tempo em aberto"), duracao],
          ]}
        />
      </QuadroDaTela>
      <QuadroDaTela titulo={t("E agora?")}>
        <p className="text-text-muted">
          {t("Este negócio está encerrado. Para vender de novo, abra outro com os mesmos dados.")}
        </p>
        {podeEditar && abertas[0] && (
          <Button className="mt-3.5" onClick={() => setAbrindo(true)} data-testid="abrir-novo-negocio">
            {t("Abrir novo negócio")}
          </Button>
        )}
      </QuadroDaTela>
      {abrindo && abertas[0] && (
        <RetomarComoNovoNegocioDialog
          open
          onOpenChange={() => setAbrindo(false)}
          leadId={lead.id}
          stageId={abertas[0].id}
          pipelineId={pipelineId}
          etapas={abertas.map((e) => ({ id: e.id, name: e.name }))}
          aoCriar={aoAbrirNegocio}
        />
      )}
    </div>
  );
}

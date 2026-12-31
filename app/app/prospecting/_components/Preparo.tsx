"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";

import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { MaisOpcoes } from "@/components/tela/Campo";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { campaignConfigSchema } from "@/lib/prospecting/schema";

import { useAgentSetupSession } from "../_use-agent-session";
import { Avisos } from "./Avisos";
import { ListaDeEscolha } from "./ListaDeEscolha";
import { MenuDaCampanha } from "./MenuDaCampanha";
import { LinhasDeFora } from "./MinhaPlanilha";
import { Faixa, LIGACAO } from "./Partes";
import { PassoMensagem } from "./PassoMensagem";
import { PassoQuem } from "./PassoQuem";
import { PassoRitmo } from "./PassoRitmo";
import { nomeDaCampanha, type Campaign } from "./regras";
import type { Prospeccao } from "./useProspeccao";

export const PASSOS = ["empresas", "quem", "mensagem", "ritmo"] as const;
export type Passo = (typeof PASSOS)[number];

/** Em que passo mora cada escolha obrigatória, para levar a pessoa até a que falta. */
function passoDoCampo(campo: unknown): Passo {
  if (["agent_id", "channel_session_id", "pipeline_id", "stage_id", "qualified_stage_id"].includes(String(campo)))
    return "quem";
  if (["instruction", "qualification", "ofertas", "midia_da_abordagem"].includes(String(campo))) return "mensagem";
  return "ritmo";
}

/** Os quatro passos de uma campanha que ainda não falou com ninguém. */
export function Preparo({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const passo: Passo = PASSOS.find((x) => x === p.lugar.passo) ?? "empresas";
  const i = PASSOS.indexOf(passo);
  const travada = !!p.configCompleta;
  const recibo = p.planilha.reciboDaImportacao?.campaignId === c.id ? p.planilha.reciboDaImportacao : null;
  const preparando =
    (p.opcoes.avaliarSite && p.pendentesDeSite > 0) ||
    (p.temAgenteNaCampanha && p.previasProntas < p.marcadas.length);

  /** O que impede de começar agora, em frase. `null` = pode. */
  const impedimento = !p.agents.length
    ? t("Nenhum agente publicado ainda. Monte um no passo 2.")
    : !p.channels.some((x) => x.status === "WORKING")
      ? t("Nenhum número conectado agora. Confira em Conexões.")
      : p.aprovacoesPendentes > 0
        ? t("Leia e aprove a mensagem de cada empresa antes de começar.")
        : p.marcadas.length === 0
          ? t("Marque pelo menos uma empresa.")
          : p.etiquetasComProblema !== null || p.problemaDoTextoDaSaida !== null || p.janelaInvalida
            ? t("Corrija o que está em vermelho neste passo.")
            : null;

  function seguir() {
    const proximo = PASSOS[i + 1];
    if (proximo) return p.ir({ campanha: c.id, passo: proximo });
    const lido = campaignConfigSchema.safeParse(p.config);
    if (!lido.success) {
      const falta = passoDoCampo(lido.error.issues[0]?.path[0]);
      p.ir({ campanha: c.id, passo: falta });
      p.setError(
        falta === "quem"
          ? t("Falta escolher quem aborda: agente, número, funil e as duas etapas.")
          : falta === "mensagem"
            ? t("Falta dizer o que oferecer e quando chamar você, com pelo menos 10 letras cada.")
            : t("Falta o ritmo ou a avaliação de legítimo interesse."),
      );
      return;
    }
    p.setError(null);
    p.setConfirmando("comecar");
  }

  return (
    <div className="grid gap-5">
      {!travada ? <AgenteJaPublicado key={c.id} p={p} c={c} /> : null}
      <TopoDaTela
        voltar={{ href: "/app/prospecting", nome: t("Prospecção") }}
        titulo={nomeDaCampanha(c, t)}
        frase={t("Em preparo. Nenhuma empresa recebeu mensagem.")}
      >
        <Button
          disabled={p.busy || (passo === "ritmo" && impedimento !== null) || (passo === "empresas" && p.marcadas.length === 0)}
          onClick={seguir}
        >
          {passo === "empresas"
            ? t("Continuar com {n}").replace("{n}", () => String(p.marcadas.length))
            : passo === "ritmo"
              ? t("Começar a abordar")
              : t("Continuar")}
        </Button>
        <MenuDaCampanha p={p} c={c} />
      </TopoDaTela>
      <AbasDaTela
        rotulo={t("Passos da campanha")}
        abas={[
          { id: "empresas", nome: t("1. Empresas") },
          { id: "quem", nome: t("2. Quem aborda") },
          { id: "mensagem", nome: t("3. Mensagem") },
          { id: "ritmo", nome: t("4. Ritmo e saída") },
        ]}
        atual={passo}
        aoMudar={(id: Passo) => p.ir({ campanha: c.id, passo: id })}
      />
      <Avisos p={p} />
      {recibo ? (
        <Faixa tom="ok" papel="status" testId="recibo-da-importacao" titulo={t("Lista importada")}>
          {t("{n} empresas entraram e {fora} ficaram de fora.")
            .replace("{n}", () => String(recibo.entraram))
            .replace("{fora}", () => String(recibo.totalRecusadas))}
        </Faixa>
      ) : null}
      {recibo && recibo.recusadas.length > 0 ? (
        <MaisOpcoes nome={t("Ver as que ficaram de fora")}>
          <LinhasDeFora recusadas={recibo.recusadas} />
        </MaisOpcoes>
      ) : null}
      {travada ? (
        <Faixa papel="note">
          {t("Esta campanha já começou a preparar contatos. As escolhas foram guardadas para ela continuar com segurança.")}
        </Faixa>
      ) : null}
      {passo === "ritmo" && impedimento ? (
        <Faixa
          tom="espera"
          papel="note"
          testId="impedimento"
          acoes={
            p.aprovacoesPendentes > 0 ? (
              <Button
                size="sm"
                onClick={() => p.ir({ campanha: c.id, passo: "empresas", empresa: p.aprovacoes[0]!.id })}
              >
                {t("Ler a primeira")}
              </Button>
            ) : null
          }
        >
          {impedimento}
          {p.aprovacoesPendentes > 0
            ? ` ${t("Faltam {n}.").replace("{n}", () => String(p.aprovacoesPendentes))}`
            : null}
        </Faixa>
      ) : null}
      {passo === "empresas" ? (
        <>
          {preparando ? (
            <p className="flex flex-wrap items-center gap-x-4 text-text-muted" data-testid="andamento-do-preparo">
              <span>
                {[
                  p.opcoes.avaliarSite
                    ? t("Sites olhados: {n} de {total}.")
                        .replace("{n}", () => String(p.sitesVerificados))
                        .replace("{total}", () => String(p.marcadas.length))
                    : null,
                  p.temAgenteNaCampanha
                    ? t("Mensagens escritas: {n} de {total}.")
                        .replace("{n}", () => String(p.previasProntas))
                        .replace("{total}", () => String(p.marcadas.length))
                    : null,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </span>
              <button
                type="button"
                className={LIGACAO}
                onClick={() => p.ir({ campanha: c.id, passo: "andamento" })}
              >
                {t("Acompanhar")}
              </button>
            </p>
          ) : null}
          <ListaDeEscolha p={p} />
        </>
      ) : passo === "quem" ? (
        <PassoQuem p={p} c={c} />
      ) : passo === "mensagem" ? (
        <PassoMensagem p={p} c={c} />
      ) : (
        <PassoRitmo p={p} c={c} />
      )}
    </div>
  );
}

/**
 * O agente montado conversando pode já estar publicado para esta campanha, e a escolha
 * dele mora só na sessão da conversa (o rascunho da campanha não vai ao servidor).
 * Quem recarrega a página não precisa escolher tudo de novo.
 */
function AgenteJaPublicado({ p, c }: { p: Prospeccao; c: Campaign }) {
  const { session } = useAgentSetupSession(c.id);
  const usado = useRef(false);
  const usar = useRef(p.selectCreatedAgent);
  useEffect(() => {
    usar.current = p.selectCreatedAgent;
  });
  const temAgente = !!p.config.agent_id;
  useEffect(() => {
    // Quem já escolheu um agente (ou desfez a escolha) decide sozinho.
    if (temAgente) usado.current = true;
    if (usado.current || !session?.completed?.agent || !session.attempt) return;
    usado.current = true;
    void usar.current(c.id, session.completed, session.attempt, false).catch(() => {});
  }, [c.id, session, temAgente]);
  return null;
}

const MontarAgente = dynamic(() => import("../_create-agent").then((m) => m.ProspectingAgentBuilder), { ssr: false });

/** "Montar o agente conversando". */
export function MontandoAgente({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  return (
    <div className="grid gap-5">
      <TopoDaTela
        voltar={{ href: `/app/prospecting?campanha=${c.id}&passo=quem`, nome: t("Quem aborda") }}
        titulo={t("Montar o agente conversando")}
        frase={t("Conte o que você quer. O resumo acompanha a conversa.")}
      />
      <Avisos p={p} />
      {p.data ? (
        <MontarAgente
          key={c.id}
          campaign={c}
          config={p.config}
          channels={p.channels}
          stages={p.stages}
          onCreated={p.selectCreatedAgent}
        />
      ) : null}
    </div>
  );
}

/** A busca terminou e não trouxe ninguém novo. */
export function SemEmpresas({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  return (
    <div className="grid gap-5">
      <TopoDaTela voltar={{ href: "/app/prospecting", nome: t("Prospecção") }} titulo={nomeDaCampanha(c, t)}>
        <Button variant="outline" disabled={p.busy} onClick={() => p.setArquivando(c)}>
          {p.campanhaArquivada ? t("Trazer de volta") : t("Arquivar")}
        </Button>
        <Button
          onClick={() => {
            p.setBuscaInicial({ niche: c.search?.niche ?? "", location: c.search?.location ?? "" });
            p.ir({ passo: "nova" });
          }}
        >
          {t("Buscar de novo")}
        </Button>
      </TopoDaTela>
      <Avisos p={p} />
      <QuadroDaTela
        titulo={t("Nenhuma empresa nesta campanha")}
        frase={
          c.skipped_count > 0
            ? t("{n} resultados repetidos ou indisponíveis foram desconsiderados.").replace("{n}", () =>
                String(c.skipped_count),
              )
            : t("Tente outro tipo de empresa ou outra região.")
        }
      />
    </div>
  );
}

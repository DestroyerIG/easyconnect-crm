"use client";

import Link from "next/link";

import { CAMPO, Campo, Segmento } from "@/components/tela/Campo";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";

import { LIGACAO } from "./Partes";
import type { Campaign } from "./regras";
import type { Prospeccao } from "./useProspeccao";

/** Passo 2: quem fala, por qual número e onde a empresa entra no funil. */
export function PassoQuem({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const { config } = p;
  const travada = !!p.configCompleta;
  const escolhido = p.agents.find((a) => a.id === config.agent_id);
  const etapas = p.stages.filter((s) => s.pipeline_id === p.funil);
  const entrada = config.funnel_entry ?? "on_start";
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
      <QuadroDaTela>
        <fieldset disabled={travada} className="grid gap-4">
          <Campo nome={t("Agente")} para="prospecting-agent">
            <select
              id="prospecting-agent"
              className={CAMPO}
              value={config.agent_id}
              onChange={(e) => p.update("agent_id", e.target.value)}
            >
              <option value="">{t("Escolha um agente publicado")}</option>
              {p.agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Campo>
          <Campo
            nome={t("Número")}
            para="prospecting-channel"
            ajuda={
              <Link className={LIGACAO} href="/app/connections">
                {t("Ver conexões e proteções de envio")}
              </Link>
            }
          >
            <select
              id="prospecting-channel"
              className={CAMPO}
              value={config.channel_session_id}
              onChange={(e) => p.update("channel_session_id", e.target.value)}
            >
              <option value="">{t("Escolha uma conexão ativa")}</option>
              {p.channels
                .filter((x) => x.status === "WORKING")
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {nomeDoNumero(x)}
                  </option>
                ))}
            </select>
          </Campo>
          <Campo nome={t("Funil")} para="prospecting-pipeline">
            <select
              id="prospecting-pipeline"
              className={CAMPO}
              value={p.funil}
              onChange={(e) =>
                p.setConfig((x) => ({ ...x, pipeline_id: e.target.value, stage_id: "", qualified_stage_id: "" }))
              }
            >
              <option value="">{t("Escolha o funil")}</option>
              {[...new Map(p.stages.map((s) => [s.pipeline_id, s.pipeline_name])).entries()].map(([id, nome]) => (
                <option key={id} value={id}>
                  {nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo nome={t("Entra na etapa")} para="prospecting-stage_id">
            <select
              id="prospecting-stage_id"
              className={CAMPO}
              value={config.stage_id}
              onChange={(e) => p.update("stage_id", e.target.value)}
            >
              <option value="">{t("Escolha a etapa")}</option>
              {etapas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Campo>
          <Campo nome={t("Quem quiser conversar vai para")} para="prospecting-qualified_stage_id">
            <select
              id="prospecting-qualified_stage_id"
              className={CAMPO}
              value={config.qualified_stage_id}
              onChange={(e) => p.update("qualified_stage_id", e.target.value)}
            >
              <option value="">{t("Escolha a etapa")}</option>
              {etapas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Campo>
          <div>
            <Segmento
              nome={t("Colocar no funil")}
              testId="entrada-no-funil"
              valor={entrada}
              opcoes={[
                { valor: "on_send", nome: t("Só quem for abordada") },
                { valor: "on_start", nome: t("Todas ao começar") },
              ]}
              aoMudar={(v) => p.update("funnel_entry", v)}
            />
            <p className="mt-1.5 text-sm text-text-muted">
              {entrada === "on_send"
                ? t("O funil mostra só quem já recebeu a primeira mensagem. Contatos que já existem não mudam.")
                : t("Contato, negócio e conversa de toda a fila nascem na hora de começar. Contatos que já existem não mudam.")}
            </p>
          </div>
        </fieldset>
      </QuadroDaTela>
      <div className="grid gap-4">
        {config.agent_id ? (
          <QuadroDaTela
            calmo
            role="region"
            aria-label={t("Agente escolhido")}
            titulo={escolhido?.name ?? t("Agente escolhido")}
            frase={t("Abre a conversa e atende as respostas. As proteções do número continuam valendo.")}
          >
            <div className="mt-2 grid justify-items-start">
              <Link className={LIGACAO} href={`/app/ai/agents/${config.agent_id}`}>
                {t("Configurações avançadas do agente")}
              </Link>
              <Link className={LIGACAO} href={`/app/ai/agents/${config.agent_id}#voice-assistant`}>
                {t("Configurar assistente de voz")}
              </Link>
            </div>
          </QuadroDaTela>
        ) : null}
        {!travada ? (
          <QuadroDaTela
            calmo
            titulo={t("Quer um agente só para isto?")}
            frase={t("Conte o que você quer alcançar. O assistente monta com você e mostra o resultado antes de publicar.")}
          >
            <Button
              variant="outline"
              className="mt-3"
              onClick={() => p.ir({ campanha: c.id, passo: "agente" })}
            >
              {t("Montar conversando")}
            </Button>
          </QuadroDaTela>
        ) : null}
      </div>
    </div>
  );
}

/** Como a pessoa reconhece o número: o nome que deu a ele ou o telefone. */
export function nomeDoNumero(c: Prospeccao["channels"][number]): string {
  return c.display_name && c.phone_number
    ? `${c.display_name}, ${c.phone_number}`
    : (c.display_name ?? c.phone_number ?? c.id);
}

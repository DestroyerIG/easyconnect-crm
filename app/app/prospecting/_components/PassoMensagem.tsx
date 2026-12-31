"use client";

import { useState } from "react";

import { CAMPO, Campo, MaisOpcoes, NOME_DO_CAMPO, Segmento } from "@/components/tela/Campo";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Liga } from "@/components/tela/SecaoDaTela";
import { ArquivoDaAbordagem } from "@/components/prospecting/ArquivoDaAbordagem";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import { previaValida } from "@/lib/prospecting/previa";
import {
  OFERTAS_DA_CAMPANHA,
  ROTULOS_DAS_OFERTAS,
  TAMANHO_MAXIMO_DO_BRIEFING,
  TAMANHO_MINIMO_DO_BRIEFING,
  type FonteDaAbordagem,
  type MotivoDoContato,
  type OfertaDaCampanha,
} from "@/lib/prospecting/schema";
import { cn } from "@/lib/utils";

import { LIGACAO } from "./Partes";
import type { Campaign } from "./regras";
import type { Prospeccao } from "./useProspeccao";

export interface Assunto {
  ofertas: OfertaDaCampanha[];
  usar_ficha_digital: boolean;
  fonte_da_abordagem: FonteDaAbordagem;
  motivo_do_contato: MotivoDoContato | "";
}

/**
 * Do que a primeira mensagem fala. O mesmo desenho no preparo e na janela "Mudar a
 * oferta". "Só a sua oferta" desliga a ficha digital (#4829): a abertura não cita nota,
 * avaliações, redes nem auditoria.
 */
export function EscolherAssunto({
  valor,
  aoMudar,
  desligado,
  prefixo,
}: {
  valor: Assunto;
  aoMudar: (mudou: Partial<Assunto>) => void;
  desligado: boolean;
  prefixo: string;
}) {
  const t = useT();
  const peloAgente = valor.fonte_da_abordagem === "agente";
  const semFicha = !valor.usar_ficha_digital;
  return (
    <>
      <div>
        <Segmento
          nome={t("Assunto da primeira mensagem")}
          testId={`${prefixo}-assunto`}
          valor={semFicha ? "oferta" : "site"}
          opcoes={[
            { valor: "site", nome: t("O que falta no site") },
            { valor: "oferta", nome: t("Só a sua oferta") },
          ]}
          aoMudar={(v) => !desligado && aoMudar({ usar_ficha_digital: v === "site" })}
        />
        {semFicha ? (
          <p className="mt-1.5 text-sm text-text-muted">
            {t(
              "A mensagem abre pelo ramo e pela região da empresa. Não cita nota, avaliações, redes nem o site dela.",
            )}
          </p>
        ) : null}
      </div>
      <Campo nome={t("Começar por")} para={`${prefixo}-motivo`}>
        <select
          id={`${prefixo}-motivo`}
          className={CAMPO}
          value={valor.motivo_do_contato}
          disabled={desligado || peloAgente || semFicha}
          onChange={(e) => aoMudar({ motivo_do_contato: e.target.value as MotivoDoContato | "" })}
        >
          <option value="">{t("O melhor assunto de cada empresa")}</option>
          <option value="sem_site">{t("Sem site")}</option>
          <option value="so_rede_social">{t("Só rede social")}</option>
          <option value="site_sem_whatsapp">{t("Site sem WhatsApp")}</option>
        </select>
      </Campo>
      <MaisOpcoes testId={`${prefixo}-mais`}>
        <div>
          <span className={NOME_DO_CAMPO} id={`${prefixo}-ofertas`}>
            {t("O que esta campanha vende")}
          </span>
          <div role="group" aria-labelledby={`${prefixo}-ofertas`} className="flex flex-wrap gap-1">
            {OFERTAS_DA_CAMPANHA.map((o) => {
              const ligada = valor.ofertas.includes(o);
              return (
                <button
                  key={o}
                  type="button"
                  aria-pressed={ligada}
                  disabled={desligado || semFicha}
                  className={cn(FILTRO, ligada && FILTRO_LIGADO, "disabled:opacity-60")}
                  onClick={() => {
                    const ligadas = ligada ? valor.ofertas.filter((x) => x !== o) : [...valor.ofertas, o];
                    // Pelo menos uma: desmarcar a última não vale.
                    if (ligadas.length > 0) aoMudar({ ofertas: ligadas });
                  }}
                >
                  {t(ROTULOS_DAS_OFERTAS[o])}
                </button>
              );
            })}
          </div>
        </div>
        <Liga
          id={`${prefixo}-fonte`}
          nome={t("Seguir só o roteiro do agente")}
          marcado={peloAgente}
          desligado={desligado}
          aoMudar={(v) => aoMudar({ fonte_da_abordagem: v ? "agente" : "estrategia" })}
        >
          {t("O que o site mostra não entra na mensagem. A opção de parar continua.")}
        </Liga>
      </MaisOpcoes>
    </>
  );
}

/** Passo 3: o que oferecer, quando chamar alguém e um exemplo de como a mensagem sai. */
export function PassoMensagem({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const { config } = p;
  const travada = !!p.configCompleta;
  const [arquivoAberto, setArquivoAberto] = useState(false);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
      <QuadroDaTela>
        <fieldset disabled={travada} className="grid gap-4">
          <Campo nome={t("O que oferecer")} para="prospecting-instruction">
            <textarea
              id="prospecting-instruction"
              rows={3}
              className={CAMPO}
              value={config.instruction}
              onChange={(e) => p.update("instruction", e.target.value)}
              minLength={TAMANHO_MINIMO_DO_BRIEFING}
              maxLength={TAMANHO_MAXIMO_DO_BRIEFING}
              placeholder={t("Descreva sua oferta e o objetivo da primeira conversa.")}
            />
          </Campo>
          <Campo nome={t("Quando chamar você")} para="prospecting-qualification">
            <textarea
              id="prospecting-qualification"
              rows={3}
              className={CAMPO}
              value={config.qualification}
              onChange={(e) => p.update("qualification", e.target.value)}
              minLength={TAMANHO_MINIMO_DO_BRIEFING}
              maxLength={TAMANHO_MAXIMO_DO_BRIEFING}
              placeholder={t("Ex.: confirmou a necessidade, participa da decisão e quer conversar.")}
            />
          </Campo>
          <EscolherAssunto
            prefixo="prospecting"
            desligado={p.busy || travada}
            valor={{
              ofertas: config.ofertas ?? ["site"],
              usar_ficha_digital: config.usar_ficha_digital !== false,
              fonte_da_abordagem: config.fonte_da_abordagem ?? "estrategia",
              motivo_do_contato: config.motivo_do_contato ?? "",
            }}
            aoMudar={({ motivo_do_contato, ...resto }) =>
              p.setConfig((x) => ({
                ...x,
                ...resto,
                ...(motivo_do_contato === undefined ? {} : { motivo_do_contato: motivo_do_contato || undefined }),
              }))
            }
          />
          <Liga
            id="prospecting-exigir-aprovacao"
            nome={t("Aprovar cada mensagem antes")}
            marcado={config.exigir_aprovacao_da_previa === true}
            desligado={p.busy || travada}
            aoMudar={(v) => p.update("exigir_aprovacao_da_previa", v)}
          >
            {t("Ninguém recebe sem você ler.")}
          </Liga>
        </fieldset>
        <button type="button" className={cn(LIGACAO, "mt-3.5")} onClick={() => setArquivoAberto(true)}>
          {config.midia_da_abordagem ? t("Trocar o arquivo que vai junto") : t("Enviar um arquivo junto")}
        </button>
        <p className="mt-2 text-sm text-text-muted">
          {t(
            "Este texto se soma ao roteiro do agente. Se você mudar o roteiro, confira se os dois ainda dizem a mesma coisa.",
          )}
        </p>
      </QuadroDaTela>
      <Exemplo p={p} c={c} />
      <Dialog open={arquivoAberto} onOpenChange={setArquivoAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Arquivo junto da primeira mensagem")}</DialogTitle>
            <DialogDescription>{t("Foto, vídeo ou PDF, igual para todas as empresas.")}</DialogDescription>
          </DialogHeader>
          <ArquivoDaAbordagem
            valor={config.midia_da_abordagem}
            onChange={(midia) => p.update("midia_da_abordagem", midia)}
            travado={travada}
          />
          <DialogFooter>
            <Button onClick={() => setArquivoAberto(false)}>{t("Pronto")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Como a mensagem sai para uma empresa de verdade desta lista. */
function Exemplo({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const [escrevendo, setEscrevendo] = useState(false);
  const [escrita, setEscrita] = useState<{ id: string; texto: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const comTelefone = p.marcadas.filter((x) => !!x.data.phone);
  const empresa = comTelefone.find((x) => previaValida(x.data, p.fonteDaCampanha)) ?? comTelefone[0];
  if (!empresa) return null;
  const texto =
    escrita?.id === empresa.id ? escrita.texto : previaValida(empresa.data, p.fonteDaCampanha)?.texto;

  async function escrever() {
    setErro(null);
    setEscrevendo(true);
    try {
      const previa = await p.preverAbordagem(empresa!.id);
      if (previa) setEscrita({ id: empresa!.id, texto: previa.mensagem });
      await p.refetch();
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível escrever a mensagem."));
    } finally {
      setEscrevendo(false);
    }
  }

  return (
    <QuadroDaTela calmo titulo={t("Exemplo para {nome}").replace("{nome}", () => empresa.data.name)}>
      <div className="mt-2 grid gap-3">
        {texto ? (
          <p className="rounded-[4px_18px_18px_18px] bg-surface px-[15px] py-2.5 leading-[1.45] wrap-anywhere whitespace-pre-wrap">
            {texto}
          </p>
        ) : (
          <p className="text-text-muted">
            {p.podeGerarPreviaAMao
              ? t("Ainda não há mensagem escrita para ela.")
              : t("Escolha o agente no passo 2 para ver um exemplo.")}
          </p>
        )}
        {erro ? (
          <p role="alert" className="text-error-fg">
            {erro}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="outline"
            disabled={p.busy || escrevendo || !p.podeGerarPreviaAMao}
            onClick={() => void escrever()}
          >
            {escrevendo ? t("Escrevendo…") : texto ? t("Escrever outra") : t("Escrever a mensagem")}
          </Button>
          <Button
            variant="ghost"
            onClick={() => p.ir({ campanha: c.id, passo: "empresas", empresa: empresa.id })}
          >
            {t("Ver a empresa")}
          </Button>
        </div>
      </div>
    </QuadroDaTela>
  );
}

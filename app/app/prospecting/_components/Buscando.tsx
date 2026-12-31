"use client";

import { Fita } from "@/components/marca/Fita";
import { LinhaDaLista, NumerosDaTela, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { precisaDeRede } from "@/lib/prospecting/site-efetivo";
import { previaPorGerar, previaValida } from "@/lib/prospecting/previa";

import { Avisos } from "./Avisos";
import { Faixa } from "./Partes";
import { fraseDaEmpresa, nomeDaCampanha, type Campaign, type Situacao } from "./regras";
import type { Prospeccao } from "./useProspeccao";

const AS_ULTIMAS = 8;

/** A busca correndo e, depois dela, o preparo de cada empresa (site, WhatsApp e mensagem). */
export function Buscando({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const procurando = c.search_status === "starting" || c.search_status === "running";
  const total = p.candidates.length;
  const limite = Number(c.search?.limit) || 0;
  const faltam = Math.max(0, limite - total);
  const semWhats = p.semWhatsapp;

  function emQuePe(x: Prospeccao["candidates"][number]): Situacao {
    if (x.data.whatsapp?.existe === false) return { nome: t("Sem WhatsApp"), tom: "neutro" };
    if (p.opcoes.avaliarSite && precisaDeRede(x.data, p.agora)) return { nome: t("Olhando o site"), tom: "neutro" };
    if (previaValida(x.data, p.fonteDaCampanha)) return { nome: t("Pronta"), tom: "ok" };
    if (
      p.temAgenteNaCampanha &&
      previaPorGerar({ data: x.data, status: x.status ?? x.progress, selected: x.selected }, p.agora)
    )
      return { nome: t("Escrevendo"), tom: "ia" };
    return { nome: t("Pronta"), tom: "ok" };
  }

  return (
    <div className="grid gap-5">
      <TopoDaTela
        voltar={{ href: "/app/prospecting", nome: t("Prospecção") }}
        titulo={(procurando ? t("Buscando {nome}") : t("Preparando {nome}")).replace("{nome}", () =>
          nomeDaCampanha(c, t),
        )}
        frase={t("Pode sair desta tela. O trabalho continua sozinho.")}
      >
        {total > 0 ? (
          <Button onClick={() => p.ir({ campanha: c.id, passo: "empresas" })}>{t("Ver as empresas")}</Button>
        ) : null}
      </TopoDaTela>
      <Avisos p={p} />
      {total > 0 ? (
        <>
          <Fita
            className="[--fita-h:46px] md:[--fita-h:52px]"
            descricao={t("{n} encontradas").replace("{n}", () => String(total))}
            pedacos={[
              { cor: "equipe", peso: total, texto: t("{n} encontradas").replace("{n}", () => String(total)) },
              { cor: "vazio", peso: faltam, texto: t("até {n}").replace("{n}", () => String(limite)) },
            ]}
          />
          <NumerosDaTela
            numeros={[
              { nome: t("Com telefone"), valor: p.comTelefone.length },
              ...(p.whatsappVerificados > 0
                ? [
                    {
                      nome: t("WhatsApp confirmado"),
                      valor: p.whatsappVerificados - semWhats,
                      detalhe: semWhats > 0 ? t("{n} sem WhatsApp").replace("{n}", () => String(semWhats)) : undefined,
                    },
                  ]
                : []),
              ...(p.opcoes.avaliarSite
                ? [
                    {
                      nome: t("Sites olhados"),
                      valor: p.sitesVerificados,
                      detalhe: t("de {n}").replace("{n}", () => String(p.marcadas.length)),
                    },
                  ]
                : []),
              ...(p.temAgenteNaCampanha
                ? [
                    {
                      nome: t("Mensagens escritas"),
                      valor: p.previasProntas,
                      detalhe: t("de {n}").replace("{n}", () => String(p.marcadas.length)),
                    },
                  ]
                : []),
            ]}
          />
          <QuadroDaTela className="py-1.5! md:py-2!">
            <ul className="m-0 list-none p-0">
              {p.candidates.slice(0, AS_ULTIMAS).map((x) => {
                const s = emQuePe(x);
                return (
                  <LinhaDaLista key={x.id} titulo={x.data.name} detalhe={fraseDaEmpresa(x.data, t)}>
                    <Selo tom={s.tom}>{s.nome}</Selo>
                  </LinhaDaLista>
                );
              })}
            </ul>
          </QuadroDaTela>
        </>
      ) : (
        <QuadroDaTela
          titulo={t("Procurando no Google Maps")}
          frase={t("Costuma levar poucos minutos. As empresas aparecem aqui quando a busca terminar.")}
        >
          <span role="status" className="sr-only">
            {t("Buscando")}
          </span>
        </QuadroDaTela>
      )}
    </div>
  );
}

/** A busca que parou: por que parou e o que fazer. */
export function BuscaParou({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const semResposta = c.search_status === "unknown";
  return (
    <div className="grid gap-5">
      <TopoDaTela
        voltar={{ href: "/app/prospecting", nome: t("Prospecção") }}
        titulo={t("A busca não terminou")}
        frase={nomeDaCampanha(c, t)}
      >
        <Button variant="outline" disabled={p.busy} onClick={() => p.setArquivando(c)}>
          {t("Arquivar")}
        </Button>
      </TopoDaTela>
      <Avisos p={p} />
      <Faixa
        tom="espera"
        titulo={semResposta ? t("O serviço de busca não confirmou") : t("O serviço de busca parou")}
        acoes={
          <Button
            variant={semResposta ? "outline" : "default"}
            size="sm"
            onClick={() => {
              p.setBuscaInicial({ niche: c.search?.niche ?? "", location: c.search?.location ?? "" });
              p.ir({ passo: "nova" });
            }}
          >
            {t("Buscar de novo")}
          </Button>
        }
      >
        {c.error ? t(c.error) : t("Nenhuma empresa entrou. Você pode tentar outra vez.")}
      </Faixa>
      {semResposta ? (
        <p className="text-text-muted">
          {t("Antes de repetir, confira no serviço se a busca rodou: repetir pode cobrar duas vezes.")}
        </p>
      ) : null}
    </div>
  );
}

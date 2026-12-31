"use client";

import { CAMPO, Campo, NOME_DO_CAMPO, Segmento } from "@/components/tela/Campo";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { Liga, SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { useT } from "@/hooks/i18n/useT";
import { normalizarTags } from "@/lib/contacts/tag-normalizada";
import {
  TAMANHO_MAXIMO_DO_TEXTO_DA_SAIDA,
  rodapeDeSaida,
  textoDaSaidaEfetivo,
} from "@/lib/prospecting/rodape-de-saida";
import { cn } from "@/lib/utils";

import { ORDEM_DOS_DIAS, diasCurtos, type Campaign } from "./regras";
import type { Prospeccao } from "./useProspeccao";

/** Os dois números do ritmo, com os mesmos limites do servidor. */
export function CamposDoRitmo({
  prefixo,
  porDia,
  minutos,
  aoMudar,
}: {
  prefixo: string;
  porDia: number;
  minutos: number;
  aoMudar: (mudou: { daily_limit?: number; interval_minutes?: number }) => void;
}) {
  const t = useT();
  return (
    <>
      <Campo nome={t("Empresas por dia")} para={`${prefixo}-daily`}>
        <input
          id={`${prefixo}-daily`}
          type="number"
          className={CAMPO}
          min={1}
          max={50}
          required
          value={porDia}
          onChange={(e) => aoMudar({ daily_limit: Number(e.target.value) })}
        />
      </Campo>
      <Campo nome={t("Minutos entre uma e outra")} para={`${prefixo}-spacing`}>
        <input
          id={`${prefixo}-spacing`}
          type="number"
          className={CAMPO}
          min={5}
          max={1440}
          required
          value={minutos}
          onChange={(e) => aoMudar({ interval_minutes: Number(e.target.value) })}
        />
      </Campo>
    </>
  );
}

/** Quantos dias a lista leva no ritmo escolhido. */
export function diasDaLista(empresas: number, porDia: number): number {
  return porDia >= 1 ? Math.ceil(empresas / porDia) : 0;
}

/** Passo 4: devagar, no horário certo, com a saída à vista e o registro da LGPD. */
export function PassoRitmo({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  const { config } = p;
  const travada = !!p.configCompleta;
  const dias = diasDaLista(p.marcadas.length, config.daily_limit);
  const janela = config.janela;
  const horas = (de: number, ate: number) =>
    Array.from({ length: ate - de + 1 }, (_, i) => de + i).map((h) => (
      <option key={h} value={h}>
        {`${String(h).padStart(2, "0")}:00`}
      </option>
    ));
  const saida = config.exit_offer ?? "first_message";

  return (
    <fieldset disabled={travada} className="grid gap-3">
      <SecaoDaTela
        titulo={t("Ritmo")}
        frase={
          <>
            {dias === 1
              ? t("A lista cabe em 1 dia.")
              : dias > 1
                ? t("{n} empresas levam {dias} dias.")
                    .replace("{n}", () => String(p.marcadas.length))
                    .replace("{dias}", () => String(dias))
                : null}{" "}
            {t("De 1 a 50 por dia, com 5 minutos ou mais entre elas.")}
          </>
        }
      >
        <CamposDoRitmo
          prefixo="prospecting"
          porDia={config.daily_limit}
          minutos={config.interval_minutes}
          aoMudar={(mudou) => p.setConfig((x) => ({ ...x, ...mudou }))}
        />
      </SecaoDaTela>

      <SecaoDaTela titulo={t("Horário")} frase={t("Vale também o horário do próprio número.")}>
        <Liga
          id="prospecting-janela"
          nome={t("Só abordar em dias e horas escolhidos")}
          marcado={!!janela}
          desligado={p.busy || travada}
          aoMudar={(v) => p.update("janela", v ? { dias: [1, 2, 3, 4, 5], inicio: 7, fim: 12 } : undefined)}
        >
          {t("Fora deles a campanha pausa e volta sozinha. Assim um número atende dois ramos, um de manhã e outro à tarde.")}
        </Liga>
        {janela ? (
          <>
            <div>
              <span className={NOME_DO_CAMPO} id="prospecting-janela-dias">
                {t("Dias")}
              </span>
              <div role="group" aria-labelledby="prospecting-janela-dias" className="flex flex-wrap gap-1">
                {ORDEM_DOS_DIAS.map((dia) => (
                  <button
                    key={dia}
                    type="button"
                    aria-pressed={janela.dias.includes(dia)}
                    disabled={p.busy}
                    className={cn(FILTRO, janela.dias.includes(dia) && FILTRO_LIGADO)}
                    onClick={() => {
                      const proximos = janela.dias.includes(dia)
                        ? janela.dias.filter((d) => d !== dia)
                        : [...janela.dias, dia].sort((a, b) => a - b);
                      // Nenhum dia marcado = fila parada para sempre; a tela não
                      // deixa desmarcar o último.
                      if (proximos.length > 0) p.update("janela", { ...janela, dias: proximos });
                    }}
                  >
                    {diasCurtos(t)[dia]}
                  </button>
                ))}
              </div>
            </div>
            <Campo nome={t("Das")} para="prospecting-window-start">
              <select
                id="prospecting-window-start"
                className={CAMPO}
                value={janela.inicio}
                disabled={p.busy}
                aria-invalid={p.janelaInvalida}
                onChange={(e) => p.update("janela", { ...janela, inicio: Number(e.target.value) })}
              >
                {horas(0, 23)}
              </select>
            </Campo>
            <Campo
              nome={t("Até")}
              para="prospecting-window-end"
              ajuda={
                p.janelaInvalida ? (
                  <span role="alert" className="text-error-fg">
                    {t("A janela precisa começar antes de terminar (ex.: 7h às 12h).")}
                  </span>
                ) : null
              }
            >
              <select
                id="prospecting-window-end"
                className={CAMPO}
                value={janela.fim}
                disabled={p.busy}
                aria-invalid={p.janelaInvalida}
                onChange={(e) => p.update("janela", { ...janela, fim: Number(e.target.value) })}
              >
                {horas(1, 24)}
              </select>
            </Campo>
          </>
        ) : null}
      </SecaoDaTela>

      <SecaoDaTela titulo={t("Opção de parar")} frase={t("Toda empresa pode sair respondendo uma palavra.")}>
        <div>
          <Segmento
            nome={t("Avisar")}
            testId="saida"
            valor={saida}
            opcoes={[
              { valor: "first_message", nome: t("Na primeira mensagem") },
              { valor: "second_message", nome: t("Na segunda") },
            ]}
            aoMudar={(v) => p.update("exit_offer", v)}
          />
          <p className="mt-1.5 text-sm text-text-muted">
            {saida === "second_message" ? (
              t(
                "A primeira só cumprimenta e pergunta se é a empresa certa, sem oferta. Escreva isso também em O que oferecer.",
              )
            ) : (
              <>
                {/* A frase é a ENVIADA: idioma da organização, não da interface. */}
                {t("A primeira mensagem já diz como parar:")}{" "}
                {textoDaSaidaEfetivo(config.texto_da_saida, p.data?.organization_locale)}
              </>
            )}
          </p>
        </div>
        <Campo
          nome={t("Como avisar")}
          para="prospecting-texto-da-saida"
          opcional
          ajuda={
            p.problemaDoTextoDaSaida ? (
              <span role="alert" className="text-error-fg">
                {p.problemaDoTextoDaSaida === "sem_palavra"
                  ? t("Inclua a palavra que a pessoa responde para sair; sem ela o pedido não é reconhecido.")
                  : p.problemaDoTextoDaSaida === "palavra_escondida"
                    ? t(
                        "A palavra está no texto, mas riscada, escondida ou em código. Tire a marcação de cima dela: é o que a pessoa vai responder.",
                      )
                    : t("Use até 160 caracteres e nenhum link.")}
              </span>
            ) : (
              t("Em branco, sai a frase padrão. Precisa ter a palavra que a pessoa responde para sair.")
            )
          }
        >
          <input
            id="prospecting-texto-da-saida"
            className={CAMPO}
            value={config.texto_da_saida ?? ""}
            maxLength={TAMANHO_MAXIMO_DO_TEXTO_DA_SAIDA}
            aria-invalid={p.problemaDoTextoDaSaida !== null}
            onChange={(e) => p.update("texto_da_saida", e.target.value)}
            placeholder={rodapeDeSaida(p.data?.organization_locale)}
          />
        </Campo>
      </SecaoDaTela>

      <SecaoDaTela titulo={t("Registro")} frase={t("Ajuda a encontrar e a justificar o contato.")}>
        <Campo
          nome={t("Etiquetas")}
          para="prospecting-contact-tags"
          ajuda={
            p.etiquetasComProblema ? (
              <span role="alert" className="text-error-fg">
                {p.etiquetasComProblema === "demais"
                  ? t("São no máximo 5 etiquetas. Apague as que sobraram para começar.")
                  : t("Cada etiqueta tem até 40 letras. Encurte a mais longa para começar.")}
              </span>
            ) : (
              t("Separe por vírgula, até 5. O que a IA sabe fazer para estas etiquetas vale desde a primeira resposta.")
            )
          }
        >
          <input
            id="prospecting-contact-tags"
            className={CAMPO}
            value={p.textoDasEtiquetas}
            aria-invalid={p.etiquetasComProblema !== null}
            onChange={(e) => {
              const digitado = e.target.value;
              p.setTagsDigitadas((atuais) => ({ ...atuais, [c.id]: digitado }));
              p.update("contact_tags", normalizarTags(digitado.split(",")));
            }}
            placeholder={t("Ex.: estetica, clinicas")}
          />
        </Campo>
        <Campo
          nome={t("Avaliação de legítimo interesse")}
          para="prospecting-basis"
          ajuda={t("Diga onde está o documento que justifica este contato. Isto não registra consentimento.")}
        >
          <input
            id="prospecting-basis"
            className={CAMPO}
            value={config.legal_basis_ref}
            onChange={(e) => p.update("legal_basis_ref", e.target.value)}
            minLength={3}
            maxLength={500}
            required
            placeholder={t("Onde está o documento da LGPD")}
          />
        </Campo>
      </SecaoDaTela>
    </fieldset>
  );
}

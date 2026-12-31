"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Campo, CAMPO } from "@/components/tela/Campo";
import { DadosEmPares } from "@/components/tela/QuadroDaTela";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { FORMATOS_DO_FEED, type FormatoDoFeed } from "@/lib/catalogo/feed";
import type { FonteDoFeedNaTela } from "@/lib/catalogo/fonte-do-feed";

const AVISO =
  "quina-p bg-[#ffe3dc] px-4 py-3 font-semibold text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]";

interface PlanoConferido {
  criar: number;
  atualizar: number;
  desativar: number;
  inalterados: number;
  erros: number;
  /** A trava da desativação recusou a rodada: "Sincronizar" fica desligado. */
  recusa: string | null;
}

/**
 * CATÁLOGO POR FEED — a seção que o módulo `catalogo_por_feed` acende na tela de
 * Produtos (#3587, PR #4179 de @webtecnica; doc 322, A). Só existe com o módulo
 * ligado: `page.tsx` nem lê a fonte quando ele está desligado.
 *
 * Duas coisas, nesta ordem: o ESTADO da sincronização (a última leitura, o que
 * ela fez e, quando falha seguido, o motivo) e, para quem pode mudar preço, o
 * endereço do feed com "Conferir" antes de "Sincronizar" — a rodada mexe no
 * preço que o atendente de IA responde, então olhar antes é o caminho do botão.
 */
export function FonteDoFeed({ fonte, podeEditar }: { fonte: FonteDoFeedNaTela | null; podeEditar: boolean }) {
  const t = useT();
  const router = useRouter();
  const [url, setUrl] = React.useState(fonte?.url ?? "");
  const [formato, setFormato] = React.useState<FormatoDoFeed>(fonte?.formato ?? "json");
  const [conferido, setConferido] = React.useState<PlanoConferido | null>(null);
  const [ocupado, setOcupado] = React.useState(false);

  const resumir = (novos: number, atualizados: number, desativados: number, erros: number) =>
    `${novos} ${t("novos")}, ${atualizados} ${t("atualizados")}, ${desativados} ${t("desativados")}, ${erros} ${t("com erro")}`;

  async function enviar(dryRun: boolean) {
    setOcupado(true);
    try {
      const corpo = await apiClient.post<{
        data: {
          em_andamento?: boolean;
          resumo: Omit<PlanoConferido, "recusa">;
          recusa?: string | null;
        };
      }>(
        "/api/v1/products/feed",
        { url: url.trim(), formato, dry_run: dryRun },
        { timeoutMs: dryRun ? 60_000 : 120_000 },
      );
      if (dryRun) {
        setConferido({ ...corpo.data.resumo, recusa: corpo.data.recusa ?? null });
      } else if (corpo.data.em_andamento) {
        setConferido(null);
        toast.success(
          t("Sincronização iniciada em segundo plano. Os produtos aparecerão aos poucos."),
        );
        router.refresh();
      } else {
        setConferido(null);
        toast.success(t("Catálogo sincronizado com o feed."));
        router.refresh();
      }
    } catch (e) {
      showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <SecaoDaTela
      titulo={t("Catálogo por feed")}
      frase={t("O sistema da sua loja publica a lista, e o catálogo se atualiza sozinho.")}
      testId="fonte-do-feed"
    >
      {fonte ? (
        <div className="grid gap-3" data-testid="estado-do-feed">
          <DadosEmPares
            pares={[
              [t("Endereço"), <span key="url" className="break-all">{fonte.url}</span>],
              [t("Última leitura"), fonte.ultimaLeitura ?? t("ainda não leu")],
              [
                t("O que mudou"),
                fonte.resumo ? (
                  <span data-testid="resumo-do-feed">
                    {resumir(fonte.resumo.criados, fonte.resumo.atualizados, fonte.resumo.desativados, fonte.resumo.erros)}
                  </span>
                ) : null,
              ],
            ]}
          />
          {fonte.falhasSeguidas > 0 ? (
            <p className={AVISO} role="alert" data-testid="falha-do-feed">
              {t("A leitura do feed falhou {n} vez(es) seguida(s). Nada foi desativado por causa disso.").replace(
                "{n}",
                String(fonte.falhasSeguidas),
              )}{" "}
              {fonte.ultimoErro ? `${t("Último motivo:")} ${fonte.ultimoErro}` : null}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-text-muted" data-testid="sem-feed">
          {t("Nenhum feed cadastrado nesta empresa.")}
        </p>
      )}

      {podeEditar ? (
        <>
          <Campo nome={t("Endereço do feed")} para="url-do-feed">
            <input
              id="url-do-feed"
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setConferido(null);
              }}
              placeholder="https://"
              className={CAMPO}
              data-testid="url-do-feed"
            />
          </Campo>
          <Campo nome={t("Formato do feed")} para="formato-do-feed">
            <select
              id="formato-do-feed"
              value={formato}
              onChange={(e) => {
                const valor = e.target.value as FormatoDoFeed;
                setFormato(FORMATOS_DO_FEED.includes(valor) ? valor : "json");
                setConferido(null);
              }}
              className={CAMPO}
              data-testid="formato-do-feed"
            >
              <option value="json">JSON</option>
              <option value="csv">CSV</option>
              <option value="xml">XML</option>
            </select>
          </Campo>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={ocupado || url.trim() === ""}
              onClick={() => void enviar(true)}
              data-testid="conferir-feed"
            >
              {t("Conferir")}
            </Button>
            <Button
              disabled={ocupado || conferido === null || conferido.recusa !== null}
              onClick={() => void enviar(false)}
              data-testid="sincronizar-feed"
            >
              {t("Sincronizar")}
            </Button>
          </div>
        </>
      ) : null}

      {conferido ? (
        <p data-testid="plano-do-feed">
          {t("Se sincronizar agora:")}{" "}
          {resumir(conferido.criar, conferido.atualizar, conferido.desativar, conferido.erros)}, {conferido.inalterados}{" "}
          {t("sem mudança")}.
        </p>
      ) : null}
      {conferido?.recusa ? (
        <p className={AVISO} role="alert" data-testid="recusa-do-feed">
          {t("Esta leitura não será aplicada:")} {conferido.recusa}
        </p>
      ) : null}
    </SecaoDaTela>
  );
}

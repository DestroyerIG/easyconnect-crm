"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { CAMPO } from "@/components/tela/Campo";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { CAMPOS_CANONICOS, STATUS_CANONICOS, type CampoCanonico, type ErroDeCampo, type StatusCanonico } from "@/lib/hotelaria/contrato";
import { FORMATOS, lerCaminho, type Formato, type Mapeamento } from "@/lib/hotelaria/mapeamento";

import {
  folhasDaAmostra,
  listasDaAmostra,
  mensagemDoErro,
  ROTULO_DO_CAMPO,
  ROTULO_DO_FORMATO,
  ROTULO_DO_STATUS,
  URL_DOS_HOTEIS,
  type HotelDetalhado,
} from "./tipos";

/** De quanto em quanto tempo a tela pergunta se a reserva de exemplo chegou. */
const INTERVALO_DA_CAPTURA_MS = 5_000;

type Campos = Partial<Record<CampoCanonico, { caminho: string; formato?: Formato }>>;

type Previa =
  | { ok: true; reservas: Array<Record<string, unknown>>; avisos: ErroDeCampo[] }
  | { ok: false; erros: ErroDeCampo[] };

/** O que já estava escolhido continua na lista, mesmo que a amostra nova não o traga. */
const comAtual = (opcoes: string[], atual: string | null) => (atual && !opcoes.includes(atual) ? [atual, ...opcoes] : opcoes);

/** PATCH replaces the mapping, so keep the defaults this editor does not expose. */
function montarMapeamento(
  campos: Campos,
  status: Record<string, StatusCanonico>,
  lista: string | null,
  fixos: Mapeamento["fixos"],
): Mapeamento {
  const escolhidos = Object.fromEntries(Object.entries(campos).filter(([, v]) => v?.caminho)) as Campos;
  return {
    ...(Object.keys(escolhidos).length > 0 ? { campos: escolhidos } : {}),
    ...(Object.keys(status).length > 0 ? { status } : {}),
    ...(lista ? { lista } : {}),
    ...(fixos ? { fixos } : {}),
  };
}

/**
 * Tradutor: capturar uma reserva de exemplo → escolher, para cada campo do
 * contrato, onde ele está na reserva do sistema do hotel → mapear os status →
 * pré-visualizar (sem gravar) → salvar. Salvar apaga a amostra.
 */
export function AbaTradutor({ hotel, aoMudar }: { hotel: HotelDetalhado; aoMudar: () => Promise<void> }) {
  const t = useT();
  const [campos, setCampos] = useState<Campos>(hotel.mapeamento.campos ?? {});
  const [status, setStatus] = useState<Record<string, StatusCanonico>>(hotel.mapeamento.status ?? {});
  const [lista, setLista] = useState<string | null>(hotel.mapeamento.lista ?? null);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const esperandoAmostra = hotel.capturando_amostra && !hotel.amostra_em;
  useEffect(() => {
    if (!esperandoAmostra) return;
    const relogio = setInterval(() => void aoMudar(), INTERVALO_DA_CAPTURA_MS);
    return () => clearInterval(relogio);
  }, [esperandoAmostra, aoMudar]);

  const amostra = hotel.amostra;
  const temAmostra = amostra !== null && amostra !== undefined;
  const listas = useMemo(() => (temAmostra ? listasDaAmostra(amostra) : []), [amostra, temAmostra]);
  // Com lista, os caminhos dos campos são relativos a CADA item: as folhas vêm do primeiro.
  const itens = useMemo(() => {
    if (!temAmostra) return [];
    if (!lista) return [amostra];
    const l = lerCaminho(amostra, lista);
    return Array.isArray(l) ? l : [];
  }, [amostra, lista, temAmostra]);
  const folhas = useMemo(() => (itens[0] === undefined ? [] : folhasDaAmostra(itens[0])), [itens]);
  const valoresDeStatus = useMemo(() => {
    const caminho = campos.status?.caminho;
    const vistos = new Set<string>(Object.keys(status));
    if (caminho) {
      for (const item of itens) {
        const v = lerCaminho(item, caminho);
        if (typeof v === "string" || typeof v === "number") vistos.add(String(v).trim().toLowerCase());
      }
    }
    return [...vistos].filter(Boolean);
  }, [campos.status?.caminho, itens, status]);

  async function capturar(ligar: boolean) {
    setOcupado(true);
    try {
      await apiClient.post(`${URL_DOS_HOTEIS}/${hotel.id}/amostra`, { capturando: ligar });
      setPrevia(null);
      await aoMudar();
    } catch (falha) {
      toast.error(mensagemDoErro(falha, t("Não foi possível mudar a captura.")));
    } finally {
      setOcupado(false);
    }
  }

  const mapeamento = montarMapeamento(campos, status, lista, hotel.mapeamento.fixos);

  async function preVisualizar() {
    setOcupado(true);
    try {
      const r = await apiClient.post<{ data: Previa }>(`${URL_DOS_HOTEIS}/${hotel.id}/previa`, { mapeamento });
      setPrevia(r.data);
    } catch (falha) {
      toast.error(mensagemDoErro(falha, t("Não foi possível pré-visualizar.")));
    } finally {
      setOcupado(false);
    }
  }

  async function salvar() {
    setOcupado(true);
    try {
      await apiClient.patch(`${URL_DOS_HOTEIS}/${hotel.id}`, { mapeamento });
      toast.success(t("Tradutor salvo. A reserva de exemplo foi apagada."));
      setPrevia(null);
      await aoMudar();
    } catch (falha) {
      toast.error(mensagemDoErro(falha, t("Não foi possível salvar o tradutor.")));
    } finally {
      setOcupado(false);
    }
  }

  const mudarCampo = (campo: CampoCanonico, mudanca: { caminho?: string | null; formato?: Formato | null }) => {
    setCampos((atual) => {
      const antes = atual[campo];
      const caminho = mudanca.caminho === undefined ? antes?.caminho : mudanca.caminho;
      if (!caminho) {
        const { [campo]: _fora, ...resto } = atual;
        return resto;
      }
      const formato = mudanca.formato === undefined ? antes?.formato : (mudanca.formato ?? undefined);
      return { ...atual, [campo]: { caminho, ...(formato ? { formato } : {}) } };
    });
  };

  return (
    <div className="grid gap-5">
      <SecaoDaTela
        titulo={t("1. Reserva de exemplo")}
        frase={t("Com uma reserva de verdade na tela, você mostra ao CRM onde está cada informação.")}
      >
        {esperandoAmostra ? (
          <>
            <p role="status">{t("Esperando o sistema do hotel mandar uma reserva para o endereço que está em Reservas…")}</p>
            <Button type="button" variant="outline" className="w-fit" disabled={ocupado} onClick={() => void capturar(false)}>
              {t("Parar de esperar")}
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant={temAmostra ? "outline" : "default"}
            className="w-fit"
            disabled={ocupado}
            onClick={() => void capturar(true)}
          >
            {temAmostra ? t("Capturar outra reserva de exemplo") : t("Capturar uma reserva de exemplo")}
          </Button>
        )}
        {temAmostra && (
          <details open>
            <summary className="flex min-h-11 w-fit cursor-pointer items-center rounded-sm font-semibold text-cta-forte focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden">
              {t("O que chegou")}
            </summary>
            <ul className="quina-p mt-1 grid max-h-64 gap-1 overflow-y-auto bg-accent-50 p-3 text-sm wrap-anywhere dark:bg-accent-soft">
              {folhasDaAmostra(amostra).map((f) => (
                <li key={f.caminho} style={{ paddingLeft: `${(f.caminho.split(/[.[]/).length - 1) * 12}px` }}>
                  <span className="text-text-muted">{f.caminho}</span> = {f.valor}
                </li>
              ))}
            </ul>
          </details>
        )}
      </SecaoDaTela>

      {temAmostra && (
        <SecaoDaTela
          titulo={t("2. Onde está cada informação")}
          frase={t("À esquerda, de onde vem. À direita, como está escrito.")}
        >
          {listas.length > 0 && (
            <div>
              <label htmlFor="tradutor-lista" className="mb-[5px] block font-semibold">
                {t("Várias reservas na mesma entrega? Escolha a lista:")}
              </label>
              <select id="tradutor-lista" className={CAMPO} value={lista ?? ""} onChange={(e) => setLista(e.target.value || null)}>
                <option value="">{t("Uma reserva por entrega")}</option>
                {comAtual(listas, lista).map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          )}
          {CAMPOS_CANONICOS.map((campo) => {
            const nome = t(ROTULO_DO_CAMPO[campo]);
            const caminho = campos[campo]?.caminho;
            return (
              <div key={campo}>
                <label htmlFor={`tradutor-${campo}`} className="mb-[5px] block font-semibold">
                  {nome}
                </label>
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
                  <select
                    id={`tradutor-${campo}`}
                    className={CAMPO}
                    value={caminho ?? ""}
                    onChange={(e) => mudarCampo(campo, { caminho: e.target.value || null })}
                  >
                    <option value="">{t("Não vem do sistema do hotel")}</option>
                    {caminho && !folhas.some((f) => f.caminho === caminho) ? <option value={caminho}>{caminho}</option> : null}
                    {folhas.map((f) => (
                      <option key={f.caminho} value={f.caminho}>
                        {f.caminho} ({f.valor.slice(0, 30)})
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t("Formato de {campo}").replace("{campo}", () => nome)}
                    className={CAMPO}
                    disabled={!caminho}
                    value={campos[campo]?.formato ?? ""}
                    onChange={(e) => mudarCampo(campo, { formato: (e.target.value || null) as Formato | null })}
                  >
                    <option value="">{t("Como veio")}</option>
                    {FORMATOS.map((f) => (
                      <option key={f} value={f}>
                        {t(ROTULO_DO_FORMATO[f])}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
          {!campos.atualizado_em?.caminho && (
            <p className="quina-p bg-[#ffe3dc] px-4 py-3 text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]">
              {t("Aponte a data de atualização para que uma reserva cancelada possa voltar a valer.")}
            </p>
          )}
        </SecaoDaTela>
      )}

      {temAmostra && valoresDeStatus.length > 0 && (
        <SecaoDaTela titulo={t("3. O que cada situação quer dizer")} frase={t("À esquerda, como o sistema do hotel escreve.")}>
          {valoresDeStatus.map((valor) => (
            <div key={valor} className="grid items-center gap-2 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <label htmlFor={`tradutor-status-${valor}`} className="font-semibold wrap-anywhere">
                {valor}
              </label>
              <select
                id={`tradutor-status-${valor}`}
                className={CAMPO}
                value={status[valor] ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  setStatus((atual) => {
                    if (!v) {
                      const { [valor]: _fora, ...resto } = atual;
                      return resto;
                    }
                    return { ...atual, [valor]: v as StatusCanonico };
                  });
                }}
              >
                <option value="">{t("Escolha")}</option>
                {STATUS_CANONICOS.map((s) => (
                  <option key={s} value={s}>
                    {t(ROTULO_DO_STATUS[s])}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </SecaoDaTela>
      )}

      {temAmostra && (
        <SecaoDaTela titulo={t("4. Conferir e salvar")} frase={t("Ao salvar, a reserva de exemplo é apagada.")}>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={ocupado} onClick={() => void preVisualizar()}>
              {t("Pré-visualizar")}
            </Button>
            <Button type="button" disabled={ocupado} onClick={() => void salvar()}>
              {t("Salvar tradutor")}
            </Button>
          </div>
          {previa?.ok === true && (
            <div className="grid gap-2">
              <p className="font-semibold">{t("A reserva foi entendida assim:")}</p>
              <pre className="quina-p overflow-x-auto bg-accent-50 p-3 text-sm dark:bg-accent-soft">
                {JSON.stringify(previa.reservas, null, 2)}
              </pre>
              {previa.avisos.length > 0 && (
                <ul className="text-error-fg">
                  {previa.avisos.map((a, i) => (
                    <li key={i}>
                      {a.campo}: {a.motivo}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {previa?.ok === false && (
            <div role="alert">
              <p className="font-semibold text-error-fg">{t("Ainda não dá para entender a reserva:")}</p>
              <ul className="mt-1">
                {previa.erros.map((e, i) => (
                  <li key={i}>
                    {e.campo}: {e.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SecaoDaTela>
      )}
    </div>
  );
}

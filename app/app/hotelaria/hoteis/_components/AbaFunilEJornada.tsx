"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Campo, CAMPO } from "@/components/tela/Campo";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import { etapasPorFunil, useEtapasDeGatilho } from "@/hooks/followup/useEtapasDeGatilho";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { STATUS_CANONICOS, type StatusCanonico } from "@/lib/hotelaria/contrato";

import { mensagemDoErro, ROTULO_DO_STATUS, URL_DOS_HOTEIS, type HotelDetalhado } from "./tipos";

interface RegraSemFunil {
  id: string;
  name: string;
  trigger_event: "lead.won" | "lead.lost";
}

type Escolha = { tipo: "hospedagem" } | { tipo: "existente"; funilId: string; etapas: Partial<Record<StatusCanonico, string>> };

/**
 * Funil e automações. Todo hotel tem funil (decisão 5): cada reserva é um
 * negócio, finalizada = ganho, cancelada = perdido. Antes de confirmar, a tela
 * lista as automações de ganho/perda sem filtro de funil — elas passariam a
 * rodar para as reservas. Depois, as automações prontas, criadas desligadas.
 */
export function AbaFunilEJornada({ hotel, aoMudar }: { hotel: HotelDetalhado; aoMudar: () => Promise<void> }) {
  const t = useT();
  const { etapas, carregando } = useEtapasDeGatilho();
  const funis = etapasPorFunil(etapas);
  const funilAtual = funis.find((f) => f.id === hotel.funil_id);

  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [regrasSemFunil, setRegrasSemFunil] = useState<RegraSemFunil[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [jornada, setJornada] = useState<{ criadas: number; ja_existiam: number; aviso?: string } | null>(null);
  const [erroDaJornada, setErroDaJornada] = useState<string | null>(null);

  function limpar() {
    setEscolha(null);
    setRegrasSemFunil(null);
  }

  async function preparar(nova: Escolha) {
    setEscolha(nova);
    setOcupado(true);
    try {
      const r = await apiClient.get<{ data: { regras_sem_funil: RegraSemFunil[] } }>(`${URL_DOS_HOTEIS}/${hotel.id}/funil`);
      setRegrasSemFunil(r.data.regras_sem_funil);
    } catch (falha) {
      toast.error(mensagemDoErro(falha, t("Não foi possível conferir as automações de ganho e perda.")));
      setEscolha(null);
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!escolha) return;
    setOcupado(true);
    try {
      await apiClient.post(
        `${URL_DOS_HOTEIS}/${hotel.id}/funil`,
        escolha.tipo === "hospedagem" ? {} : { funil_id: escolha.funilId, etapa_por_status: escolha.etapas },
      );
      toast.success(t("Funil do hotel salvo."));
      setEscolha(null);
      setRegrasSemFunil(null);
      await aoMudar();
    } catch (falha) {
      toast.error(mensagemDoErro(falha, t("Não foi possível salvar o funil.")));
    } finally {
      setOcupado(false);
    }
  }

  async function criarJornada() {
    setOcupado(true);
    setErroDaJornada(null);
    try {
      const r = await apiClient.post<{ data: { criadas: number; ja_existiam: number; aviso?: string } }>(
        `${URL_DOS_HOTEIS}/${hotel.id}/jornada`,
        {},
      );
      setJornada(r.data);
    } catch (falha) {
      setErroDaJornada(mensagemDoErro(falha, t("Não foi possível criar as automações.")));
    } finally {
      setOcupado(false);
    }
  }

  const funilEscolhido = escolha?.tipo === "existente" ? funis.find((f) => f.id === escolha.funilId) : undefined;
  const escolhaCompleta =
    escolha?.tipo === "hospedagem" ||
    (escolha?.tipo === "existente" && STATUS_CANONICOS.every((s) => Boolean(escolha.etapas[s])));

  return (
    <div className="grid gap-5">
      <SecaoDaTela titulo={t("Funil das reservas")} frase={t("Cada reserva vira um negócio: finalizada é ganho, cancelada é perda.")}>
        <p>
          {hotel.funil_id
            ? `${t("Funil atual:")} ${funilAtual?.nome ?? (carregando ? t("Carregando…") : t("(funil arquivado ou removido)"))}`
            : t("Este hotel ainda não tem funil. Sem funil, a reserva não vira negócio.")}
        </p>
        <Campo nome={t("Escolher um funil existente")} para="funil-do-hotel">
          <select
            id="funil-do-hotel"
            className={CAMPO}
            value={escolha?.tipo === "existente" ? escolha.funilId : ""}
            disabled={ocupado || carregando}
            onChange={(e) => {
              if (e.target.value) void preparar({ tipo: "existente", funilId: e.target.value, etapas: {} });
              else limpar();
            }}
          >
            <option value="">{t("Escolha")}</option>
            {funis.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          disabled={ocupado}
          aria-pressed={escolha?.tipo === "hospedagem"}
          onClick={() => void preparar({ tipo: "hospedagem" })}
        >
          {t("Criar funil Hospedagem")}
        </Button>

        {escolha?.tipo === "existente" && funilEscolhido && (
          <div className="grid gap-3">
            <p className="font-semibold">{t("Em que etapa fica a reserva em cada situação:")}</p>
            {STATUS_CANONICOS.map((s) => (
              <div key={s} className="grid items-center gap-2 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <label htmlFor={`etapa-${s}`}>{t(ROTULO_DO_STATUS[s])}</label>
                <select
                  id={`etapa-${s}`}
                  className={CAMPO}
                  value={escolha.etapas[s] ?? ""}
                  onChange={(e) =>
                    setEscolha({ ...escolha, etapas: { ...escolha.etapas, [s]: e.target.value || undefined } })
                  }
                >
                  <option value="">{t("Etapa")}</option>
                  {funilEscolhido.etapas.map((e) => (
                    <option key={e.stageId} value={e.stageId}>
                      {e.stageName}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {escolha && regrasSemFunil && regrasSemFunil.length > 0 && (
          <div className="quina-p grid gap-2 bg-[#ffe3dc] px-4 py-3 text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]">
            <p>
              {t("Estas automações rodam quando qualquer negócio é ganho ou perdido, inclusive as reservas finalizadas e canceladas:")}
            </p>
            <ul className="list-disc pl-5">
              {regrasSemFunil.map((r) => (
                <li key={r.id}>
                  <Link className="font-semibold underline" href={`/app/webhooks/automacoes/${r.id}`} target="_blank">
                    {r.name}
                  </Link>
                </li>
              ))}
            </ul>
            <p>{t("Abra cada uma e filtre pelo funil antes de continuar.")}</p>
          </div>
        )}

        {escolha && regrasSemFunil && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={ocupado || !escolhaCompleta} onClick={() => void confirmar()}>
              {t("Confirmar funil")}
            </Button>
            <Button type="button" variant="outline" onClick={limpar}>
              {t("Cancelar")}
            </Button>
          </div>
        )}
      </SecaoDaTela>

      <SecaoDaTela
        titulo={t("Automações da estadia")}
        frase={t("Confirmação da reserva, véspera da chegada, boas-vindas, nota na saída, pedido de avaliação e nota baixa que vira tarefa.")}
      >
        <p className="text-text-muted">{t("Todas nascem desligadas. Você revisa o texto e liga cada uma.")}</p>
        {!hotel.channel_session_id && (
          <p className="text-error-fg">{t("Escolha o número de WhatsApp do hotel em Dados antes de criar as automações.")}</p>
        )}
        <Button
          type="button"
          className="w-fit"
          disabled={ocupado || !hotel.channel_session_id}
          onClick={() => void criarJornada()}
        >
          {t("Criar automações prontas")}
        </Button>
        {erroDaJornada && (
          <p role="alert" className="text-error-fg">
            {erroDaJornada}
          </p>
        )}
        {jornada && (
          <div className="grid gap-1" role="status">
            <p>
              {t("{n} automações criadas.").replace("{n}", String(jornada.criadas))}{" "}
              {jornada.ja_existiam > 0 && t("{n} já existiam.").replace("{n}", String(jornada.ja_existiam))}
            </p>
            {jornada.aviso && <p className="text-error-fg">{jornada.aviso}</p>}
            <Link
              className="inline-flex min-h-11 w-fit items-center font-semibold text-cta-forte underline-offset-4 hover:underline"
              href="/app/webhooks"
            >
              {t("Abrir as automações")}
            </Link>
          </div>
        )}
      </SecaoDaTela>
    </div>
  );
}

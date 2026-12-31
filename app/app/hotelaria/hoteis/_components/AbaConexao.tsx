"use client";

import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { MaisOpcoes } from "@/components/tela/Campo";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { comOCabecalho, HEADER_SEGREDO_DA_HOTELARIA } from "@/lib/hotelaria/cabecalho";

import { ParaCopiar, QuadroDoSegredo } from "./QuadroDoSegredo";
import { mensagemDoErro, nomeDoAdaptador, URL_DOS_HOTEIS, type HotelDetalhado, type Recebimento } from "./tipos";

/** Uma reserva no contrato, para o exemplo de `curl` (o "mapeamento vazio" aceita assim). */
const CORPO_DE_EXEMPLO = {
  id_externo: "R-1001",
  status: "confirmada",
  chegada: "2026-12-20",
  saida: "2026-12-23",
  hospede: { nome: "Maria Souza", telefone: "+5511999990000" },
  quarto: "204",
};

const TOM_DO_ESTADO: Record<Recebimento["estado"], TomDoSelo> = {
  processado: "ok",
  repetido: "neutro",
  desatualizado: "neutro",
  recusado: "espera",
};

function useRotulos() {
  const t = useT();
  const estado: Record<Recebimento["estado"], string> = {
    processado: t("Processado"),
    repetido: t("Repetido"),
    desatualizado: t("Desatualizado"),
    recusado: t("Recusado"),
  };
  const origem: Record<Recebimento["origem"], string> = {
    webhook: t("Webhook"),
    api: t("API"),
    sincronizacao: t("Sincronização"),
    teste: t("Teste"),
  };
  return { estado, origem };
}

/** Reservas: como o sistema do hotel fala com o CRM, e o que chegou. */
export function AbaConexao({ hotel }: { hotel: HotelDetalhado }) {
  const t = useT();
  const data = useDataEscrita();
  const rotulos = useRotulos();
  const [segredo, setSegredo] = useState<string | null>(null);
  const [girando, setGirando] = useState(false);
  const url = `${typeof window === "undefined" ? "" : window.location.origin}${hotel.caminho_da_entrada}`;
  const curl = [
    `curl -X POST '${url}' \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -H "${HEADER_SEGREDO_DA_HOTELARIA}: <segredo>" \\`,
    `  -d '${JSON.stringify(CORPO_DE_EXEMPLO)}'`,
  ].join("\n");

  async function girar() {
    setGirando(true);
    try {
      const r = await apiClient.post<{ data: { segredo: string } }>(`${URL_DOS_HOTEIS}/${hotel.id}/segredo`, {});
      setSegredo(r.data.segredo);
    } catch (falha) {
      toast.error(mensagemDoErro(falha, t("Não foi possível gerar um novo segredo.")));
    } finally {
      setGirando(false);
    }
  }

  return (
    <div className="grid gap-5">
      <SecaoDaTela titulo={t("Reservas")} frase={t("Como o sistema do hotel manda as reservas para cá.")}>
        <div>
          <p className="mb-1 font-semibold">{t("Endereço que o sistema do hotel chama")}</p>
          <ParaCopiar texto={url} />
        </div>
        {segredo ? (
          <QuadroDoSegredo segredo={segredo} />
        ) : (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="outline" className="w-fit" disabled={girando}>
                {t("Gerar novo segredo")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("Gerar novo segredo?")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t("O segredo atual para de funcionar na hora. Até você colar o novo no sistema do hotel, as reservas serão recusadas.")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
                <AlertDialogAction onClick={() => void girar()}>{t("Gerar novo segredo")}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <MaisOpcoes nome={t("Para quem vai configurar")}>
          <p>
            {t("Tipo de conexão:")} {nomeDoAdaptador(hotel.adaptador, t)}
          </p>
          <p className="text-text-muted">
            {comOCabecalho(
              t("No n8n ou no Make: nó HTTP Request, método POST, cabeçalho {cabecalho} com o segredo e o corpo em JSON. O sistema do hotel manda no formato dele, e o Tradutor converte."),
            )}
          </p>
          <pre className="quina-p overflow-x-auto bg-accent-50 p-3 text-sm dark:bg-accent-soft">{curl}</pre>
        </MaisOpcoes>
      </SecaoDaTela>

      <section className="grid gap-3">
        <h2 className="font-display text-[23px] leading-[1.15] font-semibold">{t("Últimos recebimentos")}</h2>
        {hotel.recebimentos.length === 0 ? (
          <p className="text-text-muted">{t("Nada recebido ainda.")}</p>
        ) : (
          <TabelaDaTela
            rotulo={t("Últimos recebimentos")}
            linhas={hotel.recebimentos}
            chave={(r) => r.id}
            colunas={[
              { nome: t("Quando"), celula: (r) => data(r.recebido_em, { hora: true, perto: true }) },
              {
                nome: t("Situação"),
                celula: (r) => <Selo tom={TOM_DO_ESTADO[r.estado]}>{rotulos.estado[r.estado] ?? r.estado}</Selo>,
              },
              { nome: t("Reserva"), celula: (r) => <span className="wrap-anywhere">{r.external_id ?? ""}</span> },
              { nome: t("Origem"), celula: (r) => rotulos.origem[r.origem] ?? r.origem },
              { nome: t("Motivo"), celula: (r) => (r.erro ? <span className="wrap-anywhere">{r.erro}</span> : "") },
            ]}
          />
        )}
      </section>
    </div>
  );
}

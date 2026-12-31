"use client";

import { useRef, useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { randomId } from "@/lib/random-id";

import type { Lugar, RecusadaDaLinha } from "./regras";

/** A lista própria (planilha .csv/.xlsx): conferir sem gravar nada e depois importar. */
export function usePlanilha({
  setBusy,
  setError,
  setNotice,
  refetch,
  ir,
}: {
  setBusy: (ocupado: boolean) => void;
  setError: (erro: string | null) => void;
  setNotice: (aviso: string | null) => void;
  refetch: () => Promise<unknown>;
  ir: (lugar: Partial<Lugar>) => void;
}) {
  const t = useT();
  const importAttempt = useRef<{ fingerprint: string; id: string } | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [nomeDaLista, setNomeDaLista] = useState("");
  const [nichoDaLista, setNichoDaLista] = useState("");
  const [origemDaLista, setOrigemDaLista] = useState("");
  const [avaliarSiteLista, setAvaliarSiteLista] = useState(true);
  const [gerarPreviaLista, setGerarPreviaLista] = useState(true);
  // O recibo do que entrou aparece na campanha nova, com as linhas que ficaram de fora.
  const [reciboDaImportacao, setReciboDaImportacao] = useState<{
    campaignId: string;
    entraram: number;
    recusadas: RecusadaDaLinha[];
    totalRecusadas: number;
  } | null>(null);
  // A prévia (conferir antes de importar) e o resultado da importação compartilham a lista de
  // recusadas: as duas mostram a mesma coisa, linha e motivo.
  const [previaDaLista, setPreviaDaLista] = useState<{
    entram: number;
    fora: number;
    total: number;
  } | null>(null);
  const [recusadasDaImportacao, setRecusadasDaImportacao] = useState<RecusadaDaLinha[]>([]);
  // O modelo é gerado aqui, no navegador: `;` e BOM UTF-8 para o Excel em português abrir
  // com acento e em colunas.
  function baixarModelo() {
    const modelo =
      "\uFEFFempresa;telefone;site;segmento;cidade;email;instagram;diagnostico;oferta;contexto\r\n" +
      "Padaria Exemplo;(11) 90000-0000;https://www.example.com;padaria;São Paulo;contato@example.com;https://instagram.com/exemplo;" +
      "O site não mostra o cardápio nem o horário de funcionamento;Site com cardápio e pedidos pelo WhatsApp;Indicação da Ana, nossa cliente, que compra na padaria\r\n";
    const url = URL.createObjectURL(new Blob([modelo], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-prospeccao.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  // Um formulário, dois destinos: `previa=true` só confere e devolve os motivos de cada linha
  // recusada; sem ela, importa de verdade. Reaproveitar o mesmo corpo é o que garante que a
  // prévia fala do MESMO arquivo e dos MESMOS campos que o botão de importar vai mandar.
  function formularioDaLista(somentePrevia: boolean): FormData | null {
    if (!arquivo) {
      setError(t("Escolha o arquivo da planilha."));
      return null;
    }
    // O mesmo arquivo com os mesmos campos reaproveita o `request_id`: reenviar depois de uma
    // falha de rede não cria uma segunda campanha.
    const fingerprint = JSON.stringify([
      arquivo.name,
      arquivo.size,
      nomeDaLista,
      nichoDaLista,
      origemDaLista,
      avaliarSiteLista,
      gerarPreviaLista,
    ]);
    if (importAttempt.current?.fingerprint !== fingerprint)
      importAttempt.current = { fingerprint, id: randomId() };
    const form = new FormData();
    form.set("request_id", importAttempt.current.id);
    form.set("name", nomeDaLista);
    form.set("niche", nichoDaLista);
    form.set("origem_da_lista", origemDaLista);
    form.set("avaliar_site", String(avaliarSiteLista));
    form.set("gerar_previa", String(avaliarSiteLista && gerarPreviaLista));
    form.set("previa", String(somentePrevia));
    form.set("file", arquivo);
    return form;
  }
  async function conferirLista() {
    const form = formularioDaLista(true);
    if (!form) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setPreviaDaLista(null);
    setRecusadasDaImportacao([]);
    try {
      const res = await fetch("/api/v1/prospecting/importar", {
        method: "POST",
        body: form,
        credentials: "same-origin",
      });
      const corpo = (await res.json().catch(() => null)) as {
        data?: {
          previa?: true;
          entram: number;
          recusadas: RecusadaDaLinha[];
          total_recusadas: number;
          total_linhas: number;
        };
        error?: { message?: string; details?: { recusadas?: RecusadaDaLinha[] } };
      } | null;
      if (!res.ok || !corpo?.data?.previa) {
        setError(corpo?.error?.message ?? t("Não foi possível conferir a planilha."));
        setRecusadasDaImportacao(corpo?.error?.details?.recusadas ?? []);
        return;
      }
      setPreviaDaLista({
        entram: corpo.data.entram,
        fora: corpo.data.total_recusadas,
        total: corpo.data.total_linhas,
      });
      setRecusadasDaImportacao(corpo.data.recusadas);
      ir({ passo: "conferida" });
    } catch {
      setError(t("Não foi possível conferir a planilha."));
    } finally {
      setBusy(false);
    }
  }
  async function importarPlanilha() {
    const form = formularioDaLista(false);
    if (!form) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setReciboDaImportacao(null);
    try {
      const res = await fetch("/api/v1/prospecting/importar", {
        method: "POST",
        body: form,
        credentials: "same-origin",
      });
      const corpo = (await res.json().catch(() => null)) as {
        data?: {
          campaign_id: string;
          inseridos: number;
          ja_na_base: number;
          recusadas: { linha: number; motivo: string }[];
          total_recusadas: number;
        };
        error?: {
          message?: string;
          details?: { recusadas?: { linha: number; motivo: string }[] };
        };
      } | null;
      if (!res.ok || !corpo?.data) {
        setError(corpo?.error?.message ?? t("Não foi possível importar a planilha."));
        setRecusadasDaImportacao(corpo?.error?.details?.recusadas ?? []);
        return;
      }
      const r = corpo.data;
      // Cada linha que não entrou tem o motivo no recibo da campanha nova.
      setReciboDaImportacao({
        campaignId: r.campaign_id,
        entraram: r.inseridos,
        recusadas: r.recusadas,
        totalRecusadas: r.total_recusadas,
      });
      importAttempt.current = null;
      setArquivo(null);
      setPreviaDaLista(null);
      setRecusadasDaImportacao([]);
      await refetch();
      ir({ campanha: r.campaign_id });
    } catch {
      setError(t("Não foi possível importar a planilha."));
    } finally {
      setBusy(false);
    }
  }
  return {
    arquivo,
    setArquivo,
    nomeDaLista,
    setNomeDaLista,
    nichoDaLista,
    setNichoDaLista,
    origemDaLista,
    setOrigemDaLista,
    avaliarSiteLista,
    setAvaliarSiteLista,
    gerarPreviaLista,
    setGerarPreviaLista,
    reciboDaImportacao,
    previaDaLista,
    recusadasDaImportacao,
    baixarModelo,
    conferirLista,
    importarPlanilha,
  };
}

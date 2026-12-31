"use client";

import { useEffect, useState } from "react";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { CAMPO } from "@/components/tela/Campo";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import type { ApiSuccess } from "@/lib/api/wrappers";
import type { Mudanca } from "@/lib/propostas/assistente";

import { dinheiro } from "../../_components/situacao";

interface AssistantResponse {
  disponivel: boolean;
  motivo: string | null;
  mudancas: Mudanca[];
  nao_entendido: string | null;
  revision: number;
}

interface ApplyResponse {
  id: string;
  revision: number;
  total_cents: number;
}

export function AssistantPanel({
  propostaId,
  revision,
  moeda = "BRL",
  onAplicado,
}: {
  propostaId: string;
  revision: number;
  moeda?: string;
  onAplicado: (r: { revision: number; total_cents: number }) => void;
}) {
  const t = useT();
  const [instrucao, setInstrucao] = useState("");
  const [gerando, setGerando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [preview, setPreview] = useState<{
    mudancas: Mudanca[];
    disponivel: boolean;
    motivo: string | null;
    nao_entendido: string | null;
  } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // N5 — checagem AO ABRIR (o campo já nasce desabilitado quando não há
  // orçamento). `null` = ainda carregando ou a checagem falhou: nos dois
  // casos o campo segue habilitado (falha aberta — a trava real continua
  // sendo a do clique, `assistant/route.ts`).
  const [orcamento, setOrcamento] = useState<{ disponivel: boolean; motivo: string | null } | null>(null);

  useEffect(() => {
    let vivo = true;
    apiClient
      .get<ApiSuccess<{ disponivel: boolean; motivo: string | null }>>(
        `/api/v1/proposals/${propostaId}/assistant/disponibilidade`,
      )
      .then((res) => {
        if (vivo) setOrcamento(res.data);
      })
      .catch(() => {
        if (vivo) setOrcamento(null);
      });
    return () => {
      vivo = false;
    };
  }, [propostaId]);

  const semOrcamento = orcamento !== null && !orcamento.disponivel;

  async function gerar() {
    if (!instrucao.trim()) return;
    setGerando(true);
    setErro(null);
    setPreview(null);
    try {
      const res = await apiClient.post<ApiSuccess<AssistantResponse>>(
        `/api/v1/proposals/${propostaId}/assistant`,
        { instrucao },
      );
      setPreview({
        mudancas: res.data.mudancas,
        disponivel: res.data.disponivel,
        motivo: res.data.motivo,
        nao_entendido: res.data.nao_entendido,
      });
    } catch (e) {
      const errorMsg = t("Não consegui gerar as mudanças agora.");
      setErro(errorMsg);
      showApiError(e);
    } finally {
      setGerando(false);
    }
  }

  async function aplicar() {
    if (!preview) return;
    setAplicando(true);
    setErro(null);
    try {
      const res = await apiClient.post<ApiSuccess<ApplyResponse>>(
        `/api/v1/proposals/${propostaId}/assistant/apply`,
        {
          revision,
          mudancas: preview.mudancas,
        },
      );
      onAplicado({ revision: res.data.revision, total_cents: res.data.total_cents });
      setPreview(null);
      setInstrucao("");
    } catch (e) {
      setErro(
        e instanceof ApiError && e.code === "proposal_context_stale"
          ? t("A proposta mudou desde que você pediu. Peça de novo.")
          : t("Não foi possível salvar."),
      );
      showApiError(e);
    } finally {
      setAplicando(false);
    }
  }

  const semValor = t("sem valor");
  const nomeDoCampo: Record<string, string> = {
    descricao: t("Descrição"),
    quantidade: t("Quantidade"),
    preco_unitario_cents: t("Valor"),
    desconto_cents: t("Desconto"),
    titulo: t("Título"),
    condicoes: t("Condições"),
    valid_until: t("Válida até"),
    pagamento: t("Pagamento"),
    prazo_dias_uteis: t("Prazo em dias úteis"),
  };
  const escrito = (campo: string, valor: unknown) => {
    if (valor === null || valor === undefined || valor === "") return semValor;
    if (campo.endsWith("_cents") && typeof valor === "number") return dinheiro(valor, moeda);
    return String(valor);
  };
  const frase = (m: Mudanca) => {
    if (m.tipo === "remover_item") return t("Tirar o item “{item}”").replace("{item}", () => m.descricao);
    return t("{campo}: de {antes} para {depois}")
      .replace("{campo}", () => nomeDoCampo[m.campo] ?? m.campo.replaceAll("_", " "))
      .replace("{antes}", () => escrito(m.campo, m.de))
      .replace("{depois}", () => escrito(m.campo, m.para));
  };

  return (
    <QuadroDaTela calmo titulo={t("Pedir à IA")} frase={t("Diga o que mudar. Você confere antes de valer.")}>
      <form
        className="mt-3 flex gap-2 max-md:flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          void gerar();
        }}
      >
        <input
          className={CAMPO}
          aria-label={t("O que a IA deve mudar")}
          placeholder={t("Ex.: baixe 10% e tire a hospedagem")}
          value={instrucao}
          onChange={(e) => setInstrucao(e.target.value)}
          disabled={gerando || semOrcamento}
        />
        <Button type="submit" variant="outline" className="min-h-11 flex-none" disabled={gerando || !instrucao.trim() || semOrcamento}>
          {gerando ? t("Pensando…") : t("Gerar")}
        </Button>
      </form>
      <div className="mt-2 grid gap-3 empty:hidden">
        {semOrcamento && <p className="text-sm text-text-muted">{t(orcamento?.motivo ?? "")}</p>}
        {erro && (
          <p role="alert" className="font-semibold text-error-fg">
            {erro}
          </p>
        )}
        {preview && !preview.disponivel && <p className="text-sm text-text-muted">{preview.motivo}</p>}
        {preview && preview.disponivel && preview.mudancas.length === 0 && (
          <p className="text-sm text-text-muted">{preview.nao_entendido ?? t("Não entendi o que mudar nesta proposta.")}</p>
        )}
        {preview && preview.mudancas.length > 0 && (
          <>
            <ul className="grid gap-1.5">
              {preview.mudancas.map((m, i) => (
                <li key={i} className="wrap-anywhere">
                  {frase(m)}
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Button onClick={() => void aplicar()} disabled={aplicando}>
                {aplicando ? t("Aplicando…") : t("Aplicar")}
              </Button>
              <Button variant="outline" onClick={() => setPreview(null)} disabled={aplicando}>
                {t("Não aplicar")}
              </Button>
            </div>
          </>
        )}
      </div>
    </QuadroDaTela>
  );
}

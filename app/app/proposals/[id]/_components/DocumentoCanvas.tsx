// app/app/proposals/[id]/_components/DocumentoCanvas.tsx
"use client";

import { useEffect, useRef, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CAMPO, Campo, MaisOpcoes, NOME_DO_CAMPO } from "@/components/tela/Campo";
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
import { apiClient } from "@/lib/api/client";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { ROTULO_DO_MODELO } from "@/lib/propostas/modelos/rotulos";

import { Recado } from "../../_components/Recado";

export interface SecaoDocumento {
  id: string;
  title: string;
  body: string;
  faltantes: string[];
  editada?: boolean;
}

type Onde = "briefing" | "campo_prazo" | "itens" | "contato" | "negocio" | "sistema";

interface ModeloDisponivel {
  slug: string;
  nome: string;
  oculto?: boolean;
}

/**
 * O seletor mostra só os modelos não ocultos — MAS sempre inclui o modelo
 * atual do documento, marcado " (desligado)" quando estiver oculto. Sem
 * isto, o `<select>` controlado exibiria outra opção sem aviso.
 */
function opcoesVisiveis(
  modelos: ModeloDisponivel[] | null,
  slugAtual: string | null,
  t: (chave: string) => string,
): Array<[string, string]> {
  if (!modelos) return Object.entries(ROTULO_DO_MODELO);
  const visiveis: Array<[string, string]> = modelos
    .filter((m) => !m.oculto)
    .map((m) => [m.slug, m.nome]);
  const atual = slugAtual ? modelos.find((m) => m.slug === slugAtual) : undefined;
  if (atual?.oculto && !visiveis.some(([s]) => s === atual.slug)) {
    visiveis.push([atual.slug, `${atual.nome} ${t("(desligado)")}`]);
  }
  return visiveis;
}

interface CampoFaltando {
  caminho: string;
  rotulo: string;
  onde: Onde;
  secoes: string[];
}

interface Documento {
  status?: string;
  modeloSlug: string | null;
  modeloSlugSugerido: string | null;
  secoes: SecaoDocumento[];
  variaveisFaltando: string[];
  camposFaltando?: CampoFaltando[];
  temSecaoEditada?: boolean;
  prontidao: { status: string; checklist: Record<string, boolean> } | null;
  resumoComercial: string | null;
}

type Traduz = (chave: string) => string;

export interface DocumentoCanvasProps {
  propostaId: string;
  /** manager+ e sem suporte só-leitura — quem a rota PATCH aceita. */
  podeRevisar?: boolean;
  emRascunho?: boolean;
  /** O editor incrementa quando salva algo que muda o documento (prazo, itens). */
  versao?: number;
  /**
   * Chamado depois que o PATCH de `/modelo` volta bem — com o slug confirmado.
   * É o que o editor usa para liberar "Enviar ao cliente" sem recarregar a
   * página: a rota de envio recusa proposta sem modelo, e a tela não pode
   * continuar mostrando a proposta como se não tivesse.
   */
  onModeloConfirmado?: (slug: string) => void;
  /**
   * Chamado depois de QUALQUER gravação do documento (campo, seção, modelo).
   * Desde a migration 9815 mexer no documento soma um na revisão do rascunho
   * (e derruba a aprovação): o editor relê a revisão para a próxima gravação
   * dele não ser recusada como desatualizada.
   */
  onDocumentoGravado?: () => void;
  /** Os textos do documento a cada leitura, para o papel ao lado. */
  onDocumento?: (secoes: SecaoDocumento[]) => void;
}

const DICA_POR_ONDE: Record<Exclude<Onde, "briefing">, string> = {
  campo_prazo: "Preencha o prazo em “Mais opções”, abaixo.",
  itens: "Vem do total dos itens da proposta.",
  contato: "Vem do cadastro do contato.",
  negocio: "Vem do card do negócio, no funil.",
  sistema: "Calculado pelo sistema.",
};

function CampoQueFalta({
  campo,
  editavel,
  ocupado,
  valorInicial,
  onPreencher,
  t,
}: {
  campo: CampoFaltando;
  editavel: boolean;
  ocupado: boolean;
  valorInicial?: string;
  onPreencher: (valor: string) => void;
  t: Traduz;
}) {
  const [valor, setValor] = useState(valorInicial ?? "");
  const idDoCampo = `campo-${campo.caminho}`;
  if (campo.onde !== "briefing" || !editavel) {
    return (
      <li>
        <span className="block">{t(campo.rotulo)}</span>
        {campo.onde !== "briefing" ? <span className="block text-sm font-normal">{t(DICA_POR_ONDE[campo.onde])}</span> : null}
      </li>
    );
  }
  return (
    <li>
      <label htmlFor={idDoCampo} className="mb-1 block">
        {t(campo.rotulo)}
      </label>
      <div className="flex gap-2">
        <input id={idDoCampo} value={valor} onChange={(e) => setValor(e.target.value)} className={CAMPO} />
        <Button
          variant="outline"
          className="min-h-11 flex-none"
          disabled={ocupado || valor.trim().length === 0}
          onClick={() => onPreencher(valor.trim())}
        >
          {t("Preencher")}
        </Button>
      </div>
    </li>
  );
}

function EditorDeSecao({
  secao,
  ocupado,
  onSalvar,
  onRestaurar,
  t,
}: {
  secao: SecaoDocumento;
  ocupado: boolean;
  onSalvar: (texto: string) => void;
  onRestaurar: () => void;
  t: Traduz;
}) {
  const [texto, setTexto] = useState(secao.body);
  const idDaCaixa = `secao-${secao.id}`;
  const mudou = texto.trim() !== secao.body.trim();
  return (
    <div>
      <label htmlFor={idDaCaixa} className={NOME_DO_CAMPO}>
        {secao.title}
      </label>
      <textarea
        id={idDaCaixa}
        className={CAMPO}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        rows={Math.min(12, Math.max(3, Math.ceil(texto.length / 60)))}
      />
      {mudou || secao.editada ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {mudou ? (
            <Button variant="outline" disabled={ocupado || texto.trim().length === 0} onClick={() => onSalvar(texto.trim())}>
              {t("Salvar texto")}
            </Button>
          ) : null}
          {secao.editada ? (
            <Button variant="ghost" disabled={ocupado} onClick={onRestaurar}>
              {t("Voltar ao texto do modelo")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function DocumentoCanvas({
  propostaId,
  podeRevisar = false,
  emRascunho = false,
  versao = 0,
  onModeloConfirmado,
  onDocumentoGravado,
  onDocumento,
}: DocumentoCanvasProps) {
  const t = useT();
  const [doc, setDoc] = useState<Documento | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** O modelo pedido enquanto a pessoa decide se aceita perder os textos que reescreveu. */
  const [trocaPedida, setTrocaPedida] = useState<string | null>(null);
  const aoLer = useRef(onDocumento);
  useEffect(() => {
    aoLer.current = onDocumento;
  });
  const [recarga, setRecarga] = useState(0);
  const [modelosDisponiveis, setModelosDisponiveis] = useState<ModeloDisponivel[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get<ApiSuccess<ModeloDisponivel[]>>("/api/v1/settings/proposal-templates", { signal: controller.signal })
      .then((res) => !controller.signal.aborted && setModelosDisponiveis(res.data))
      .catch(() => {
        /* sem a lista, o seletor cai nos 8 da plataforma — nunca some */
      });
    return () => controller.abort();
  }, []);

  const opcoesDeModelo = opcoesVisiveis(modelosDisponiveis, doc?.modeloSlug ?? doc?.modeloSlugSugerido ?? null, t);

  const [sugestoes, setSugestoes] = useState<Record<string, string>>({});
  const [preenchendo, setPreenchendo] = useState(false);
  const [avisoDeSugestao, setAvisoDeSugestao] = useState<string | null>(null);

  async function preencherComConversa() {
    setPreenchendo(true);
    setAvisoDeSugestao(null);
    try {
      const res = await apiClient.post<
        ApiSuccess<{ disponivel: boolean; motivo: string | null; sugestoes: Array<{ campo: string; rotulo: string; valor: string }> }>
      >(`/api/v1/proposals/${propostaId}/preencher-com-conversa`, {});
      if (!res.data.disponivel) {
        setAvisoDeSugestao(res.data.motivo ?? t("A IA não está disponível agora."));
        return;
      }
      if (res.data.sugestoes.length === 0) {
        setAvisoDeSugestao(t("A conversa não respondeu nenhum dos campos que faltam."));
        return;
      }
      setSugestoes(Object.fromEntries(res.data.sugestoes.map((s) => [s.campo, s.valor])));
    } catch (error) {
      showApiError(error);
    } finally {
      setPreenchendo(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get<ApiSuccess<Documento>>(`/api/v1/proposals/${propostaId}/documento`, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setDoc(res.data);
        aoLer.current?.(res.data.secoes ?? []);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        showApiError(error);
      });
    return () => controller.abort();
  }, [propostaId, versao, recarga]);

  async function executar(acao: () => Promise<unknown>): Promise<boolean> {
    setOcupado(true);
    try {
      await acao();
      setRecarga((n) => n + 1);
      onDocumentoGravado?.();
      return true;
    } catch (error) {
      showApiError(error);
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const confirmarModelo = async (slug: string, descartar = false) => {
    const ok = await executar(() =>
      apiClient.patch(
        `/api/v1/proposals/${propostaId}/modelo`,
        descartar ? { template_slug: slug, descartar_reescritas: true } : { template_slug: slug },
      ),
    );
    if (ok) onModeloConfirmado?.(slug);
  };

  if (!doc) return null;

  const camposFaltando = doc.camposFaltando ?? [];
  // Resposta de rota antiga (sem camposFaltando) ainda conta pelas ocorrências.
  const totalDePendencias = camposFaltando.length > 0 ? camposFaltando.length : (doc.variaveisFaltando ?? []).length;
  const editavel = podeRevisar && emRascunho;
  const sugerido = doc.modeloSlug ? null : doc.modeloSlugSugerido;
  const nomeDoModelo = (slug: string) => opcoesDeModelo.find(([s]) => s === slug)?.[1] ?? slug;

  const trocarModelo = (slug: string) => {
    if (!slug || slug === doc.modeloSlug) return;
    if (doc.modeloSlug && doc.temSecaoEditada) setTrocaPedida(slug);
    else void confirmarModelo(slug);
  };

  return (
    <>
      <Campo
        nome={t("Modelo")}
        para="modelo-da-proposta"
        ajuda={doc.modeloSlug ? null : t("Escolha e confirme o modelo da proposta antes de enviar.")}
      >
        <select
          id="modelo-da-proposta"
          className={CAMPO}
          disabled={ocupado || !editavel}
          value={doc.modeloSlug ?? ""}
          onChange={(e) => trocarModelo(e.target.value)}
        >
          {doc.modeloSlug ? null : <option value="">{t("Escolha um modelo")}</option>}
          {opcoesDeModelo.map(([slug, rotulo]) => (
            <option key={slug} value={slug}>
              {t(rotulo)}
            </option>
          ))}
        </select>
      </Campo>

      {sugerido ? (
        <Recado>
          <p>
            {t("A IA sugeriu o modelo")} <strong>{t(nomeDoModelo(sugerido))}</strong>.
          </p>
          {editavel ? (
            <Button className="w-fit" disabled={ocupado} onClick={() => void confirmarModelo(sugerido)}>
              {t("Usar este modelo")}
            </Button>
          ) : null}
        </Recado>
      ) : null}

      {doc.modeloSlug && emRascunho && totalDePendencias > 0 ? (
        <Recado tom="espera" papel="alert">
          <p>
            {totalDePendencias === 1
              ? t("Falta 1 informação para enviar.")
              : t("Faltam {n} informações para enviar.").replace("{n}", String(totalDePendencias))}
          </p>
          {editavel && camposFaltando.some((c) => c.onde === "briefing") ? (
            <div className="grid gap-1.5">
              <Button variant="outline" className="w-fit" disabled={preenchendo || ocupado} onClick={() => void preencherComConversa()}>
                {preenchendo ? t("Lendo a conversa…") : t("Preencher com a conversa")}
              </Button>
              {avisoDeSugestao ? <span className="text-sm">{avisoDeSugestao}</span> : null}
            </div>
          ) : null}
          {camposFaltando.length > 0 ? (
            <ul className="grid gap-3">
              {camposFaltando.map((c) => (
                <CampoQueFalta
                  key={`${c.caminho}:${sugestoes[c.caminho] ?? ""}`}
                  campo={c}
                  editavel={editavel}
                  ocupado={ocupado}
                  valorInicial={sugestoes[c.caminho]}
                  t={t}
                  onPreencher={(valor) =>
                    executar(() => apiClient.patch(`/api/v1/proposals/${propostaId}/documento`, { campo: c.caminho, valor }))
                  }
                />
              ))}
            </ul>
          ) : null}
        </Recado>
      ) : null}

      {doc.modeloSlug && editavel && (doc.secoes ?? []).length > 0 ? (
        <MaisOpcoes nome={t("Ajustar os textos")} testId="textos-do-documento">
          {doc.secoes.map((s) => (
            <EditorDeSecao
              key={`${s.id}:${s.body}`}
              secao={s}
              ocupado={ocupado}
              t={t}
              onSalvar={(texto) =>
                executar(() => apiClient.patch(`/api/v1/proposals/${propostaId}/documento`, { secaoId: s.id, texto }))
              }
              onRestaurar={() =>
                executar(() => apiClient.patch(`/api/v1/proposals/${propostaId}/documento`, { secaoId: s.id, texto: null }))
              }
            />
          ))}
        </MaisOpcoes>
      ) : null}

      <Dialog open={trocaPedida !== null} onOpenChange={(v) => !v && setTrocaPedida(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Trocar o modelo?")}</DialogTitle>
            <DialogDescription>{t("Os textos que você reescreveu serão perdidos.")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTrocaPedida(null)}>
              {t("Cancelar")}
            </Button>
            <Button
              variant="destructive"
              data-perigo=""
              onClick={() => {
                const slug = trocaPedida!;
                setTrocaPedida(null);
                void confirmarModelo(slug, true);
              }}
            >
              {t("Trocar modelo")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

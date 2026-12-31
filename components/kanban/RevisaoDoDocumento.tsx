"use client";

import { useCallback, useEffect, useState } from "react";

import { CAMPO } from "@/components/tela/Campo";
import { CaixaDaIa } from "@/components/tela/CaixaDaIa";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { Button } from "@/components/ui/button";

/**
 * O que a IA leu num documento enviado, esperando uma pessoa (#3316). Nada é gravado sem o
 * clique, o trecho e o arquivo ficam à vista, e a recusa do servidor (venceu, já foi
 * decidida) permanece na tela: some-la daria a impressão de decidido.
 */

interface Proposta {
  id: string;
  campo: string;
  rotulo: string;
  tipo?: string;
  opcoes?: { value: string; label: string }[];
  valor_atual: unknown;
  valor_proposto: unknown;
  trecho: string | null;
  documento: { id: string; nome: string; url: string } | null;
  expires_at: string;
}

interface Props {
  leadId: string;
  /** Só quem pode editar o card pode decidir; abaixo disso a fila é leitura. */
  podeDecidir: boolean;
  /** O valor que o servidor confirmou, para atualizar só este campo do card. */
  aoDecidir?: (confirmado: CampoConfirmadoDoDocumento) => void;
}

export interface CampoConfirmadoDoDocumento {
  leadId: string;
  campo: string;
  valor: unknown;
}

const SO_O_DIA = /^\d{4}-\d{2}-\d{2}$/;

/** O texto do input de correção: some a representação de máquina, fica o dado. */
function valorEditavel(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (Array.isArray(valor)) return valor.map((v) => String(v)).join(", ");
  if (typeof valor === "boolean") return valor ? "true" : "false";
  return String(valor);
}

export function RevisaoDoDocumento({ leadId, podeDecidir, aoDecidir }: Props) {
  const t = useT();
  const escrever = useDataEscrita();
  /** O valor como se lê: data por extenso, sim ou não, o nome da opção. */
  function ler(p: Proposta, valor: unknown): string {
    if (valor === null || valor === undefined || valor === "") return "";
    if (Array.isArray(valor)) return valor.map((v) => ler(p, v)).join(", ");
    if (typeof valor === "boolean") return valor ? t("Sim") : t("Não");
    if (typeof valor === "number") return valor.toLocaleString();
    const texto = String(valor);
    if (SO_O_DIA.test(texto)) return escrever(diaSemHora(texto));
    return p.opcoes?.find((o) => o.value === texto)?.label ?? texto;
  }
  const [itens, setItens] = useState<Proposta[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [correcao, setCorrecao] = useState<Record<string, string>>({});
  const [corrigindo, setCorrigindo] = useState<string | null>(null);

  /**
   * `preservarErro` existe por causa de um caso concreto: um 409 ("venceu pelo
   * prazo", "já foi decidida") precisa FICAR na tela — é a explicação de por que
   * o clique não valeu. Sem o parâmetro, recarregar a fila logo depois de
   * mostrar a mensagem a apagava, e a pessoa via o botão voltar sem entender
   * nada (foi o que o teste do 409 pegou).
   */
  const carregar = useCallback(async (preservarErro = false) => {
    try {
      const r = await fetch(`/api/v1/leads/${leadId}/field-proposals`, { cache: "no-store" });
      if (!r.ok) throw new Error("falhou");
      const body = (await r.json()) as { data: { propostas: Proposta[] } };
      setItens(body.data.propostas);
      if (!preservarErro) setErro(null);
    } catch {
      // Não esvazia a lista: uma fila que some por falha de rede diz "não há
      // nada pendente", que é mentira.
      setErro(t("Não foi possível carregar os dados do documento agora."));
    }
  }, [leadId, t]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function decidir(id: string, decision: "accept" | "dismiss"): Promise<void> {
    setOcupado(id);
    setErro(null);
    const digitado = correcao[id];
    const proposta = (itens ?? []).find((p) => p.id === id);
    // Só manda `valor` quando a pessoa REALMENTE mudou o texto: reenviar o
    // mesmo valor como "correção" faria o servidor tratar o que a IA leu como
    // decisão humana, e o audit perderia a diferença (`corrigido_pela_pessoa`).
    const valor =
      digitado !== undefined && proposta && digitado !== valorEditavel(proposta.valor_proposto)
        ? digitado
        : undefined;
    try {
      const r = await fetch(`/api/v1/leads/${leadId}/field-proposals/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, ...(valor !== undefined ? { valor } : {}) }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
        // A mensagem do servidor é a que explica o 409 ("venceu pelo prazo",
        // "já foi decidida") — e é exatamente o caso em que a pessoa precisa
        // entender por que o clique não valeu, em vez de tentar de novo.
        setErro(
          body?.error?.message
            ? t(body.error.message)
            : t("Não foi possível registrar a decisão."),
        );
        // A lista recarrega (a proposta vencida já não deve aparecer), mas a
        // frase do servidor fica: é ela que explica o que aconteceu.
        await carregar(true);
        return;
      }
      setCorrecao((atual) => {
        const proximo = { ...atual };
        delete proximo[id];
        return proximo;
      });
      setCorrigindo(null);
      const confirmacao = decision === "accept"
        ? (await r.json()) as { data: { campo: string; valor: unknown } }
        : null;
      await carregar();
      if (confirmacao) aoDecidir?.({ leadId, ...confirmacao.data });
    } catch {
      setErro(t("Não foi possível registrar a decisão."));
    } finally {
      setOcupado(null);
    }
  }

  // Nada pendente e nada errado: a seção não existe.
  if (!erro && (itens === null || itens.length === 0)) return null;

  return (
    <div data-peca="revisao-do-documento" className="grid gap-3">
      {erro && (
        <p role="alert" className="text-error-fg">
          {erro}
        </p>
      )}
      {(itens ?? []).map((p) => {
        const travado = ocupado === p.id;
        const atual = ler(p, p.valor_atual);
        const aberto = corrigindo === p.id;
        return (
          <CaixaDaIa
            key={p.id}
            data-proposta={p.campo}
            titulo={t("A IA leu isto no documento enviado")}
            acoes={
              podeDecidir ? (
                <>
                  <Button size="sm" disabled={travado} onClick={() => void decidir(p.id, "accept")}>
                    {travado ? t("Salvando…") : aberto ? t("Salvar correção") : t("Está certo, salvar")}
                  </Button>
                  {!aberto && (
                    <Button size="sm" variant="outline" disabled={travado} onClick={() => setCorrigindo(p.id)}>
                      {t("Corrigir")}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" disabled={travado} onClick={() => void decidir(p.id, "dismiss")}>
                    {t("Descartar")}
                  </Button>
                </>
              ) : null
            }
          >
            <p className="wrap-anywhere">
              {p.rotulo}: {ler(p, p.valor_proposto)}
            </p>
            {atual && <p className="text-sm text-text-muted wrap-anywhere">{t("Hoje está: {valor}").replace("{valor}", () => atual)}</p>}
            {(p.trecho || p.documento) && (
              <p className="mt-0.5 text-sm text-text-muted wrap-anywhere">
                {p.trecho ? <q>{p.trecho}</q> : null}{" "}
                {p.documento && (
                  <a href={p.documento.url} target="_blank" rel="noreferrer" className="font-semibold text-cta-forte underline underline-offset-4">
                    {t("Abrir {arquivo}").replace("{arquivo}", () => p.documento!.nome)}
                  </a>
                )}
              </p>
            )}
            {aberto && (
              <input
                autoFocus
                aria-label={`${t("Corrigir")} ${p.rotulo}`}
                value={correcao[p.id] ?? valorEditavel(p.valor_proposto)}
                onChange={(e) => setCorrecao((a) => ({ ...a, [p.id]: e.target.value }))}
                disabled={travado}
                className={`${CAMPO} mt-2 max-w-[420px]`}
              />
            )}
          </CaixaDaIa>
        );
      })}
    </div>
  );
}

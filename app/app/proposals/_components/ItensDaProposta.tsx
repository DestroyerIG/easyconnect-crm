"use client";

import { useEffect, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CampoDeDinheiro, valorParaDigitar } from "@/components/kanban/CampoDeDinheiro";
import { CAMPO, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { parseReaisToCents } from "@/lib/money";
import { cn } from "@/lib/utils";

import { itemEmBranco, type ItemEditavel } from "./itens";
import { dinheiro } from "./situacao";

interface Produto {
  id: string;
  codigo: string;
  nome: string;
  preco_cents: number;
  moeda: string;
  custo_cents?: number | null;
}

/** Guarda o texto digitado ("1.290,0") e entrega centavos. Muda sozinho quando o valor vem de fora. */
function CampoDePreco({
  id,
  rotulo,
  valor,
  moeda,
  vazio,
  desligado,
  aoMudar,
}: {
  id: string;
  rotulo: string;
  valor: number | null;
  moeda: string;
  vazio: string;
  desligado?: boolean;
  aoMudar: (cents: number | null) => void;
}) {
  const [texto, setTexto] = useState(() => valorParaDigitar(valor, moeda));
  const lido = texto.trim() === "" ? null : parseReaisToCents(texto, moeda);
  const [visto, setVisto] = useState(valor);
  if (valor !== visto) {
    setVisto(valor);
    if (valor !== lido) setTexto(valorParaDigitar(valor, moeda));
  }
  return (
    <CampoDeDinheiro
      id={id}
      aria-label={rotulo}
      moeda={moeda}
      value={texto}
      placeholder={vazio}
      disabled={desligado}
      aria-invalid={texto.trim() !== "" && lido === null}
      onChange={(e) => {
        setTexto(e.target.value);
        aoMudar(e.target.value.trim() === "" ? null : parseReaisToCents(e.target.value, moeda));
      }}
    />
  );
}

/** Os itens da proposta: o que é, quanto custa e, se precisar, quantidade e desconto. */
export function ItensDaProposta({
  itens,
  moeda,
  desligado,
  aoMudar,
}: {
  itens: readonly ItemEditavel[];
  moeda: string;
  desligado?: boolean;
  aoMudar: (mudar: (itens: ItemEditavel[]) => ItemEditavel[]) => void;
}) {
  const t = useT();
  const [busca, setBusca] = useState("");
  const [produtos, setProdutos] = useState<Produto[] | null>(null);
  const termo = busca.trim();

  useEffect(() => {
    if (!termo) return;
    const controller = new AbortController();
    const espera = setTimeout(() => {
      apiClient
        .get<ApiSuccess<Produto[]>>(`/api/v1/products?busca=${encodeURIComponent(termo)}`, { signal: controller.signal })
        .then((res) => !controller.signal.aborted && setProdutos(res.data))
        .catch((erro: unknown) => !controller.signal.aborted && showApiError(erro));
    }, 250);
    return () => {
      clearTimeout(espera);
      controller.abort();
    };
  }, [termo]);

  const mudarItem = (i: number, patch: Partial<ItemEditavel>) =>
    aoMudar((atuais) => atuais.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  function acrescentar(p: Produto) {
    aoMudar((atuais) => [
      // A linha em branco que esperava ser preenchida dá lugar ao produto.
      ...atuais.filter((it) => it.descricao.trim() !== "" || it.preco_unitario_cents !== null),
      {
        ...itemEmBranco(atuais),
        product_id: p.id,
        descricao: p.nome,
        preco_unitario_cents: p.preco_cents,
        // Produto em outra moeda é recusado ao salvar (D11); aqui, custo desconhecido.
        custo_catalogo_cents: p.moeda === moeda ? (p.custo_cents ?? null) : null,
        custo_catalogo_outra_moeda: p.moeda !== moeda,
      },
    ]);
    setBusca("");
    setProdutos(null);
  }

  return (
    <div className="grid gap-4">
      {itens.map((it, i) => {
        const nome = itens.length > 1 ? t("Item {n}").replace("{n}", String(i + 1)) : t("Item");
        const de = (campo: string) => (itens.length > 1 ? `${campo}, ${nome}` : campo);
        return (
          <div key={it.id ?? it.position} data-testid="item-da-proposta" className="grid gap-4 border-b border-border pb-4 last:border-b-0 last:pb-0">
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={`item-${i}`} className={NOME_DO_CAMPO}>
                  {nome}
                </label>
                {!desligado && (
                  <button
                    type="button"
                    aria-label={t("Tirar {item}").replace("{item}", () => it.descricao.trim() || nome)}
                    onClick={() => aoMudar((atuais) => atuais.filter((_, j) => j !== i))}
                    className="rounded-sm text-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11 max-md:px-2"
                  >
                    {t("Tirar")}
                  </button>
                )}
              </div>
              <input
                id={`item-${i}`}
                className={CAMPO}
                value={it.descricao}
                maxLength={500}
                disabled={desligado}
                placeholder={t("Ex.: Avaliação com a especialista")}
                onChange={(e) => mudarItem(i, { descricao: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.4fr_.8fr_1fr]">
              <div className="max-md:col-span-2">
                <label htmlFor={`preco-${i}`} className={NOME_DO_CAMPO}>
                  {t("Valor")}
                </label>
                <CampoDePreco
                  id={`preco-${i}`}
                  rotulo={de(t("Valor"))}
                  valor={it.preco_unitario_cents}
                  moeda={moeda}
                  vazio={t("A definir")}
                  desligado={desligado || it.product_id !== null}
                  aoMudar={(cents) => mudarItem(i, { preco_unitario_cents: cents })}
                />
              </div>
              <div>
                <label htmlFor={`quantidade-${i}`} className={NOME_DO_CAMPO}>
                  {t("Quantidade")}
                </label>
                <input
                  id={`quantidade-${i}`}
                  aria-label={de(t("Quantidade"))}
                  type="number"
                  min="0"
                  step="any"
                  className={CAMPO}
                  value={it.quantidade}
                  disabled={desligado}
                  onChange={(e) => mudarItem(i, { quantidade: Number(e.target.value) || 0 })}
                />
              </div>
              <div>
                <label htmlFor={`desconto-${i}`} className={NOME_DO_CAMPO}>
                  {t("Desconto")}
                </label>
                <CampoDePreco
                  id={`desconto-${i}`}
                  rotulo={de(t("Desconto"))}
                  valor={it.desconto_cents === 0 ? null : it.desconto_cents}
                  moeda={moeda}
                  vazio={t("Sem desconto")}
                  desligado={desligado}
                  aoMudar={(cents) => mudarItem(i, { desconto_cents: cents ?? 0 })}
                />
              </div>
            </div>
          </div>
        );
      })}

      {!desligado && (
        <div className="grid gap-3 md:grid-cols-[auto_1fr] md:items-start">
          <Button type="button" variant="outline" onClick={() => aoMudar((atuais) => [...atuais, itemEmBranco(atuais)])}>
            {t("Acrescentar item")}
          </Button>
          <div className="relative min-w-0">
            <input
              type="search"
              className={cn(CAMPO, "md:min-h-[42px]")}
              aria-label={t("Buscar produto no catálogo")}
              placeholder={t("Ou busque no catálogo")}
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setProdutos(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            />
            {termo && produtos ? (
              <div className="quina-p absolute inset-x-0 z-10 mt-1 max-h-72 overflow-y-auto border border-border bg-surface shadow-lg">
                {produtos.length === 0 ? (
                  <p role="status" className="px-3 py-3 text-text-muted">
                    {t("Nenhum produto encontrado.")}
                  </p>
                ) : (
                  produtos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => acrescentar(p)}
                      className="flex min-h-[52px] w-full items-baseline justify-between gap-3 border-b border-border px-3 py-2.5 text-left last:border-b-0 hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset"
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold wrap-anywhere">{p.nome}</span>
                        <span className="block text-sm text-text-muted">{p.codigo}</span>
                      </span>
                      <span className="flex-none font-semibold tabular-nums">{dinheiro(p.preco_cents, p.moeda)}</span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

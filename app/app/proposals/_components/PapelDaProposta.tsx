"use client";

import type { ReactNode } from "react";

import { useAuthOpcional } from "@/hooks/auth/AuthProvider";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { linhasDoTexto } from "@/lib/propostas/documento/markdown-simples";

import { subtotalDoItem, totalDosItens, type ItemEditavel } from "./itens";
import { dinheiro } from "./situacao";

export interface SecaoDoPapel {
  id: string;
  title: string;
  body: string;
}

/** O texto com o mesmo markdown simples que o PDF entende. */
function Texto({ texto }: { texto: string }) {
  return linhasDoTexto(texto).map((linha, i) => {
    const trechos = linha.trechos.map((p, j) => (
      <span key={j} className={`${p.negrito ? "font-semibold" : ""} ${p.italico ? "italic" : ""}`}>
        {p.texto}
      </span>
    ));
    if (linha.tipo === "item") {
      return (
        <p key={i} className="flex gap-2 pl-1">
          <span aria-hidden>{linha.marcador}</span>
          <span className="min-w-0">{trechos}</span>
        </p>
      );
    }
    return (
      <p key={i} className="min-h-[0.75em]">
        {trechos}
      </p>
    );
  });
}

function Parte({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mt-[22px]">
      <h3 className="mb-1 font-display text-[20px] leading-tight font-semibold">{titulo}</h3>
      {children}
    </section>
  );
}

/**
 * A proposta desenhada na tela da equipe, na ordem do PDF: os textos do modelo, os itens
 * com o total e as condições. O PDF que o cliente recebe continua saindo do servidor
 * ("Ver como o cliente recebe"). O papel é claro nos dois temas, como o documento.
 */
export function PapelDaProposta({
  titulo,
  cliente,
  numero,
  validade,
  itens,
  moeda,
  condicoes,
  secoes = [],
}: {
  titulo: string;
  cliente: string | null;
  numero: string | null;
  validade: string | null;
  itens: readonly ItemEditavel[];
  moeda: string;
  condicoes: string | null;
  secoes?: readonly SecaoDoPapel[];
}) {
  const t = useT();
  const dataEscrita = useDataEscrita();
  const marca = useAuthOpcional()?.activeOrg?.marca;

  const nomeDaProposta = titulo.trim() || t("Proposta");
  const jaDizQuem = cliente && nomeDaProposta.toLowerCase().includes(cliente.toLowerCase());
  const cabeca =
    cliente && !jaDizQuem
      ? t("{proposta} para {cliente}").replace("{proposta}", () => nomeDaProposta).replace("{cliente}", () => cliente)
      : nomeDaProposta;
  const dia = validade ? dataEscrita(diaSemHora(validade)) : null;
  const linhaDoNumero = numero
    ? dia
      ? t("Proposta nº {n}, válida até {dia}.").replace("{n}", numero).replace("{dia}", dia)
      : t("Proposta nº {n}.").replace("{n}", numero)
    : dia
      ? t("Válida até {dia}. O número sai no envio.").replace("{dia}", dia)
      : t("O número sai no envio.");

  // A tabela mora depois do investimento, como no PDF; sem essa parte, depois dos textos.
  const corte = secoes.findIndex((s) => s.id === "investment");
  const antes = corte >= 0 ? secoes.slice(0, corte + 1) : secoes;
  const depois = corte >= 0 ? secoes.slice(corte + 1) : [];
  const comNome = itens.filter((it) => it.descricao.trim() !== "" || it.preco_unitario_cents !== null);
  const total = totalDosItens(comNome);
  const parte = (s: SecaoDoPapel) => (
    <Parte key={s.id} titulo={s.title}>
      <Texto texto={s.body} />
    </Parte>
  );

  return (
    <article
      data-theme="light"
      data-testid="papel-da-proposta"
      aria-label={t("Documento da proposta")}
      className="max-w-[760px] min-w-0 rounded-[3px] border border-border bg-white px-[18px] py-6 text-text shadow-[0_2px_4px_rgba(7,26,120,.06),0_30px_60px_-34px_rgba(7,26,120,.45)] wrap-anywhere md:px-12 md:py-11"
    >
      {marca?.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- logo de quem hospeda; next/image exigiria allowlist
        <img src={marca.logoUrl} alt={marca.nome ?? ""} className="mb-7 h-[26px] w-auto max-w-[200px] object-contain" />
      ) : marca?.nome ? (
        <p className="mb-7 font-display text-lg font-semibold">{marca.nome}</p>
      ) : null}
      <h2 className="mb-2.5 font-display text-[30px] leading-[1.12] font-semibold text-balance md:text-[32px]">{cabeca}</h2>
      <p>{linhaDoNumero}</p>

      {antes.map(parte)}

      {comNome.length > 0 && (
        <Parte titulo={t("O que está incluído")}>
          <table className="w-full border-collapse">
            <thead className="max-md:sr-only">
              <tr className="border-b border-border font-display text-[14.5px] text-text-muted">
                <th scope="col" className="px-[18px] py-3 text-left font-semibold">
                  {t("Item")}
                </th>
                <th scope="col" className="px-[18px] py-3 text-right font-semibold">
                  {t("Valor")}
                </th>
              </tr>
            </thead>
            <tbody>
              {comNome.map((it, i) => {
                const subtotal = subtotalDoItem(it);
                return (
                  <tr key={it.id ?? i} className="border-b border-border/70 last:border-b-0">
                    <td className="py-3.5 pr-3 md:px-[18px]">
                      {it.descricao.trim() || t("Item sem descrição")}
                      {it.quantidade !== 1 ? <span className="text-text-muted"> x{it.quantidade}</span> : null}
                    </td>
                    <td className="py-3.5 text-right font-display text-[17px] font-semibold whitespace-nowrap tabular-nums md:px-[18px]">
                      {subtotal === null ? t("A definir") : dinheiro(subtotal, moeda)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3.5 text-right font-display text-[34px] leading-tight font-semibold tabular-nums" data-testid="total-da-proposta">
            <span className="sr-only">{t("Total")} </span>
            {total === null ? t("A definir") : dinheiro(total, moeda)}
          </p>
        </Parte>
      )}

      {depois.map(parte)}

      {condicoes?.trim() ? (
        <Parte titulo={t("Condições")}>
          <Texto texto={condicoes} />
        </Parte>
      ) : null}
    </article>
  );
}

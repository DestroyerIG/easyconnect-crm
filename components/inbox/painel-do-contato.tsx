"use client";

/**
 * A FICHA AO LADO DA CONVERSA, em três partes: o negócio, o cliente e o que vem a
 * seguir. Dentro de cada parte os blocos seguem a ORDEM e a visibilidade que a
 * pessoa escolheu ("Escolher o que aparece aqui", #3008).
 *
 * Este componente NÃO conhece o conteúdo de bloco nenhum: recebe os blocos já
 * montados. As partes ficam todas montadas e só uma à vista, para um rascunho
 * aberto numa delas não se perder ao olhar a outra.
 */

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { useT } from "@/hooks/i18n/useT";
import type { IdModuloDaLateral, ModuloDaLateral } from "@/lib/inbox/modulos-da-lateral";
import { cn } from "@/lib/utils";

import { SecoesDoPainelProvider } from "./SecaoDoPainel";

export type ParteDaFicha = "negocio" | "cliente" | "seguir";

/** Em que parte mora cada bloco. Bloco novo sem parte não compila. */
const PARTE_DO_MODULO: Record<IdModuloDaLateral, ParteDaFicha> = {
  leads: "negocio",
  demandas: "negocio",
  "tags-do-lead": "negocio",
  checklist: "negocio",
  acervo: "negocio",
  contato: "cliente",
  carteira: "cliente",
  tags: "cliente",
  memoria: "cliente",
  anotacoes: "cliente",
  anuncio: "cliente",
  roteiros: "cliente",
  "perfil-enriquecido": "cliente",
  compras: "cliente",
  pedidos: "cliente",
  atividade: "cliente",
  ofertas: "cliente",
  agenda: "seguir",
  tarefas: "seguir",
  followup: "seguir",
  hospedagem: "seguir",
};

const PARTES: ReadonlyArray<{ id: ParteDaFicha; rotulo: string }> = [
  { id: "negocio", rotulo: "Negócio" },
  { id: "cliente", rotulo: "Cliente" },
  { id: "seguir", rotulo: "A seguir" },
];

interface Props {
  /** O que abre a parte do cliente: nome, cidade e etiquetas. */
  topo: ReactNode;
  /** Avisos que convivem com o conteúdo (ex.: leitura desatualizada). */
  aviso?: ReactNode;
  /** Ordem e visibilidade escolhidas pela pessoa (#3008). */
  modulos: readonly ModuloDaLateral[];
  /** O bloco já montado de cada módulo. */
  conteudo: Record<IdModuloDaLateral, ReactNode>;
  /** Módulos desenhados dentro de outra seção: a pilha não os repete. */
  embutidos?: readonly IdModuloDaLateral[];
  /** O botão de recolher, na linha das partes. */
  recolher?: ReactNode;
  /** O fim de "A seguir": mensagens agendadas. */
  fimDeSeguir?: ReactNode;
  /** O fim da ficha: escolher o que aparece. */
  rodape?: ReactNode;
}

export function PainelDoContato({
  topo,
  aviso,
  modulos,
  conteudo,
  embutidos = [],
  recolher,
  fimDeSeguir,
  rodape,
}: Props) {
  const t = useT();
  const base = useId();
  const [parte, setParte] = useState<ParteDaFicha>("negocio");
  const visiveis = modulos.filter((modulo) => modulo.visivel && !embutidos.includes(modulo.id));

  function andar(e: KeyboardEvent<HTMLDivElement>) {
    const passo = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const i = PARTES.findIndex((p) => p.id === parte);
    const proxima = PARTES[(i + passo + PARTES.length) % PARTES.length]!.id;
    setParte(proxima);
    document.getElementById(`${base}-${proxima}-aba`)?.focus();
  }

  return (
    <SecoesDoPainelProvider>
      <div className="sticky top-0 z-[1] flex items-end gap-1 bg-inherit px-3 pt-4 max-md:static">
        <div
          role="tablist"
          aria-label={t("Partes da ficha")}
          onKeyDown={andar}
          className="flex min-w-0 flex-1 border-b border-border"
        >
          {PARTES.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              id={`${base}-${p.id}-aba`}
              aria-controls={`${base}-${p.id}`}
              aria-selected={parte === p.id}
              tabIndex={parte === p.id ? 0 : -1}
              onClick={() => setParte(p.id)}
              className={cn(
                "-mb-px min-h-12 border-b-[3px] px-2.5 text-[15px] whitespace-nowrap",
                parte === p.id
                  ? "border-accent font-semibold text-cta-forte"
                  : "border-transparent text-text-muted hover:text-text",
              )}
            >
              {t(p.rotulo)}
            </button>
          ))}
        </div>
        {recolher}
      </div>
      {aviso}
      {PARTES.map((p) => (
        <div
          key={p.id}
          role="tabpanel"
          id={`${base}-${p.id}`}
          aria-labelledby={`${base}-${p.id}-aba`}
          data-parte={p.id}
          hidden={parte !== p.id}
          className="pt-3"
        >
          {p.id === "cliente" && <div data-testid="inbox-topo-do-contato">{topo}</div>}
          {visiveis
            .filter((modulo) => PARTE_DO_MODULO[modulo.id] === p.id)
            .map((modulo) => (
              <div key={modulo.id} data-modulo={modulo.id} className="contents">
                {conteudo[modulo.id]}
              </div>
            ))}
          {p.id === "seguir" && fimDeSeguir}
        </div>
      ))}
      {rodape}
    </SecoesDoPainelProvider>
  );
}

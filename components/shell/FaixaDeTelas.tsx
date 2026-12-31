"use client";

import { useEffect, useRef } from "react";

import { LinkDoItem } from "@/components/shell/MenuDoTopo";
import { useAreasDoMenu } from "@/components/shell/useAreasDoMenu";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { useT } from "@/hooks/i18n/useT";

import { ALVO_DAS_ACOES_DO_TOPO } from "./AcoesDoTopo";

/**
 * AS TELAS DA ÁREA, NO CELULAR: a mesma faixa do computador, rolando de lado. Em
 * Ajustes e na tela "Mais" ela não aparece (as duas já são uma lista de telas), a
 * não ser que a tela aberta traga botões próprios (`AcoesDoTopo`), que ficam aqui
 * à direita. `--altura-do-topo` (app/globals.css) sabe se a faixa está presente.
 */
export function FaixaDeTelas() {
  const t = useT();
  const intencao = usePrefetchPorIntencao();
  const { area, aqui } = useAreasDoMenu();
  const itens = !area || area.id === "ajustes" ? [] : area.items;
  const lista = useRef<HTMLUListElement>(null);

  // A tela aberta fica à vista, no meio da faixa.
  useEffect(() => {
    const ul = lista.current;
    const atual = ul?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!ul || !atual) return;
    const c = ul.getBoundingClientRect();
    const a = atual.getBoundingClientRect();
    ul.scrollLeft += a.left + a.width / 2 - (c.left + c.width / 2);
  }, [aqui.href, itens.length]);

  return (
    <div
      data-casca="faixa-de-telas"
      data-vazia={itens.length === 0 ? "" : undefined}
      className="sticky top-[calc(var(--faixas-de-cima,0px)+3.5rem)] z-20 flex h-12 items-stretch border-b border-border bg-surface lg:hidden"
    >
      {itens.length > 0 && area ? (
        <nav aria-label={t(area.label)} className="flex min-w-0 flex-1">
          <ul ref={lista} className="flex min-w-0 flex-1 items-stretch overflow-x-auto px-2 [scrollbar-width:none]">
            {itens.map((item) => (
              <li key={`${item.href}-${item.label}`} className="flex shrink-0">
                <LinkDoItem
                  item={item}
                  ativo={aqui.href === item.href}
                  intencao={intencao}
                  className="relative flex items-center gap-1.5 px-3 text-[15px] font-medium whitespace-nowrap text-text-muted no-underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset aria-[current=page]:font-semibold aria-[current=page]:text-cta-forte aria-[current=page]:shadow-[inset_0_-3px_0_var(--color-cta-forte)]"
                />
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <div
        id={ALVO_DAS_ACOES_DO_TOPO}
        data-acoes-da-tela=""
        className="ml-auto flex shrink-0 items-center pr-1 empty:hidden"
      />
    </div>
  );
}

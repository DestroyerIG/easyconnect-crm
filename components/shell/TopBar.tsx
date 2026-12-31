"use client";
import Link from "next/link";

import { useT } from "@/hooks/i18n/useT";
import { useTelaLarga } from "@/lib/ui/tela-larga";

import { AlertsBell } from "./AlertsBell";
import { AvisoDePropostaEmDestaque } from "./AvisoDePropostaEmDestaque";
import { ALVO_DA_BARRA_DA_SUBTELA } from "./BarraDaSubtela";
import { FaixaDeTelas } from "./FaixaDeTelas";
import { MarcaDoTopo } from "./MarcaDoTopo";
import { PerguntarAoVix } from "./PerguntarAoVix";
import { SearchTrigger } from "./SearchTrigger";

/**
 * O TOPO DO CELULAR: a marca, o assistente e o sino; embaixo, a faixa com as telas
 * da área (`FaixaDeTelas`). O título da tela fica na própria tela. Some de `lg` para
 * cima, onde o `MenuDoTopo` assume.
 *
 * Organização, conta, idioma, tema e a busca geral estão na tela "Mais"; aqui a busca
 * só escuta o Ctrl K de quem usa uma janela estreita no computador.
 */
export function TopBar() {
  const t = useT();
  // Controles montados UMA vez: no computador eles moram no `MenuDoTopo`.
  const comControles = useTelaLarga() === false;
  return (
    <>
      <header
        className="folha-topo sticky top-[var(--faixas-de-cima,0px)] z-20 flex h-14 items-center gap-2 bg-linear-to-r from-accent-900 to-accent-800 pr-2 pl-3.5 text-white lg:hidden dark:from-[color-mix(in_srgb,var(--color-accent-950)_72%,#000)] dark:to-accent-950"
        data-casca="topo"
      >
        {/* A barra da sub-tela (`BarraDaSubtela`) entra aqui e, com ela, o resto
            do cabeçalho some (regra em `app/globals.css`). */}
        <div className="contents" data-barra-da-subtela="" id={ALVO_DA_BARRA_DA_SUBTELA} />
        <Link
          href="/app"
          prefetch={false}
          aria-label={t("Ir para a tela inicial")}
          className="flex h-11 min-w-0 items-center text-white no-underline"
        >
          <MarcaDoTopo className="max-h-6" />
        </Link>
        <div className="ml-auto flex shrink-0 items-center" data-testid="controles-do-topo">
          {comControles ? (
            <>
              <SearchTrigger lugar="oculto" />
              <PerguntarAoVix />
              <AlertsBell lugar="barra" />
            </>
          ) : null}
        </div>
      </header>
      {comControles ? <FaixaDeTelas /> : null}
      <AvisoDePropostaEmDestaque />
    </>
  );
}

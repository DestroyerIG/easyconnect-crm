"use client";

import { abrirOVix, useVixPresente } from "@/components/assistente/presenca";
import { useT } from "@/hooks/i18n/useT";
import { OrbeDoVix } from "@/components/shell/AcoesDoTopo";

/**
 * "Perguntar ao Vix". É a MESMA ação da entrada "Perguntar ao assistente" da
 * paleta (Ctrl K): `abrirOVix()`, que dispara o evento que o `PainelDoVix`
 * escuta. Só aparece com o painel montado nesta tela (`useVixPresente`): sem Vix
 * (plano, papel, desligado), não há botão.
 *
 * Fica na barra do topo, no computador e no celular.
 */
export function PerguntarAoVix() {
  const t = useT();
  const presente = useVixPresente();
  if (!presente) return null;
  return (
    <button
      type="button"
      onClick={() => abrirOVix()}
      title={t("Perguntar ao Vix")}
      aria-label={t("Perguntar ao Vix")}
      data-testid="menu-perguntar-ao-vix"
      className="group relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-lg:size-11"
    >
      <span className="grid size-[31px] place-items-center rounded-full bg-linear-to-br from-[#7be7ff] to-[#38bdfb] text-accent-900 transition-[filter] group-hover:brightness-110">
        <OrbeDoVix className="scale-[.82]" />
      </span>
    </button>
  );
}

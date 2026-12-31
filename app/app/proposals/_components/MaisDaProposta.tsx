"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { BOTAO_MAIS } from "@/components/tela/TopoDaTela";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { CONFIGURAR_DA_AREA, itensVisiveis } from "@/lib/navigation/areas";
import { DotsThree } from "@/lib/ui/icons";

/**
 * O "…" do topo das telas de Propostas: as ações da tela (`children`) e, no fim,
 * as configurações da área que a pessoa alcança. Sem nada dentro, não aparece.
 */
export function MaisDaProposta({ rotulo, children }: { rotulo: string; children?: ReactNode }) {
  const t = useT();
  const { visiveis, doCatalogo } = useDestinosVisiveis();
  const itens = itensVisiveis(CONFIGURAR_DA_AREA.propostas.itens, visiveis, doCatalogo);
  const nomes: Record<string, string> = {
    modelos: t("Modelos de proposta"),
    propostas: t("Configurar propostas"),
    financeiro: t("Financeiro"),
  };
  if (itens.length === 0 && !children) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-so-icone className={BOTAO_MAIS} aria-label={rotulo} data-testid="configurar-propostas">
          <DotsThree size={22} weight="bold" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[250px]">
        {children}
        {itens.map((item) => (
          <DropdownMenuItem key={item.slug} asChild className="min-h-11">
            <Link href={item.href} data-configurar-da-area={`propostas/${item.slug}`}>
              {nomes[item.slug] ?? t(item.label)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

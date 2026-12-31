"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { hrefDaPaginaDoNegocio } from "@/lib/leads/pagina-do-negocio";

/** Leva à página do negócio, guardando a tela de origem (com o filtro) para o voltar. */
export function useAbrirNegocio() {
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams()?.toString() ?? "";
  return useCallback(
    (leadId: string) => router.push(hrefDaPaginaDoNegocio(leadId, pathname ?? "", busca)),
    [router, pathname, busca],
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";

/** Onde a escolha mora. Constante exportada para o teste não repetir o literal. */
export const CHAVE_DA_DENSIDADE = "quadro:densidade";

export type DensidadeDoQuadro = "simples" | "detalhada";

/**
 * Quanto cada cartão do quadro mostra, guardado no NAVEGADOR: é preferência de quem
 * olha, não configuração da organização.
 *
 * Nasce sempre "simples", mesmo com "detalhada" gravada: o primeiro render é o do
 * servidor, onde `localStorage` não existe, e ler no inicializador quebraria a
 * hidratação. O valor gravado entra num efeito, um render depois.
 */
export function useDensidadeDoQuadro(): {
  densidade: DensidadeDoQuadro;
  detalhada: boolean;
  alternar: () => void;
} {
  const [densidade, setDensidade] = useState<DensidadeDoQuadro>("simples");

  useEffect(() => {
    try {
      if (window.localStorage.getItem(CHAVE_DA_DENSIDADE) === "detalhada") setDensidade("detalhada");
    } catch {
      // `localStorage` bloqueado: a preferência não é essencial, o cartão fica simples.
    }
  }, []);

  const alternar = useCallback(() => {
    setDensidade((atual) => {
      const proxima: DensidadeDoQuadro = atual === "detalhada" ? "simples" : "detalhada";
      try {
        window.localStorage.setItem(CHAVE_DA_DENSIDADE, proxima);
      } catch {
        // idem: gravar é o ideal, não o requisito.
      }
      return proxima;
    });
  }, []);

  return { densidade, detalhada: densidade === "detalhada", alternar };
}

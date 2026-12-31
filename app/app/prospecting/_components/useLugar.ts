"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { enderecoDaProspeccao, type Lugar } from "./regras";

function lerLugar(busca: string): Lugar {
  const p = new URLSearchParams(busca);
  return { campanha: p.get("campanha"), passo: p.get("passo"), empresa: p.get("empresa") };
}

/**
 * Onde a pessoa está, guardado no endereço (`?campanha=&passo=&empresa=`): voltar e
 * recarregar funcionam. Mudar de passo não vai ao servidor, então o que foi digitado
 * na campanha em preparo não se perde. `aoSair` roda quando a mudança veio de fora
 * (um link ou o voltar do navegador).
 */
export function useLugar(aoSair: () => void) {
  const params = useSearchParams();
  const doEndereco = params?.toString();
  const [busca, setBusca] = useState(doEndereco ?? "");
  const atual = useRef(busca);
  const sair = useRef(aoSair);
  useEffect(() => {
    sair.current = aoSair;
  }, [aoSair]);

  const receber = useCallback((nova: string) => {
    if (nova === atual.current) return;
    atual.current = nova;
    setBusca(nova);
    sair.current();
  }, []);
  useEffect(() => {
    receber(doEndereco ?? window.location.search.slice(1));
  }, [doEndereco, receber]);
  useEffect(() => {
    const ouvir = () => receber(window.location.search.slice(1));
    window.addEventListener("popstate", ouvir);
    return () => window.removeEventListener("popstate", ouvir);
  }, [receber]);

  const ir = useCallback((lugar: Partial<Lugar>) => {
    const endereco = enderecoDaProspeccao(lugar);
    const nova = endereco.split("?")[1] ?? "";
    if (nova !== atual.current) {
      atual.current = nova;
      window.history.pushState(null, "", endereco);
      setBusca(nova);
    }
    window.scrollTo?.({ top: 0 });
  }, []);

  return { lugar: lerLugar(busca), ir };
}

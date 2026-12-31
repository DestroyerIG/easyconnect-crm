"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Uma lista paginada pela API (`page`, `limit`, `order_by`, `order_dir`, `search`):
 * espera a pessoa parar de digitar, ignora resposta velha e volta para a última
 * página quando a atual deixou de existir.
 */
export function useListaPaginada<L>({
  rota,
  ordemInicial,
  extras = {},
  ler,
}: {
  rota: string;
  /** `coluna:direcao`, como em "updated_at:desc". */
  ordemInicial: string;
  /** Parâmetros a mais. Vazio não vai. */
  extras?: Record<string, string>;
  /** Onde estão as linhas, quando a resposta traz mais coisa junto (veja `dados`). */
  ler?: (data: unknown) => L[];
}) {
  const [dados, setDados] = useState<unknown>(null);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState(false);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const [ordem, setOrdem] = useState(ordemInicial);
  const [digitado, setDigitado] = useState("");
  const [busca, setBusca] = useState("");
  const sequencia = useRef(0);

  useEffect(() => {
    if (digitado === busca) return;
    const timer = setTimeout(() => {
      setPagina(1);
      setBusca(digitado);
    }, 250);
    return () => clearTimeout(timer);
  }, [digitado, busca]);

  const filtros = new URLSearchParams(Object.entries(extras).filter(([, v]) => v !== "")).toString();

  const recarregar = useCallback(async () => {
    const id = ++sequencia.current;
    await Promise.resolve();
    if (id !== sequencia.current) return;
    setCarregando(true);
    setFalhou(false);
    const [order_by, order_dir] = ordem.split(":") as [string, string];
    const qs = new URLSearchParams(filtros);
    for (const [k, v] of Object.entries({ page: String(pagina), limit: String(tamanho), order_by, order_dir })) qs.set(k, v);
    if (busca) qs.set("search", busca);
    try {
      const res = await fetch(`${rota}?${qs.toString()}`);
      if (!res.ok) throw new Error(String(res.status));
      const json = await res.json();
      if (id !== sequencia.current) return;
      const n = Number(json.meta?.total ?? 0);
      const ultima = Math.max(1, Math.ceil(n / tamanho));
      if (pagina > ultima) {
        setPagina(ultima);
        return;
      }
      setTotal(n);
      setDados(json.data ?? null);
    } catch {
      if (id === sequencia.current) setFalhou(true);
    } finally {
      if (id === sequencia.current) setCarregando(false);
    }
  }, [rota, filtros, busca, pagina, tamanho, ordem]);

  useEffect(() => {
    void Promise.resolve().then(recarregar);
    return () => {
      sequencia.current += 1;
    };
  }, [recarregar]);

  return {
    linhas: ler ? ler(dados) : Array.isArray(dados) ? (dados as L[]) : [],
    /** O `data` da última resposta, inteiro. */
    dados,
    carregando,
    falhou,
    total,
    busca,
    digitado,
    setDigitado,
    ordem,
    setOrdem: (nova: string) => {
      setOrdem(nova);
      setPagina(1);
    },
    /** Chame ao trocar um filtro de `extras`. */
    irParaAPrimeira: () => setPagina(1),
    recarregar,
    paginacao: {
      pagina,
      totalDePaginas: Math.max(1, Math.ceil(total / tamanho)),
      total,
      tamanho,
      onPagina: setPagina,
      onTamanho: (n: number) => {
        setTamanho(n);
        setPagina(1);
      },
      carregando,
    },
  };
}

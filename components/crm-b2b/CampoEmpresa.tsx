"use client";

import { useEffect, useState } from "react";

import { CAMPO, Campo } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { nomeDaEmpresa } from "@/lib/kanban/empresa-no-card";

export interface EmpresaEscolhida {
  id: string;
  nome: string;
}

/** Escolher uma empresa buscando ali mesmo, sem janela por cima da janela (issue #3198). */
export function CampoEmpresa({
  id,
  valor,
  onChange,
}: {
  id: string;
  valor: EmpresaEscolhida | null;
  onChange: (v: EmpresaEscolhida | null) => void;
}) {
  const t = useT();
  const [busca, setBusca] = useState("");
  const [opcoes, setOpcoes] = useState<EmpresaEscolhida[]>([]);

  useEffect(() => {
    if (valor || !busca.trim()) {
      setOpcoes([]);
      return;
    }
    let cancelado = false;
    const timer = setTimeout(() => {
      void fetch(`/api/v1/companies?limit=5&search=${encodeURIComponent(busca.trim())}`)
        .then((res) => res.json())
        .then((json) => {
          if (cancelado) return;
          const linhas: { id: string; trade_name: string | null; legal_name: string | null }[] = Array.isArray(json?.data)
            ? json.data
            : [];
          setOpcoes(linhas.map((l) => ({ id: l.id, nome: nomeDaEmpresa(l) ?? l.id })));
        })
        .catch(() => {
          if (!cancelado) setOpcoes([]);
        });
    }, 250);
    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [busca, valor]);

  return (
    <Campo nome={t("Empresa")} para={id} opcional>
      {valor ? (
        <div id={id} className="flex min-h-11 items-center justify-between gap-2 rounded-[4px_12px_4px_12px] bg-accent-50 px-3 dark:bg-accent-soft">
          <span className="min-w-0 font-semibold wrap-anywhere">{valor.nome}</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
            {t("Trocar")}
          </Button>
        </div>
      ) : (
        <>
          <input
            id={id}
            className={CAMPO}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder={t("Buscar empresa por nome ou CNPJ")}
            autoComplete="new-password"
          />
          {opcoes.length > 0 ? (
            <ul className="quina-p m-0 mt-1.5 list-none overflow-hidden border border-border p-0">
              {opcoes.map((o) => (
                <li key={o.id} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    className="min-h-11 w-full px-3 py-1.5 text-left font-semibold hover:bg-accent-soft focus-visible:bg-accent-soft focus-visible:outline-hidden"
                    onClick={() => {
                      onChange(o);
                      setBusca("");
                    }}
                  >
                    {o.nome}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </Campo>
  );
}

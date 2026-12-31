"use client";

import { useEffect, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CAMPO, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import type { NegocioParaProposta } from "@/lib/propostas/buscar-negocios";
import { cn } from "@/lib/utils";

/**
 * De quem é a proposta: o cliente e o negócio dele. Sem nada digitado mostra os
 * negócios mais recentes; digitando, procura em todos.
 */
export function CampoDoNegocio({
  iniciais,
  escolhido,
  desligado,
  aoEscolher,
}: {
  iniciais: readonly NegocioParaProposta[];
  escolhido: NegocioParaProposta | null;
  desligado?: boolean;
  aoEscolher: (negocio: NegocioParaProposta | null) => void;
}) {
  const t = useT();
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [achados, setAchados] = useState<{ termo: string; negocios: NegocioParaProposta[] | null } | null>(null);
  const termo = busca.trim();

  // A busca vai ao servidor: a lista inicial é só uma amostra dos mais recentes.
  useEffect(() => {
    if (termo === "") return;
    const controller = new AbortController();
    const espera = setTimeout(() => {
      apiClient
        .get<ApiSuccess<NegocioParaProposta[]>>(`/api/v1/proposals/negocios?q=${encodeURIComponent(termo)}`, {
          signal: controller.signal,
        })
        .then((res) => !controller.signal.aborted && setAchados({ termo, negocios: res.data }))
        .catch((erro: unknown) => {
          if (controller.signal.aborted) return;
          setAchados({ termo, negocios: null });
          showApiError(erro);
        });
    }, 300);
    return () => {
      clearTimeout(espera);
      controller.abort();
    };
  }, [termo]);

  if (escolhido) {
    return (
      <div>
        <p className={NOME_DO_CAMPO}>{t("Cliente")}</p>
        <div className={cn(CAMPO, "flex items-center justify-between gap-3")} data-testid="negocio-escolhido">
          <span className="min-w-0">
            <span className="block wrap-anywhere">{rotuloDoContato(escolhido.contact)}</span>
            {escolhido.title ? <span className="block text-sm text-text-muted wrap-anywhere">{escolhido.title}</span> : null}
          </span>
          <button
            type="button"
            disabled={desligado}
            onClick={() => {
              aoEscolher(null);
              setBusca("");
              setAberto(true);
            }}
            className="flex-none rounded-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11 max-md:px-2"
          >
            {t("Trocar")}
          </button>
        </div>
      </div>
    );
  }

  const daBusca = achados?.termo === termo ? achados : null;
  const lista = termo === "" ? iniciais : (daBusca?.negocios ?? []);
  const buscando = termo !== "" && !daBusca;
  const falhou = termo !== "" && daBusca !== null && daBusca.negocios === null;

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setAberto(false);
      }}
      onKeyDown={(e) => e.key === "Escape" && setAberto(false)}
    >
      <label htmlFor="negocio-da-proposta" className={NOME_DO_CAMPO}>
        {t("Cliente")}
      </label>
      <input
        id="negocio-da-proposta"
        type="search"
        autoComplete="off"
        className={CAMPO}
        value={busca}
        disabled={desligado}
        placeholder={t("Nome, telefone ou negócio")}
        onFocus={() => setAberto(true)}
        onClick={() => setAberto(true)}
        onChange={(e) => {
          setBusca(e.target.value);
          setAberto(true);
        }}
      />
      {aberto && !desligado ? (
        <div className="quina-p absolute inset-x-0 z-20 mt-1 max-h-72 overflow-y-auto border border-border bg-surface shadow-lg">
          {lista.length === 0 ? (
            <p role="status" className="px-3 py-3 text-text-muted">
              {buscando
                ? t("Buscando…")
                : falhou
                  ? t("Não consegui buscar agora. Tente de novo.")
                  : t("Nenhum negócio encontrado com este filtro.")}
            </p>
          ) : (
            <ul aria-label={t("Negócios")}>
              {lista.map((n) => (
                <li key={n.id} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    // O toque numa opção não pode tirar o foco antes do clique (Safari).
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      aoEscolher(n);
                      setAberto(false);
                    }}
                    className="block min-h-[52px] w-full px-3 py-2.5 text-left hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset"
                  >
                    <span className="block font-semibold wrap-anywhere">{rotuloDoContato(n.contact)}</span>
                    {n.title ? <span className="block text-sm text-text-muted wrap-anywhere">{n.title}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

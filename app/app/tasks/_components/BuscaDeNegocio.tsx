"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { FotoDoContato } from "@/components/kanban/FotoDoContato";
import { CAMPO, Campo, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import type { NegocioParaTarefa } from "@/lib/tarefas/tipos";

function Negocio({ negocio }: { negocio: NegocioParaTarefa }) {
  const t = useT();
  const nome = rotuloDoContato(negocio.contact, t);
  return (
    <>
      <FotoDoContato contactId={negocio.contact_id} temFoto={false} nome={nome} tamanho="medio" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold wrap-anywhere">{nome}</span>
        {negocio.title ? <span className="block text-sm wrap-anywhere text-text-muted">{negocio.title}</span> : null}
      </span>
    </>
  );
}

/** Achar um negócio pelo cliente, pelo telefone ou pelo título. */
export function BuscaDeNegocio({
  id,
  opcional,
  escolhido,
  aoEscolher,
}: {
  id: string;
  opcional?: boolean;
  escolhido: NegocioParaTarefa | null;
  aoEscolher: (negocio: NegocioParaTarefa | null) => void;
}) {
  const t = useT();
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [usada, setUsada] = useState(false);

  // Sem a espera, cada tecla vira uma consulta.
  useEffect(() => {
    const espera = setTimeout(() => setBusca(termo.trim()), 250);
    return () => clearTimeout(espera);
  }, [termo]);

  const q = useQuery({
    queryKey: ["negocios-para-tarefa", busca],
    enabled: usada && !escolhido,
    queryFn: async () =>
      (await apiClient.get<{ data: NegocioParaTarefa[] }>(`/api/v1/tasks/negocios?q=${encodeURIComponent(busca)}`)).data,
    staleTime: 10_000,
  });

  if (escolhido) {
    return (
      <div>
        <p className={NOME_DO_CAMPO}>{t("Negócio")}</p>
        <div className="quina-p flex items-center gap-3 bg-accent-50 px-3 py-2 dark:bg-accent-soft">
          <Negocio negocio={escolhido} />
          <Button type="button" variant="ghost" aria-label={t("Trocar negócio")} onClick={() => aoEscolher(null)}>
            {t("Trocar")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <Campo nome={t("Negócio")} para={id} opcional={opcional}>
        <input
          id={id}
          type="text"
          autoComplete="off"
          className={CAMPO}
          placeholder={t("Nome do cliente")}
          value={termo}
          onClick={() => setUsada(true)}
          onKeyDown={(e) => {
            // Dentro do formulário, Enter na busca não pode salvar a tarefa.
            if (e.key === "Enter") e.preventDefault();
          }}
          onChange={(e) => {
            setUsada(true);
            setTermo(e.target.value);
          }}
        />
      </Campo>
      {usada && q.isLoading ? <p className="text-sm text-text-muted">{t("Carregando…")}</p> : null}
      {q.isError ? (
        <p role="alert" className="text-sm text-error-fg">
          {t("Não foi possível buscar os negócios.")}
        </p>
      ) : null}
      {usada && q.data?.length === 0 ? (
        <p className="text-sm text-text-muted">{t("Nenhum negócio com esse nome.")}</p>
      ) : null}
      {usada && q.data && q.data.length > 0 ? (
        <ul className="max-h-[210px] overflow-y-auto">
          {q.data.map((n) => (
            <li key={n.id} className="border-b border-border last:border-b-0">
              <button
                type="button"
                onClick={() => aoEscolher(n)}
                className="flex min-h-[56px] w-full items-center gap-3 rounded-sm px-1 py-2 text-left hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset"
              >
                <Negocio negocio={n} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

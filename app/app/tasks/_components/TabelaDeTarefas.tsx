"use client";

import Link from "next/link";
import { useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { FotoDoContato } from "@/components/kanban/FotoDoContato";
import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { Paginacao } from "@/components/ui/paginacao";
import { useT } from "@/hooks/i18n/useT";
import type { Sector } from "@/hooks/team/useSectors";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import { estaEncerrada, type Tarefa } from "@/lib/tarefas/tipos";
import { cn } from "@/lib/utils";

import { SeloDeSetor } from "./SeloDeSetor";
import { SeloDoPrazo, useDetalheDaTarefa } from "./SeloDoPrazo";

/** De quem é a tarefa: o cliente do negócio ou, sem negócio, o contato dela. */
function ClienteDaTarefa({ tarefa }: { tarefa: Tarefa }) {
  const t = useT();
  const contato = tarefa.lead?.contact ?? tarefa.contact;
  const contactId = tarefa.lead?.contact_id ?? tarefa.contact_id;
  if (!contato && !tarefa.lead) return null;
  const nome = contato ? rotuloDoContato(contato, t) : tarefa.lead!.title;
  const href = tarefa.lead ? `/app/leads/${tarefa.lead.id}` : `/app/contacts/${contactId}`;
  return (
    <span className="flex min-w-0 items-center gap-2.5 max-md:justify-end">
      {contato ? <FotoDoContato contactId={contactId} temFoto={false} nome={nome} tamanho="medio" /> : null}
      <Link
        href={href}
        title={tarefa.lead?.title}
        className="min-w-0 rounded-sm font-semibold underline-offset-4 wrap-anywhere hover:text-cta-forte hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
      >
        {nome}
      </Link>
    </span>
  );
}

/** A lista da tela de Tarefas. Clicar na linha abre a tarefa. */
export function TabelaDeTarefas({
  tarefas,
  podeEditar,
  nomeDoResponsavel,
  setores,
  aoAbrir,
  aoAlternarConcluida,
  aoExcluir,
}: {
  tarefas: readonly Tarefa[];
  podeEditar: boolean;
  nomeDoResponsavel: (tarefa: Tarefa) => string | null;
  setores: ReadonlyMap<string, Sector>;
  aoAbrir: (tarefa: Tarefa) => void;
  aoAlternarConcluida: (tarefa: Tarefa) => Promise<unknown>;
  aoExcluir: (tarefa: Tarefa) => void;
}) {
  const t = useT();
  const detalhe = useDetalheDaTarefa();
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const totalDePaginas = Math.max(1, Math.ceil(tarefas.length / tamanho));
  // Concluir a última da página não pode deixar a pessoa numa página que sumiu.
  const atual = Math.min(pagina, totalDePaginas);

  return (
    <>
      <TabelaDaTela
        rotulo={t("Tarefas")}
        testId="tabela-de-tarefas"
        testIdDaLinha={(x) => `tarefa-${x.id}`}
        linhas={tarefas.slice((atual - 1) * tamanho, atual * tamanho)}
        chave={(x) => x.id}
        aoAbrir={podeEditar ? aoAbrir : undefined}
        colunas={[
          {
            nome: t("Tarefa"),
            celula: (tarefa) => {
              const mais = detalhe(tarefa);
              const classe = cn(
                "block text-left wrap-anywhere",
                estaEncerrada(tarefa) && "text-text-muted",
                tarefa.status === "cancelled" && "line-through",
              );
              return (
                <>
                  {podeEditar ? (
                    <button
                      type="button"
                      onClick={() => aoAbrir(tarefa)}
                      className={cn(
                        classe,
                        "rounded-sm hover:text-cta-forte focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-7",
                      )}
                    >
                      {tarefa.title}
                    </button>
                  ) : (
                    <span className={classe}>{tarefa.title}</span>
                  )}
                  {mais || tarefa.setor ? (
                    <span className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
                      {mais}
                      <SeloDeSetor setor={tarefa.setor} setores={setores} />
                    </span>
                  ) : null}
                </>
              );
            },
          },
          { nome: t("Prazo"), celula: (tarefa) => <SeloDoPrazo tarefa={tarefa} /> },
          { nome: t("Cliente"), celula: (tarefa) => (tarefa.lead || tarefa.contact ? <ClienteDaTarefa tarefa={tarefa} /> : null) },
          { nome: t("Responsável"), celula: nomeDoResponsavel },
          ...(podeEditar
            ? [
                {
                  nome: t("Ações"),
                  soLeitor: true,
                  // No celular, tocar na linha abre a janela, que tem as mesmas ações.
                  soNoComputador: true,
                  celula: (tarefa: Tarefa) => (
                    <div className="flex justify-end">
                      <MaisDaLinha
                        rotulo={t("Ações de {nome}").replace("{nome}", () => tarefa.title)}
                        itens={[
                          {
                            nome: estaEncerrada(tarefa) ? t("Reabrir a tarefa") : t("Marcar como feita"),
                            aoEscolher: () => void aoAlternarConcluida(tarefa).catch(showApiError),
                          },
                          { nome: t("Editar"), aoEscolher: () => aoAbrir(tarefa) },
                          { nome: t("Excluir"), perigo: true, aoEscolher: () => aoExcluir(tarefa) },
                        ]}
                      />
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
      {tarefas.length > 20 ? (
        <Paginacao
          pagina={atual}
          totalDePaginas={totalDePaginas}
          total={tarefas.length}
          tamanho={tamanho}
          onPagina={setPagina}
          onTamanho={(n) => {
            setTamanho(n);
            setPagina(1);
          }}
        />
      ) : null}
    </>
  );
}

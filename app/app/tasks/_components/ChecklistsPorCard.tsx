"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { FotoDoContato } from "@/components/kanban/FotoDoContato";
import { Fita } from "@/components/marca/Fita";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Liga } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { ChecklistDoNegocio, ItemDoChecklist } from "@/lib/tarefas/checklist";
import type { CardComChecklist } from "@/lib/tarefas/checklists-por-card";

/** Dentro de `["crm_tasks"]`: criar, concluir ou apagar uma tarefa relê também esta lista. */
const CHAVE = ["crm_tasks", "por-negocio"] as const;

/**
 * TAREFAS POR NEGÓCIO (#4717, item 3): cada negócio que recebeu um plano, com o
 * que já foi feito e o que falta. A lista vem pronta do servidor
 * (`/api/v1/tasks/checklists`), pela mesma régua do painel da conversa.
 *
 * Ligar um item aqui É concluir a tarefa: o servidor grava `crm_tasks.status` e
 * devolve a lista recalculada, que é o que a tela passa a mostrar.
 */
export function ChecklistsPorCard({
  podeEditar,
  aoAplicar,
}: {
  /** `agent`+, a mesma régua de escrita da rota que marca o item. */
  podeEditar: boolean;
  aoAplicar?: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [salvando, setSalvando] = useState<string | null>(null);
  const q = useQuery({
    queryKey: CHAVE,
    refetchOnWindowFocus: true,
    queryFn: async () => (await apiClient.get<{ data: { cards: CardComChecklist[] } }>("/api/v1/tasks/checklists")).data.cards,
  });

  async function alternar(card: CardComChecklist, item: ItemDoChecklist) {
    if (!podeEditar || salvando) return;
    setSalvando(item.tarefa_id);
    try {
      const { checklist } = (
        await apiClient.post<{ data: { checklist: ChecklistDoNegocio } }>(
          `/api/v1/leads/${card.lead_id}/checklist/${item.tarefa_id}`,
          { concluido: !item.concluido },
        )
      ).data;
      qc.setQueryData<CardComChecklist[]>(CHAVE, (atuais) =>
        atuais?.map((c) => (c.lead_id === card.lead_id ? { ...c, checklist } : c)),
      );
      void qc.invalidateQueries({ queryKey: ["crm_tasks"] });
      void qc.invalidateQueries({ queryKey: ["board"] });
    } catch (erro) {
      // Falha não vira "feito": o interruptor continua no último estado que o servidor confirmou.
      showApiError(erro);
    } finally {
      setSalvando(null);
    }
  }

  if (q.isPending) {
    return (
      <div role="status" aria-label={t("Carregando…")} className="grid gap-[18px] md:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="quina h-64" />
        ))}
      </div>
    );
  }
  if (!q.data) {
    return (
      <QuadroDaTela data-testid="checklists-por-card-erro">
        <p role="alert" className="mb-3 text-error-fg">
          {t("Não foi possível carregar as tarefas dos negócios.")}
        </p>
        <Button variant="outline" size="sm" onClick={() => void q.refetch()}>
          {t("Tentar de novo")}
        </Button>
      </QuadroDaTela>
    );
  }
  if (q.data.length === 0) {
    return (
      <QuadroDaTela
        data-testid="checklists-por-card-vazio"
        titulo={t("Nenhum plano aplicado ainda")}
        frase={t("Aplique um plano a um negócio para acompanhar aqui cada tarefa dele.")}
      >
        {aoAplicar ? (
          <Button className="mt-3" variant="outline" onClick={aoAplicar}>
            {t("Aplicar plano")}
          </Button>
        ) : null}
      </QuadroDaTela>
    );
  }

  return (
    <div className="grid items-start gap-[18px] md:grid-cols-2 lg:grid-cols-3" data-testid="checklists-por-card">
      {q.data.map((card) => {
        const { concluidos: feitas, total, itens } = card.checklist;
        const faltam = total - feitas;
        const negocio = card.negocio_titulo ?? t("Negócio sem título");
        const nome = card.cliente?.nome ?? negocio;
        const planos = [...new Set(itens.map((i) => i.plano_nome).filter(Boolean))].join(", ");
        const textoDasFeitas = (feitas === 1 ? t("1 feita") : t("{n} feitas")).replace("{n}", String(feitas));
        const textoDasQueFaltam = (faltam === 1 ? t("1 falta") : t("{n} faltam")).replace("{n}", String(faltam));
        return (
          <QuadroDaTela key={card.lead_id} data-testid={`checklist-card-${card.lead_id}`} className="md:px-5 md:py-5">
            <div className="flex items-center gap-3">
              <FotoDoContato
                contactId={card.cliente?.id ?? null}
                temFoto={false}
                nome={nome}
                tamanho="medio"
              />
              <div className="min-w-0">
                <h2 className="font-sans text-base leading-snug font-semibold wrap-anywhere" title={negocio}>
                  {nome}
                </h2>
                <p className="text-sm text-text-muted wrap-anywhere">{planos || negocio}</p>
              </div>
            </div>
            <Fita
              className="mt-3.5 mb-3.5 [--h:30px]"
              descricao={`${textoDasFeitas}, ${textoDasQueFaltam}`}
              pedacos={[
                { cor: "fechado", peso: feitas, texto: textoDasFeitas },
                { cor: "vazio", peso: faltam, texto: textoDasQueFaltam },
              ]}
            />
            <div className="grid gap-3">
              {itens.map((item) => (
                <Liga
                  key={item.tarefa_id}
                  id={`item-${item.tarefa_id}`}
                  nome={item.titulo}
                  marcado={item.concluido}
                  desligado={!podeEditar || salvando === item.tarefa_id}
                  aoMudar={() => void alternar(card, item)}
                />
              ))}
            </div>
            <Button asChild variant="outline" size="sm" className="mt-4 max-md:w-full">
              <Link href={`/app/leads/${card.lead_id}/pagina`}>{t("Abrir negócio")}</Link>
            </Button>
          </QuadroDaTela>
        );
      })}
    </div>
  );
}

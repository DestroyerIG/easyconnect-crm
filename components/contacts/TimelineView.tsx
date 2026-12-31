"use client";

import { Fragment } from "react";

import { LinhaDaLista } from "@/components/tela/QuadroDaTela";
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTimeline } from "@/hooks/contacts/useTimeline";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { activityLabel } from "@/lib/leads/activity-vocabulary";
import type { TimelineItemView } from "@/lib/types/contacts";

/** Só texto que uma pessoa escreveu ou leria; nunca o conteúdo cru da atividade. */
function textoDaAtividade(p: Record<string, unknown> | null): string {
  for (const campo of ["body", "text", "summary", "reason", "note"]) {
    const v = p?.[campo];
    if (typeof v === "string" && v.trim() !== "") return v.slice(0, 200);
  }
  return "";
}

function quemFez(it: TimelineItemView, t: (texto: string) => string): { tom: TomDoSelo; nome: string } {
  switch (it.actor_kind) {
    case "ai":
      return { tom: "ia", nome: it.actor_agent_name ?? t("IA") };
    case "user":
      return { tom: "equipe", nome: it.actor_user_name ?? t("Equipe") };
    case "contact":
      return { tom: "neutro", nome: t("Cliente") };
    case "rule":
    case "system":
      return { tom: "neutro", nome: t("Automático") };
    default:
      return { tom: "neutro", nome: t("Sem autor") };
  }
}

/** O histórico do contato: o que houve, quando e quem fez. */
export function TimelineView({ contactId, types }: { contactId: string; types?: string[] }) {
  const t = useT();
  const escrever = useDataEscrita();
  const q = useTimeline(contactId, types);
  const itens = q.data?.pages.flatMap((p) => p.data) ?? [];

  if (q.isLoading) {
    return (
      <div className="grid gap-3 py-2">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }
  if (q.isError) {
    return (
      <div className="grid justify-items-start gap-2.5 py-2">
        <p className="text-error-fg">{t("Não consegui ler o histórico.")}</p>
        <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
          {t("Tentar de novo")}
        </Button>
      </div>
    );
  }
  if (itens.length === 0) return <p className="py-2 text-text-muted">{t("Nada registrado ainda.")}</p>;

  return (
    <Fragment>
      <ul className="m-0 list-none p-0" data-testid="historico-do-contato">
        {itens.map((it) => {
          const quem = quemFez(it, t);
          const motivo = (it.reason ?? "").trim();
          const texto = motivo ? t(motivo) : textoDaAtividade(it.payload);
          return (
            <LinhaDaLista
              key={it.id}
              titulo={t(activityLabel(it.type))}
              detalhe={
                <>
                  {texto ? (
                    <span className="line-clamp-2 text-text" title={texto}>
                      {texto}
                    </span>
                  ) : null}
                  <time dateTime={it.performed_at}>{escrever(it.performed_at, { hora: true, perto: true })}</time>
                </>
              }
            >
              <Selo tom={quem.tom} className="max-w-[45%] overflow-hidden">
                <span className="truncate">{quem.nome}</span>
              </Selo>
            </LinhaDaLista>
          );
        })}
      </ul>
      {q.hasNextPage && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => void q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
        >
          {q.isFetchingNextPage ? t("Carregando…") : t("Ver mais")}
        </Button>
      )}
    </Fragment>
  );
}

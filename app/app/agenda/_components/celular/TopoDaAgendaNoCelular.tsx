"use client";

import { ConfigurarNaFolha } from "@/components/crm-celular/ConfigurarNaFolha";
import { BarraDaSubtela, ItemDoMenuDaSubtela } from "@/components/shell/BarraDaSubtela";
import { useT } from "@/hooks/i18n/useT";

/**
 * A BARRA DA SUB-TELA da Agenda no celular (Histórico, Lista de espera): a
 * barra da casca com voltar para a agenda, o título no meio e, no "…", as
 * outras portas da folha "Agenda" (Lista de espera ou Histórico, Configurar).
 * No computador nada é desenhado.
 */
export function BarraDaSubtelaDaAgenda({
  titulo,
  atual,
}: {
  titulo: string;
  atual: "historico" | "lista-de-espera";
}) {
  const t = useT();
  return (
    <BarraDaSubtela
      voltar={{ href: "/app/agenda", rotulo: t("Voltar para a agenda") }}
      titulo={titulo}
      tituloDoMenu={t("Agenda")}
      menu={
        <>
          {atual !== "lista-de-espera" && (
            <ItemDoMenuDaSubtela icone="list" href="/app/agenda/lista-de-espera">
              {t("Lista de espera")}
            </ItemDoMenuDaSubtela>
          )}
          {atual !== "historico" && (
            <ItemDoMenuDaSubtela icone="history" href="/app/agenda/historico">
              {t("Histórico")}
            </ItemDoMenuDaSubtela>
          )}
          <ConfigurarNaFolha area="agenda" icones={{ tipos: "agenda", avisos: "bell" }} />
        </>
      }
    />
  );
}

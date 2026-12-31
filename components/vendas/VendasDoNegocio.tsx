"use client";

/**
 * As vendas de um negócio, na página dele e no painel da conversa. O valor do negócio é a
 * soma delas, gravada pelo banco. Quem pode apagar é a rota que decide; a tela oferece e
 * mostra o motivo se ela recusar.
 */
import { useState } from "react";

import { LinhaDaLista } from "@/components/tela/QuadroDaTela";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { useApagarVenda, useVendasDoNegocio } from "@/hooks/vendas/useVendasRegistradas";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

import { RegistrarVendaDialog } from "./RegistrarVendaDialog";

interface Props {
  leadId: string;
  titulo?: string | null;
  /** O primeiro nome do cliente, para a frase de quando não há venda. */
  quem?: string | null;
  moeda?: string;
  /** Sem permissão de escrita (leitor, funil arquivado): só a lista, sem botão nem lixeira. */
  somenteLeitura?: boolean;
  /** Depois de registrar ou apagar — para quem mostra o negócio fora do TanStack Query (o Inbox). */
  aoMudar?: () => void;
  /** Coluna estreita do Inbox: textos e botão menores. */
  compacto?: boolean;
  /**
   * O painel da conversa divide o bloco (protótipo): o botão "Registrar venda"
   * mora na linha de ações do lead (`botao`) e a lista só aparece quando há
   * venda (`lista`). `tudo` é o bloco inteiro, como no negócio do funil.
   */
  parte?: "tudo" | "botao" | "lista";
}

export function VendasDoNegocio({
  leadId,
  titulo,
  quem,
  moeda = "BRL",
  somenteLeitura = false,
  aoMudar,
  compacto = false,
  parte = "tudo",
}: Props) {
  const t = useT();
  const { data: vendas, isLoading, isError } = useVendasDoNegocio(leadId);
  const apagar = useApagarVenda();
  const [aberto, setAberto] = useState(false);

  const [apagando, setApagando] = useState<string | null>(null);
  const escrever = useDataEscrita();

  const lista = Array.isArray(vendas) ? vendas : [];
  const total = lista.reduce((soma, v) => soma + (v.currency === moeda ? v.valor_cents : 0), 0);
  const janelas = (
    <>
      {aberto && (
        <RegistrarVendaDialog open onOpenChange={setAberto} leadId={leadId} titulo={titulo} moeda={moeda} aoRegistrar={aoMudar} />
      )}
      <AlertDialog open={apagando !== null} onOpenChange={(v) => !v && setApagando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Apagar esta venda?")}</AlertDialogTitle>
            <AlertDialogDescription>{t("Ela sai do faturamento e o valor do negócio é refeito.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => apagando && apagar.mutate(apagando, { onSuccess: () => aoMudar?.() })}
              className={buttonVariants({ variant: "destructive" })}
            >
              {t("Apagar venda")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
  const registrar = (
    <Button type="button" size={compacto || parte === "botao" ? "sm" : undefined} variant={parte === "botao" ? "outline" : "primary"} onClick={() => setAberto(true)} data-testid="abrir-registrar-venda">
      {t("Registrar venda")}
    </Button>
  );

  if (parte === "botao") {
    return somenteLeitura ? null : (
      <>
        {registrar}
        {janelas}
      </>
    );
  }
  // Só a lista: sem venda (ou ainda carregando), nada ocupa a coluna.
  if (parte === "lista" && (isLoading || (!isError && lista.length === 0))) return null;

  const comBotao = !somenteLeitura && parte === "tudo";
  if (!isLoading && !isError && lista.length === 0) {
    return (
      <div className={cn("grid justify-items-center gap-1.5 text-center", compacto ? "py-2" : "px-4 py-10")} data-testid="vendas-do-negocio">
        <p className={cn("font-display font-semibold", compacto ? "text-lg" : "text-[23px] leading-tight")}>{t("Nenhuma venda registrada")}</p>
        <p className="max-w-[46ch] text-text-muted">
          {quem
            ? t("Quando {nome} pagar, registre aqui. O valor entra no faturamento do mês.").replace("{nome}", () => quem)
            : t("Quando o cliente pagar, registre aqui. O valor entra no faturamento do mês.")}
        </p>
        {comBotao && <div className="mt-3">{registrar}</div>}
        {janelas}
      </div>
    );
  }

  return (
    <div data-testid="vendas-do-negocio">
      {isLoading ? (
        <p className="text-text-muted">{t("Carregando…")}</p>
      ) : isError ? (
        <p className="text-error-fg">{t("Não consegui carregar as vendas.")}</p>
      ) : (
        <>
          <ul className="m-0 list-none p-0">
            {lista.map((v) => (
              <LinhaDaLista
                key={v.id}
                testId="venda-registrada"
                titulo={<span className="tabular-nums">{formatCents(v.valor_cents, v.currency)}</span>}
                detalhe={
                  <>
                    <span className="block">{[escrever(diaSemHora(v.data)), ...v.tags].join(", ")}</span>
                    {v.observacao ? <span className="block">{v.observacao}</span> : null}
                  </>
                }
              >
                {!somenteLeitura && (
                  <Button size="sm" variant="ghost" type="button" aria-label={t("Apagar venda")} disabled={apagar.isPending} onClick={() => setApagando(v.id)}>
                    {t("Apagar")}
                  </Button>
                )}
              </LinhaDaLista>
            ))}
          </ul>
          <p className="flex justify-between gap-3 pt-2 font-semibold tabular-nums" data-testid="total-das-vendas">
            <span>{lista.length === 1 ? t("1 venda") : t("{n} vendas").replace("{n}", String(lista.length))}</span>
            <span>{formatCents(total, moeda)}</span>
          </p>
        </>
      )}
      {comBotao && <div className="mt-3.5">{registrar}</div>}
      {janelas}
    </div>
  );
}

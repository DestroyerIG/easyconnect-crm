"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { destinoDoBloqueio, mensagemDeBloqueioPorVinculo, useDeleteContact } from "@/hooks/contacts/useDeleteContact";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import type { Contact } from "@/lib/types/contacts";

/**
 * Excluir uma ficha. Avisa antes do clique quando a agenda ou um negócio aberto
 * vai barrar, com a mesma contagem e a mesma frase da recusa do servidor. Se essa
 * leitura falhar nada trava: a recusa continua valendo e diz o motivo.
 */
export function ExcluirContato({
  contato,
  aoFechar,
  aoExcluir,
}: {
  /** `null` = fechado. */
  contato: Contact | null;
  aoFechar: () => void;
  aoExcluir?: () => void;
}) {
  const t = useT();
  const excluir = useDeleteContact();
  const id = contato?.id ?? null;
  const vinculos = useQuery({
    queryKey: ["contato-vinculos-para-excluir", id],
    enabled: id !== null,
    retry: false,
    queryFn: async () => {
      const corpo = await apiClient.get<{ data?: { vinculos: string[]; por_tabela: Record<string, number> } }>(
        `/api/v1/contacts/${id}/vinculos`,
      );
      return corpo.data ?? { vinculos: [], por_tabela: {} };
    },
  });
  const aviso = contato ? mensagemDeBloqueioPorVinculo(vinculos.data, t) : null;
  const destino = destinoDoBloqueio(vinculos.data);

  async function confirmar() {
    if (!id) return;
    try {
      await excluir.mutateAsync(id);
      toast.success(t("Contato excluído."));
      aoFechar();
      aoExcluir?.();
    } catch {
      // o hook já avisa
    }
  }

  return (
    <AlertDialog open={contato !== null} onOpenChange={(v) => !v && aoFechar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("Excluir {nome}?").replace("{nome}", contato ? rotuloParaAEquipe(contato, t) : "")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("A ficha e a conversa são excluídas. Não dá para desfazer.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {aviso ? (
          <p className="quina-p bg-[#ffe3dc] px-4 py-3 font-semibold text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]">
            {aviso}{" "}
            <Link href={destino.href} className="underline underline-offset-4">
              {t(destino.rotulo)}
            </Link>
          </p>
        ) : null}
        <p>{t("Se foi a pessoa que pediu, use “Apagar dados pessoais” na ficha, que deixa o pedido registrado.")}</p>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={excluir.isPending}>{t("Cancelar")}</AlertDialogCancel>
          <Button variant="destructive" onClick={() => void confirmar()} disabled={excluir.isPending}>
            {excluir.isPending ? t("Excluindo…") : t("Excluir contato")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

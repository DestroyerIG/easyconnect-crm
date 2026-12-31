"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CAMPO, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";

/** "Anotar": vira uma linha assinada no histórico do negócio. O cliente nunca vê. */
export function AnotarNoNegocio({ leadId }: { leadId: string }) {
  const t = useT();
  const qc = useQueryClient();
  const [texto, setTexto] = useState("");
  // A mesma tentativa leva a mesma chave: clicar de novo depois de uma queda não grava em dobro.
  const chave = useRef<string | null>(null);
  const anotar = useMutation({
    mutationFn: () => {
      chave.current ??= crypto.randomUUID();
      return apiClient.post(`/api/v1/leads/${leadId}/notes`, { text: texto.trim() }, { idempotencyKey: chave.current });
    },
    onSuccess: () => {
      chave.current = null;
      setTexto("");
      return qc.invalidateQueries({ queryKey: ["timeline", leadId] });
    },
    onError: showApiError,
  });
  return (
    <form
      className="mt-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (texto.trim() && !anotar.isPending) anotar.mutate();
      }}
    >
      <label htmlFor="anotar-no-negocio" className={NOME_DO_CAMPO}>
        {t("Anotar")}
      </label>
      <textarea
        id="anotar-no-negocio"
        data-testid="anotar-no-negocio"
        rows={3}
        maxLength={20_000}
        value={texto}
        disabled={anotar.isPending}
        placeholder={t("Só a equipe vê")}
        onChange={(e) => {
          chave.current = null;
          setTexto(e.target.value);
        }}
        className={cn(CAMPO, "block resize-y")}
      />
      {texto.trim() ? (
        <Button type="submit" size="sm" className="mt-2.5" disabled={anotar.isPending} data-testid="salvar-anotacao-do-negocio">
          {anotar.isPending ? t("Salvando…") : t("Salvar anotação")}
        </Button>
      ) : null}
    </form>
  );
}

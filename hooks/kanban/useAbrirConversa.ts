"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { useT } from "@/hooks/i18n/useT";

/** Abre (ou cria) a conversa do contato e entrega o id dela a quem pediu. */
export function useAbrirConversa(aoAbrir: (conversaId: string) => void) {
  const t = useT();
  const qc = useQueryClient();
  const [abrindo, setAbrindo] = useState(false);

  async function abrir(contactId: string | null | undefined, telefone: string) {
    if (!telefone || abrindo) return;
    setAbrindo(true);
    try {
      const res = await fetch("/api/v1/conversations/open-with-contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact_id: contactId || undefined, phone_number: telefone }),
      });
      const json = (await res.json()) as {
        data?: { conversation_id: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.data?.conversation_id) {
        throw new Error(json.error?.message ?? t("Não foi possível abrir a conversa."));
      }
      // Sem reler o quadro, o cartão seguiria oferecendo "Abrir conversa" sobre a que acabou de nascer.
      await qc.invalidateQueries({ queryKey: ["board"] });
      aoAbrir(json.data.conversation_id);
    } catch (err) {
      toast.error(err instanceof Error ? t(err.message) : t("Não foi possível abrir a conversa."));
    } finally {
      setAbrindo(false);
    }
  }

  return { abrir, abrindo };
}

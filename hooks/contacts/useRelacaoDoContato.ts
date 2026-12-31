"use client";
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";
import type { RelacaoDoContato } from "@/lib/contacts/relacao-do-contato";

/** Negócios, compras e quem cuidou das conversas deste contato. */
export function useRelacaoDoContato(contactId: string) {
  return useQuery({
    queryKey: ["contact", contactId, "relacao"],
    enabled: Boolean(contactId),
    staleTime: 30_000,
    queryFn: async () =>
      (await apiClient.get<{ data: RelacaoDoContato }>(`/api/v1/contacts/${contactId}/relacao`)).data,
  });
}

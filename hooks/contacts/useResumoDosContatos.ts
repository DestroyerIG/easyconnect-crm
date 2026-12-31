"use client";
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

/** Quantos contatos existem e quantos estão bloqueados: a lista é por cursor e não sabe o total. */
export function useResumoDosContatos() {
  return useQuery({
    queryKey: ["contacts", "resumo"],
    staleTime: 60_000,
    queryFn: async () =>
      (await apiClient.get<{ data: { total: number; bloqueados: number } }>("/api/v1/contacts/resumo")).data,
  });
}

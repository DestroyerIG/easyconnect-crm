import "server-only";

import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

/** Quem mudou o horário por último e, se foi remarcado, o horário que era antes. */
export type MudancaDoHorario = { quem: "equipe" | "ia" | "cliente" | "sistema"; antes: string | null };

type Linha = { event_type: string; payload: { appointment_id?: unknown; autor?: unknown; inicio?: unknown } | null };

const EVENTOS = ["appointment.created", "appointment.rescheduled", "appointment.cancelled", "appointment.confirmed"];
const QUEM: Record<string, MudancaDoHorario["quem"]> = { user: "equipe", ai: "ia", agent: "ia", contact: "cliente" };

/**
 * Lê as mudanças na ordem em que aconteceram. O conteúdo do evento antigo é esvaziado
 * (`lib/retencao/politica.ts`), então falta de resposta é normal: a tela mostra só o que se sabe.
 */
export function resumirMudancas(linhas: readonly Linha[]): Record<string, MudancaDoHorario> {
  const ultimo = new Map<string, string>();
  const saida: Record<string, MudancaDoHorario> = {};
  for (const { event_type, payload } of linhas) {
    const id = payload?.appointment_id;
    if (typeof id !== "string") continue;
    const inicio = typeof payload?.inicio === "string" ? payload.inicio : null;
    const anterior = ultimo.get(id) ?? null;
    const mudouAHora = event_type === "appointment.rescheduled" && inicio !== null && anterior !== inicio;
    saida[id] = {
      quem: QUEM[String(payload?.autor)] ?? "sistema",
      antes: mudouAHora ? anterior : (saida[id]?.antes ?? null),
    };
    if (inicio) ultimo.set(id, inicio);
  }
  return saida;
}

/** `event_log` não abre para a sessão; por isso o client de serviço, sempre com a organização do cookie. */
export async function lerMudancasDoHistorico(
  organizationId: string,
  ids: readonly string[],
): Promise<Record<string, MudancaDoHorario>> {
  if (ids.length === 0) return {};
  const { data, error } = await createAdminClient()
    .from("event_log")
    .select("event_type, payload")
    .eq("organization_id", organizationId)
    .in("event_type", EVENTOS)
    .in("payload->>appointment_id", [...ids].slice(0, 200))
    .order("created_at", { ascending: true })
    .limit(1000);
  if (error) {
    logger.warn("[agenda.historico] mudanças não vieram", { erro: error.message });
    return {};
  }
  return resumirMudancas((data ?? []) as Linha[]);
}

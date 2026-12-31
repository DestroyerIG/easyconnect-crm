/**
 * GET /api/v1/contacts/resumo — quantos contatos a organização tem e quantos
 * pediram para não receber mensagens. Alimenta o "Todos" e o "Ver bloqueados" da
 * lista, que é paginada por cursor e não conhece o total.
 *
 * O universo é o da lista sem filtro: pessoas vivas, sem as pessoais.
 */
import { randomUUID } from "node:crypto";

import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "contacts" });
  if (!authz.ok) return authz.response;

  const supabase = await createClient();
  const contar = () =>
    supabase
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", authz.org.orgId)
      .eq("kind", "person")
      .eq("is_personal", false)
      .is("is_merged_into", null);

  const [todos, bloqueados] = await Promise.all([contar(), contar().eq("is_blocked", true)]);
  const erro = todos.error ?? bloqueados.error;
  if (erro) return fail("internal_error", erro.message, 500, { requestId });
  return ok({ total: todos.count ?? 0, bloqueados: bloqueados.count ?? 0 }, { requestId });
}

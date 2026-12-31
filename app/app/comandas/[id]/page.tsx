import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";

import { ComandaAberta } from "../_comanda";

export const dynamic = "force-dynamic";

/**
 * Uma comanda. Ver é de `viewer`, lançar é de `agent` e estornar é de `manager`:
 * a rota e o banco decidem, esta página só escolhe o que mostrar.
 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return (
    <ComandaAberta
      key={id}
      id={id}
      podeLancar={ROLE_RANK[org.role] >= ROLE_RANK.agent}
      podeEstornar={ROLE_RANK[org.role] >= ROLE_RANK.manager}
    />
  );
}

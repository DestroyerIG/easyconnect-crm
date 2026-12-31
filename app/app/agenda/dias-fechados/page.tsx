import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";

import { DiasFechados } from "../_components/PaginasDaAgenda";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dias fechados" };

export default async function DiasFechadosPage() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  return <DiasFechados podeEditar={ROLE_RANK[org.role] >= ROLE_RANK.agent} podeMexerNaEquipe={ROLE_RANK[org.role] >= ROLE_RANK.manager} usuarioAtualId={user.id} />;
}

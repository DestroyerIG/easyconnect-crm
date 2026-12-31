import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { diaLocalISO } from "@/lib/agenda/fuso";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";

import { Turmas } from "../_components/PaginasDaAgenda";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Turmas" };

export default async function TurmasPage() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const fuso = user.timezone ?? "America/Sao_Paulo";
  return <Turmas hoje={diaLocalISO(new Date(), fuso)} fuso={fuso} podeEditar={ROLE_RANK[org.role] >= ROLE_RANK.agent} />;
}

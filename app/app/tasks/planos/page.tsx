import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";

import { PlanosDeTarefa } from "./_client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Planos de tarefa" };

/** `?plano=<id>` abre o plano para editar; `?plano=novo` começa um. */
export default async function PaginaDePlanosDeTarefa({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  // Cortesia da tela: as rotas cobram o papel de novo (gravar é manager, aplicar é agent).
  const papel = user.is_platform_admin && !user.support ? ROLE_RANK.admin : ROLE_RANK[activeOrg.role];
  const { plano } = await searchParams;

  return (
    <PlanosDeTarefa
      planoAberto={typeof plano === "string" ? plano : undefined}
      podeGerir={papel >= ROLE_RANK.manager}
      podeAplicar={papel >= ROLE_RANK.agent}
    />
  );
}

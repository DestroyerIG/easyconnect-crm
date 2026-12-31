/**
 * Agenda › **Avisos de horário** (`/app/agenda/avisos`).
 *
 * O WhatsApp do dono recebe cada horário marcado, remarcado ou cancelado e, às
 * 7h, o resumo do dia (migration 0753). `admin`, como o aviso de caso: a tela
 * escolhe um número conectado e manda nome de cliente para um celular — o mesmo
 * gate da rota e da RLS de `config_aviso_de_agendamento`.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";

import { AvisoDeAgendamento } from "./_components/AvisoDeAgendamento";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Avisos de horário" };

export default async function AvisoDeAgendamentoPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (!(user.is_platform_admin && !user.support) && ROLE_RANK[activeOrg.role] < ROLE_RANK.admin) {
    redirect("/403");
  }
  return <AvisoDeAgendamento />;
}

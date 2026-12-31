import type { Metadata } from "next";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { createAdminClient } from "@/lib/supabase/admin";

import { TrazerContatos } from "./_client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Trazer contatos" };

export default async function TrazerContatosPage() {
  // Importações só existe com o módulo de empresas ligado.
  const org = await resolveActiveOrg(await requireAuth());
  return <TrazerContatos temImportacoes={await moduloLigado(createAdminClient(), "crm_b2b", org?.orgId)} />;
}

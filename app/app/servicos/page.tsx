import type { Metadata } from "next";

import { ServicosClient } from "./_client";
import { portaDosServicos } from "./_porta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Serviços" };

/** A lista dos serviços. Módulo desligado é 404 (ver `_porta.ts`). */
export default async function ServicosPage() {
  return <ServicosClient {...await portaDosServicos()} />;
}

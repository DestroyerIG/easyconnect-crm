import type { Metadata } from "next";

import { ImportarPlanilha } from "./_client";

export const metadata: Metadata = { title: "Importar planilha" };

export default function ImportarPlanilhaPage() {
  return <ImportarPlanilha />;
}

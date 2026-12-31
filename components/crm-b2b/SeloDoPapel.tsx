"use client";

import { Selo } from "@/components/tela/Selo";
import { useT } from "@/hooks/i18n/useT";
import type { PapelNaCompra } from "@/lib/crm-b2b/resumo-das-listas";

/** Decide, influencia ou só usa. Sem papel informado não há selo. */
export function SeloDoPapel({ papel }: { papel: PapelNaCompra | null }) {
  const t = useT();
  if (papel === "decide") return <Selo tom="equipe">{t("Decide")}</Selo>;
  if (papel === "influencia") return <Selo>{t("Influencia")}</Selo>;
  if (papel === "usa") return <Selo>{t("Só usa")}</Selo>;
  return null;
}

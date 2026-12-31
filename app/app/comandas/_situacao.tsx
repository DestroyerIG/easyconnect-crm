"use client";

import { Selo } from "@/components/tela/Selo";
import { useT } from "@/hooks/i18n/useT";

import type { Comanda, Forma } from "./_comum";

/** A situação da comanda. Paga diz como, quando a forma ainda existe no cadastro. */
export function SituacaoDaComanda({ comanda, formas }: { comanda: Comanda; formas: readonly Forma[] }) {
  const t = useT();
  if (comanda.status === "open") return <Selo tom="equipe">{t("Aberta")}</Selo>;
  if (comanda.status === "cancelled") return <Selo>{t("Cancelada")}</Selo>;
  if (comanda.reversed_at) return <Selo tom="espera">{t("Estornada")}</Selo>;
  const forma = formas.find((f) => f.id === comanda.payment_method_id)?.name;
  return <Selo tom="ok">{forma ? t("Paga com {forma}").replace("{forma}", () => forma) : t("Paga")}</Selo>;
}

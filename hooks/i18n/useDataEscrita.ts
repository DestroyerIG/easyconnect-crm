"use client";
import { format, isToday, isYesterday } from "date-fns";
import { useCallback } from "react";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";

/** O ano só ajuda quando a data está longe: em 31 de dezembro, "5 de janeiro" já diz tudo. */
const semAno = (d: Date) =>
  d.getFullYear() === new Date().getFullYear() || Math.abs(d.getTime() - Date.now()) < 120 * 86_400_000;

/** Uma data como se fala: "22 de dezembro". */
export function useDataEscrita() {
  const t = useT();
  const locale = useLocaleDeData();
  return useCallback(
    (quando: string | Date, { hora = false, perto = false }: { hora?: boolean; perto?: boolean } = {}) => {
      const d = typeof quando === "string" ? new Date(quando) : quando;
      const dia =
        perto && isToday(d)
          ? t("Hoje")
          : perto && isYesterday(d)
            ? t("Ontem")
            : format(d, semAno(d) ? t("d 'de' MMMM") : t("d 'de' MMMM 'de' yyyy"), {
                locale,
              });
      return hora ? `${dia}, ${format(d, "HH:mm")}` : dia;
    },
    [t, locale],
  );
}

/** `aaaa-mm-dd` pelos pedaços: `new Date("1990-09-14")` nasce em UTC e devolveria o dia anterior. */
export function diaSemHora(dia: string): Date {
  const [ano = 0, mes = 1, d = 1] = dia.slice(0, 10).split("-").map(Number);
  return new Date(ano, mes - 1, d);
}

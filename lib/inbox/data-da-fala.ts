import { format, isSameDay, subDays, type Locale } from "date-fns";

/** A hora em cima de cada fala: "10:02" hoje, "Ontem, 17:02", e a data nas mais antigas. */
export function dataDaFala(
  quando: string,
  agora: number | Date,
  locale: Locale,
  t: (texto: string) => string = (texto) => texto,
): string {
  const d = new Date(quando);
  const hora = format(d, "HH:mm", { locale });
  if (isSameDay(d, agora)) return hora;
  if (isSameDay(d, subDays(agora, 1))) return `${t("Ontem")}, ${hora}`;
  return `${format(d, d.getFullYear() === new Date(agora).getFullYear() ? "dd/MM" : "dd/MM/yyyy", { locale })}, ${hora}`;
}

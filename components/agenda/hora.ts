import { format, type Locale } from "date-fns";

import { diaCurto } from "./ListaDeCompromissos";

type T = (texto: string) => string;

/** A hora como se fala: "18h", "18h30". Nas listas e grades continua "18:00". */
export function horaFalada(hhmm: string, t: T): string {
  const [h = "0", m = "00"] = hhmm.split(":");
  return (m === "00" ? t("{h}h") : t("{h}h{m}")).replace("{h}", String(Number(h))).replace("{m}", m);
}

const juntar = (dia: string, parede: Date, t: T) =>
  t("{dia} às {hora}")
    .replace("{dia}", dia)
    .replace("{hora}", horaFalada(format(parede, "HH:mm"), t));

/** "quinta às 14h", para um dia da mesma semana. */
export const diaEHora = (parede: Date, t: T, locale: Locale) =>
  juntar(diaCurto(format(parede, "EEEE", { locale })), parede, t);

/** "quinta, 6 de janeiro às 14h". */
export const dataEHora = (parede: Date, t: T, locale: Locale) =>
  juntar(diaCurto(format(parede, t("EEEE, d 'de' MMMM"), { locale })), parede, t);

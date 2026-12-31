import { z } from "zod";

/** Um ano: o suficiente para "me lembre na renovação", e barra data digitada errada. */
const LIMITE_MS = 366 * 24 * 3600_000;

/**
 * Por quanto tempo (1, 3 ou 24 horas) OU até quando. O instante vem com fuso: quem
 * escolhe "amanhã às 8h" escolhe no relógio dele, não no do servidor.
 */
export const snoozeSchema = z.union([
  z.object({ duration_hours: z.union([z.literal(1), z.literal(3), z.literal(24)]) }).strict(),
  z
    .object({
      until: z
        .string()
        .datetime({ offset: true })
        .refine((v) => {
          const falta = new Date(v).getTime() - Date.now();
          return falta > 0 && falta <= LIMITE_MS;
        }, "until fora do intervalo"),
    })
    .strict(),
]);
export type SnoozeInput = z.infer<typeof snoozeSchema>;

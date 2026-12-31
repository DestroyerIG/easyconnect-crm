import { recusaRegistrada } from "@/lib/lgpd/recusa-registrada";

/** Quando a pessoa autorizou receber ofertas, ou `null` se não há autorização valendo. */
export function autorizouOfertasEm(consent: unknown): string | null {
  if (recusaRegistrada(consent, "marketing")) return null;
  const marketing = (consent as { marketing?: { granted_at?: unknown } } | null | undefined)?.marketing;
  const quando = marketing?.granted_at;
  return typeof quando === "string" && !Number.isNaN(Date.parse(quando)) ? quando : null;
}

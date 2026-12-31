"use client";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { ROLE_RANK } from "@/lib/auth/types";

/** O papel da pessoa na organização alcança o pedido? A mesma régua do `requireRole` das rotas. */
export function useTemPapel(): (papel: keyof typeof ROLE_RANK) => boolean {
  const { user, activeOrg } = useAuth();
  const daPlataforma = Boolean(user.is_platform_admin && !user.support);
  return (papel) => daPlataforma || Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK[papel]);
}

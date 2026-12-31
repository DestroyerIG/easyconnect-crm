import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Um recado no corpo da tela. `espera` é coral: alguém precisa agir. `info` é azul-claro. */
export function Recado({
  tom = "info",
  papel = "status",
  className,
  children,
}: {
  tom?: "info" | "espera";
  papel?: "status" | "alert";
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={papel}
      className={cn(
        "quina-p grid gap-2 px-4 py-3 wrap-anywhere",
        tom === "espera"
          ? "bg-[#ffe3dc] font-semibold text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]"
          : "bg-accent-100 text-accent-900 dark:bg-[#202f65] dark:text-[#c5d5ff]",
        className,
      )}
    >
      {children}
    </div>
  );
}

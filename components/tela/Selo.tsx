import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** ia = a IA; equipe = gente da equipe; espera = alguém precisa agir; ok = deu certo; neutro = só informa. */
export type TomDoSelo = "ia" | "equipe" | "espera" | "ok" | "neutro";

const FUNDO: Record<TomDoSelo, string> = {
  ia: "bg-[#d5f6ff] text-[#064a70] dark:bg-[#0c4263] dark:text-[#9be8ff]",
  equipe: "bg-accent-100 text-accent-900 dark:bg-[#202f65] dark:text-[#a3beff]",
  espera: "bg-[#ffe3dc] text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]",
  ok: "bg-[#d8f3ea] text-[#07573f] dark:bg-[#0e4040] dark:text-[#6be3be]",
  neutro: "bg-[#eaf0fd] text-[#33406d] dark:bg-[#1e2c61] dark:text-[#b3bfe2]",
};

const PONTA: Record<TomDoSelo, string> = {
  ia: "bg-[#18a9ec]",
  equipe: "bg-cta",
  espera: "bg-espera",
  ok: "bg-[#0a7a5c]",
  neutro: "bg-current",
};

/** A etiqueta de situação, com a pontinha da fita. A cor nunca vai sem o texto. */
export function Selo({ tom = "neutro", className, children }: { tom?: TomDoSelo; className?: string; children: ReactNode }) {
  return (
    <span
      data-tom={tom}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-[3px_10px_3px_10px] py-[3px] pr-[11px] pl-[9px] text-[13.5px] font-semibold whitespace-nowrap",
        FUNDO[tom],
        className,
      )}
    >
      <i aria-hidden className={cn("h-[7px] w-[13px] [clip-path:polygon(4px_0,100%_0,calc(100%_-_4px)_100%,0_100%)]", PONTA[tom])} />
      {children}
    </span>
  );
}

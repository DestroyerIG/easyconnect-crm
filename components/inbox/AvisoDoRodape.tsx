import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * O AVISO NO LUGAR DO CAMPO: quando não é hora de escrever (a IA está respondendo,
 * o atendimento acabou, a janela fechou, o número caiu), o rodapé diz por quê e
 * oferece o próximo passo. `data-no-lugar-do-campo` esconde o campo de escrever
 * por CSS (`app/globals.css`), sem desmontar o rascunho.
 */
export function AvisoDoRodape({
  tom = "ia",
  titulo,
  children,
  acoes,
  noLugarDoCampo = true,
  className,
  ...resto
}: {
  tom?: "ia" | "alerta";
  titulo: ReactNode;
  children?: ReactNode;
  acoes?: ReactNode;
  noLugarDoCampo?: boolean;
  className?: string;
  "data-testid"?: string;
  "data-estado"?: string;
}) {
  return (
    <div
      className="shrink-0 border-t border-border bg-surface px-[22px] py-3 max-md:px-3 max-md:py-2.5"
      data-no-lugar-do-campo={noLugarDoCampo ? "" : undefined}
    >
      <div
        role="status"
        {...resto}
        className={cn(
          "flex flex-wrap items-center gap-2.5 rounded-[4px_18px_4px_18px] py-3 pr-3 pl-[18px] text-[15px] leading-snug max-md:[&_button]:flex-1",
          tom === "ia"
            ? "bg-[#e6f8ff] text-[#23406e] dark:bg-[#0b3c5c] dark:text-[#a3beff]"
            : "bg-[#fff0ec] text-[#7a1c08] dark:bg-[#471e2a] dark:text-[#ffb09e]",
          className,
        )}
      >
        <div className="min-w-0 flex-[1_1_240px] max-md:basis-full">
          <b className="block font-display text-lg leading-[1.3] font-semibold text-text">{titulo}</b>
          {children}
        </div>
        {acoes}
      </div>
    </div>
  );
}

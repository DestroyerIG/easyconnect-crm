import { cn } from "@/lib/utils";

export type CorDaFita = "ia" | "equipe" | "esperando" | "fechado" | "vazio";

/**
 * Os tons que acompanham a cor da empresa. Sobre o azul da tela Hoje
 * (`fita-no-escuro`) e na amostra da legenda, a equipe clareia para não sumir.
 */
export const TOM_DA_FITA: Partial<Record<CorDaFita, string>> = {
  equipe:
    "bg-linear-100 from-accent-500 to-accent-700 text-white [.fita-no-escuro_&]:from-accent-200 [.fita-no-escuro_&]:to-accent-300 [.fita-no-escuro_&]:text-[#0a1648]",
  fechado: "bg-linear-100 from-accent-700 to-accent-900 text-white [.fita-no-escuro_&]:bg-none",
};

export interface PedacoDaFitaVisual {
  cor: CorDaFita;
  /** Proporção que o pedaço ocupa. */
  peso: number;
  /** Texto dentro do pedaço; cortado com reticências se não couber. */
  texto?: string;
}

/**
 * A FITA, a assinatura visual do EasyConnect: uma tira dobrada em pedaços, um por
 * situação. O desenho mora em `app/globals.css` (`.fita`).
 *
 * `descricao` é o que o leitor de tela ouve no lugar do desenho. Cor nunca é o
 * único sinal: quem usa a fita põe a legenda ou os números por perto.
 */
export function Fita({
  pedacos,
  descricao,
  className,
}: {
  pedacos: readonly PedacoDaFitaVisual[];
  descricao: string;
  className?: string;
}) {
  return (
    <div role="img" aria-label={descricao} className={cn("fita", className)}>
      {pedacos
        .filter((p) => p.peso > 0)
        .map((p, i) => (
          <span key={i} data-cor={p.cor} className={TOM_DA_FITA[p.cor]} style={{ flexGrow: p.peso }}>
            {p.texto ? <span>{p.texto}</span> : null}
          </span>
        ))}
    </div>
  );
}

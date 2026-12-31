import { toast } from "sonner";

import type { ResultadoDaFusao } from "@/hooks/contacts/useMergeContacts";

/**
 * O aviso de uma fusão que terminou. O parcial tem voz própria: dizer "pronto"
 * também quando sobrou registro na ficha antiga esconderia o caso em que alguém
 * precisa olhar.
 */
export function avisarResultadoDaJuncao(res: ResultadoDaFusao, t: (texto: string) => string): void {
  const pendentes = Object.values(res.nao_repontado).reduce((a, b) => a + b, 0);
  if (pendentes > 0) {
    toast.warning(
      t("Fichas juntadas. {n} registro(s) ficaram na ficha antiga: veja o Histórico em Ajustes.").replace(
        "{n}",
        String(pendentes),
      ),
    );
  } else {
    toast.success(t("Fichas juntadas."));
  }
}

"use client";

import { CAMPO, Campo, Segmento } from "@/components/tela/Campo";
import { useT } from "@/hooks/i18n/useT";
import type { PapelNaCompra } from "@/lib/crm-b2b/resumo-das-listas";

export interface Vinculo {
  job_title: string;
  papel: PapelNaCompra | null;
}

export const VINCULO_VAZIO: Vinculo = { job_title: "", papel: null };

/** O vínculo como a API recebe. */
export const corpoDoVinculo = (v: Vinculo) => ({
  job_title: v.job_title.trim() || null,
  is_decision_maker: v.papel === "decide",
  buying_role: v.papel === "decide" ? null : v.papel,
});

/** Cargo e papel na compra: o que o vínculo pessoa ↔ empresa guarda (issue #3198). */
export function CamposDoVinculo({ valor, onChange }: { valor: Vinculo; onChange: (v: Vinculo) => void }) {
  const t = useT();
  return (
    <>
      <Campo nome={t("Cargo")} para="vinculo-cargo">
        <input
          id="vinculo-cargo"
          className={CAMPO}
          value={valor.job_title}
          maxLength={200}
          placeholder={t("Ex.: gerente de RH")}
          onChange={(e) => onChange({ ...valor, job_title: e.target.value })}
        />
      </Campo>
      <Segmento
        nome={t("Papel")}
        testId="vinculo-papel"
        opcoes={[
          { valor: "decide", nome: t("Decide") },
          { valor: "influencia", nome: t("Influencia") },
          { valor: "usa", nome: t("Só usa") },
        ]}
        // Ninguém informou: nada fica marcado. Tocar no marcado volta a isso.
        valor={valor.papel ?? ("" as PapelNaCompra)}
        aoMudar={(papel) => onChange({ ...valor, papel: papel === valor.papel ? null : papel })}
      />
    </>
  );
}

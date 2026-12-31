"use client";

import { useState } from "react";

import { CAMPO, Segmento } from "@/components/tela/Campo";
import { useT } from "@/hooks/i18n/useT";

type Opcao = "3x" | "6x" | "vista" | "outra";

/** As parcelas mais comuns num toque e, em "Outra", o texto livre que vai no documento. */
export function CampoDePagamento({
  valor,
  desligado,
  aoMudar,
}: {
  valor: string | null;
  desligado?: boolean;
  aoMudar: (valor: string | null) => void;
}) {
  const t = useT();
  const prontas: Record<Exclude<Opcao, "outra">, string> = {
    "3x": t("Até 3x"),
    "6x": t("Até 6x"),
    vista: t("Só à vista"),
  };
  const pronta = (Object.keys(prontas) as (keyof typeof prontas)[]).find((k) => prontas[k] === valor);
  const [livre, setLivre] = useState(false);
  const atual: Opcao | "" = livre ? "outra" : (pronta ?? (valor ? "outra" : ""));
  return (
    <div className="grid gap-2">
      <fieldset disabled={desligado} className="min-w-0">
        <Segmento
          nome={t("Parcelas")}
          valor={atual as Opcao}
          opcoes={[
            { valor: "3x", nome: prontas["3x"] },
            { valor: "6x", nome: prontas["6x"] },
            { valor: "vista", nome: prontas.vista },
            { valor: "outra", nome: t("Outra") },
          ]}
          aoMudar={(o) => {
            setLivre(o === "outra");
            // Tocar de novo na escolhida desmarca: a forma de pagamento é opcional.
            if (o !== "outra") aoMudar(!livre && o === pronta ? null : prontas[o]);
          }}
        />
      </fieldset>
      {atual === "outra" && (
        <input
          id="forma-de-pagamento"
          aria-label={t("Forma de pagamento")}
          maxLength={500}
          className={CAMPO}
          value={valor ?? ""}
          disabled={desligado}
          placeholder={t("Ex.: 50% no aceite e 50% na entrega")}
          onChange={(e) => {
            setLivre(true);
            aoMudar(e.target.value || null);
          }}
        />
      )}
    </div>
  );
}

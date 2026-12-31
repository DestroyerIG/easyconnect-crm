"use client";

import { Campo, CAMPO } from "@/components/tela/Campo";
import { useT } from "@/hooks/i18n/useT";
import { FUSOS_OFERECIDOS } from "@/lib/tempo/fusos";

/** O horário da cidade do hotel. O que já estava gravado continua na lista, mesmo fora das opções da casa. */
export function SeletorDeFuso({ id, valor, onChange }: { id: string; valor: string; onChange: (fuso: string) => void }) {
  const t = useT();
  return (
    <Campo nome={t("Fuso horário")} para={id} ajuda={t("É por ele que o CRM sabe quem chega e quem sai hoje.")}>
      <select id={id} className={CAMPO} value={valor} onChange={(e) => onChange(e.target.value)}>
        {FUSOS_OFERECIDOS.some((f) => f.codigo === valor) ? null : <option value={valor}>{valor}</option>}
        {FUSOS_OFERECIDOS.map((f) => (
          <option key={f.codigo} value={f.codigo}>
            {f.rotulo}
          </option>
        ))}
      </select>
    </Campo>
  );
}

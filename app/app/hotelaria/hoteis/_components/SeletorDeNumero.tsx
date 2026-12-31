"use client";

import { CAMPO } from "@/components/tela/Campo";
import { channelLabel, useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useT } from "@/hooks/i18n/useT";

/** O número de WhatsApp que atende o hotel (as conexões da empresa). */
export function SeletorDeNumero({
  id,
  valor,
  onChange,
}: {
  id?: string;
  valor: string | null;
  onChange: (id: string | null) => void;
}) {
  const t = useT();
  const { data, isLoading, isError } = useChannelSessions();
  return (
    <>
      <select
        id={id}
        className={CAMPO}
        aria-label={t("Número de WhatsApp do hotel")}
        value={valor ?? ""}
        disabled={isLoading}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">{isLoading ? t("Carregando…") : t("Nenhum por enquanto")}</option>
        {(data ?? []).map((n) => (
          <option key={n.id} value={n.id}>
            {channelLabel(n, t)}
          </option>
        ))}
      </select>
      {isError && <p className="mt-1 text-sm text-error-fg">{t("Não consegui carregar os números agora.")}</p>}
    </>
  );
}

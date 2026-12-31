"use client";

import { CAMPO, Campo } from "@/components/tela/Campo";
import { useT } from "@/hooks/i18n/useT";
import type { DestinoDeFunil, EtapaDeDestino } from "@/hooks/kanban/useDestinosDeFunil";

/** "Funil" e "Etapa" de destino: os mesmos dois campos para um negócio e para vários. */
export function DestinoDoNegocio({
  destinos,
  funilId,
  etapaId,
  etapas,
  semEtapaAberta,
  aoMudarFunil,
  aoMudarEtapa,
}: {
  /** `undefined` = ainda carregando. */
  destinos: DestinoDeFunil[] | undefined;
  funilId: string;
  etapaId: string;
  etapas: EtapaDeDestino[];
  semEtapaAberta: boolean;
  aoMudarFunil: (id: string) => void;
  aoMudarEtapa: (id: string) => void;
}) {
  const t = useT();
  // Instalação nova nasce com UM funil só: sem esta frase a janela abriria com uma
  // lista vazia e um botão que nunca habilita, sem dizer por quê.
  if (destinos?.length === 0) {
    return <p>{t("Este é o único funil. Crie outro para poder levar negócios até ele.")}</p>;
  }
  return (
    <>
      <Campo nome={t("Funil")} para="funil-de-destino">
        <select
          id="funil-de-destino"
          className={CAMPO}
          value={funilId}
          onChange={(e) => aoMudarFunil(e.target.value)}
        >
          <option value="" disabled>
            {destinos ? t("Escolha") : t("Carregando…")}
          </option>
          {(destinos ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Campo>
      {semEtapaAberta ? (
        <p role="alert" className="font-semibold text-error-fg">
          {t("Este funil não tem etapa aberta para receber negócios. Escolha outro.")}
        </p>
      ) : (
        <Campo nome={t("Etapa")} para="etapa-de-destino">
          <select
            id="etapa-de-destino"
            className={CAMPO}
            value={etapaId}
            disabled={!funilId}
            onChange={(e) => aoMudarEtapa(e.target.value)}
          >
            {/* Vazio = quem escolhe é o servidor: a primeira etapa aberta. */}
            <option value="">{t("Primeira etapa")}</option>
            {etapas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </Campo>
      )}
    </>
  );
}

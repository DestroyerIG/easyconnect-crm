"use client";

import { useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { AGENDA_EMBED, LINKS } from "@/lib/landing/links";

/**
 * O cartão de /agendar: o portão de confirmação e, depois dele, a agenda do
 * Google incorporada. Igual ao protótipo aprovado
 * (docs/easyconnect/prototipo/landing/agendar.html): sem a confirmação de que a
 * reunião é sobre os Agentes EasyConnect, os horários não aparecem; com ela,
 * o portão encolhe para uma linha e o <iframe> do Google ganha o espaço. O
 * <iframe> só nasce na primeira confirmação e fica montado se a pessoa
 * desmarcar e marcar de novo, como no protótipo.
 */
export function CartaoDaAgenda({ agenda = AGENDA_EMBED }: { agenda?: string }) {
  const t = useT();
  const [confirmado, setConfirmado] = useState(false);
  const [montada, setMontada] = useState(false);

  // Sem agenda publicada não há horário para mostrar: o contato é por e-mail.
  if (!agenda) {
    return (
      <div className="cartao-agenda sem-agenda">
        <div className="cab">
          <b id="titulo-agenda">{t("Marque a reunião por e-mail")}</b>
        </div>
        <div className="portao">
          <p>
            {t("Conte em poucas linhas o que os agentes vão resolver e escreva para")}{" "}
            <a href={LINKS.suporte}>{LINKS.suporte.replace("mailto:", "")}</a>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={confirmado ? "cartao-agenda confirmado" : "cartao-agenda"}>
      <div className="cab">
        <b id="titulo-agenda">{t("Escolha o melhor horário")}</b>
        <span>
          <i>30 min</i>
          <i>Google Meet</i>
        </span>
      </div>
      <div className="portao">
        <label>
          <input
            type="checkbox"
            id="confirma"
            checked={confirmado}
            onChange={(e) => {
              setConfirmado(e.target.checked);
              if (e.target.checked) setMontada(true);
            }}
          />
          <span className="longo">
            {t("Confirmo que a reunião é sobre os")}{" "}<b>Agentes EasyConnect</b>{" "}{t("(agentes de IA sob medida) e não para suporte ou para conhecer o CRM.")}
          </span>
          <span className="curto">
            {t("Reunião sobre os")}{" "}<b>Agentes EasyConnect</b>{t(", confirmado.")}
          </span>
        </label>
        <p>{t("Agendamentos fora desse objetivo podem ser cancelados.")}</p>
      </div>
      <div className={confirmado ? "agenda on" : "agenda"} id="agenda">
        {montada && (
          <iframe src={agenda} title={t("Horários disponíveis para a reunião")} loading="lazy" />
        )}
      </div>
      <div className="bloqueado">{t("Marque a confirmação acima para ver os horários disponíveis.")}</div>
    </div>
  );
}

"use client";
import Link from "next/link";
import { useState } from "react";

import { AvisoDoRodape } from "@/components/inbox/AvisoDoRodape";
import { Button } from "@/components/ui/button";
import { ReassignDialog } from "@/components/inbox/ReassignDialog";
import { useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useT } from "@/hooks/i18n/useT";
import { numeroForaDoArComSaida } from "@/lib/inbox/outros-numeros";

interface Props {
  conversationId: string;
  channelSessionId: string;
  contactId: string;
  contactPhone: string | null;
  onAbrirConversa: (id: string) => void;
}

/**
 * O telefone desta conversa caiu — e aqui está a saída.
 *
 * Sem esta faixa o atendente escrevia, a mensagem não saía, e nada na tela
 * dizia que havia outro número da empresa conectado. Ela só aparece quando há
 * para onde ir (`numeroForaDoArComSaida`); avisar a queda sem oferecer saída é
 * trabalho da Central de Conexões, não do Inbox.
 */
export function NumeroForaDoAr({
  conversationId,
  channelSessionId,
  contactId,
  contactPhone,
  onAbrirConversa,
}: Props) {
  const t = useT();
  const { data: sessoes } = useChannelSessions({ refetchInterval: 30_000 });
  const [aberto, setAberto] = useState(false);

  if (!numeroForaDoArComSaida(sessoes, channelSessionId)) return null;

  return (
    <>
      <AvisoDoRodape
        tom="alerta"
        data-testid="numero-fora-do-ar"
        titulo={t("O número desta conversa está desconectado")}
        acoes={
          <>
            <Button asChild variant="outline">
              <Link href="/app/connections">{t("Conectar")}</Link>
            </Button>
            <Button onClick={() => setAberto(true)}>{t("Usar outro número")}</Button>
          </>
        }
      >
        {t("Conecte de novo ou continue por outro número.")}
      </AvisoDoRodape>
      <ReassignDialog
        conversationId={conversationId}
        open={aberto}
        onOpenChange={setAberto}
        abaInicial="numero"
        numero={{ contactId, contactPhone, channelSessionId, onAbrirConversa }}
      />
    </>
  );
}

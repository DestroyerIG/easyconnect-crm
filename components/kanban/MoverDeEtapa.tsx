"use client";

import { EscolhaNaJanela } from "@/components/tela/EscolhaNaJanela";
import { useT } from "@/hooks/i18n/useT";

export interface EtapaParaMover {
  id: string;
  name: string;
  is_won?: boolean;
  is_lost?: boolean;
}

/** "Mover para qual etapa?": as outras etapas, na ordem em que chegam. Tocar já move. */
export function MoverDeEtapa({
  aberto,
  aoFechar,
  lead,
  etapas,
  aoMover,
}: {
  aberto: boolean;
  aoFechar: () => void;
  lead: { id: string; stage_id: string | null };
  etapas: readonly EtapaParaMover[];
  aoMover: (stageId: string) => void;
}) {
  const t = useT();
  const atual = etapas.find((e) => e.id === lead.stage_id);
  return (
    <EscolhaNaJanela
      testId="mover-de-etapa"
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={t("Mover para qual etapa?")}
      frase={atual ? t("O negócio está em {etapa}.").replace("{etapa}", () => atual.name) : undefined}
      opcoes={etapas
        .filter((e) => e.id !== lead.stage_id)
        .map((e) => ({
          id: e.id,
          nome: e.name,
          detalhe: e.is_won ? t("Marca como ganho") : e.is_lost ? t("Marca como perdido") : undefined,
        }))}
      aoEscolher={(id) => {
        aoFechar();
        aoMover(id);
      }}
    />
  );
}

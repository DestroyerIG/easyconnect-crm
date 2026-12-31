"use client";

import { DiasBloqueados } from "@/components/agenda/DiasBloqueados";
import { ReservasColetivas } from "@/components/agenda/ReservasColetivas";
import { usePessoasDaAgenda } from "@/hooks/agenda/usePessoasDaAgenda";
import { useT } from "@/hooks/i18n/useT";

export function DiasFechados(props: { podeEditar: boolean; podeMexerNaEquipe: boolean; usuarioAtualId: string }) {
  const t = useT();
  const { data: pessoas = [] } = usePessoasDaAgenda();
  return <DiasBloqueados {...props} pessoas={pessoas} voltar={{ href: "/app/agenda", nome: t("Agenda") }} />;
}

export function Turmas({ hoje, fuso, podeEditar }: { hoje: string; fuso: string; podeEditar: boolean }) {
  const t = useT();
  return (
    <ReservasColetivas
      today={hoje}
      zone={fuso}
      canWrite={podeEditar}
      voltar={{ href: "/app/agenda", nome: t("Agenda") }}
    />
  );
}

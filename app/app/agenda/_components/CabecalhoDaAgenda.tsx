"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import { useT } from "@/hooks/i18n/useT";
import { DotsThree } from "@/lib/ui/icons";

/** As janelas que o menu "Mais ações da agenda" abre. */
export type JanelaDaAgenda = "dia" | "pessoa" | "tipo" | "conexoes" | "datas";

/** O topo da Agenda: o que ela é, "Dias fechados", "Marcar horário" e o resto no "…". */
export function CabecalhoDaAgenda({
  titulo,
  podeMarcar,
  temTipo,
  temTurmas,
  temPessoas,
  temTipos,
  temDatas,
  podeConfigurar,
  aoMarcar,
  aoAbrir,
}: {
  titulo: string;
  podeMarcar: boolean;
  /** Sem tipo de horário cadastrado não há o que marcar, e o motivo vai escrito. */
  temTipo: boolean;
  temTurmas: boolean;
  temPessoas: boolean;
  temTipos: boolean;
  temDatas: boolean;
  podeConfigurar: boolean;
  aoMarcar: () => void;
  aoAbrir: (janela: JanelaDaAgenda) => void;
}) {
  const t = useT();
  const grupo = "px-3 pt-2.5 pb-1 font-display text-sm font-semibold text-text-muted";
  return (
    <TopoDaTela
      titulo={titulo}
      frase={
        <>
          <p>{t("O que está marcado, com quem, e quem marcou: a equipe ou a IA.")}</p>
          {podeMarcar && !temTipo && (
            <p data-testid="motivo-novo-agendamento">{t("Cadastre um tipo de horário para começar a marcar.")}</p>
          )}
        </>
      }
    >
        <Button asChild variant="outline">
          <Link href="/app/agenda/dias-fechados">{t("Dias fechados")}</Link>
        </Button>
        {podeMarcar && (
          <Button
            disabled={!temTipo}
            data-testid="novo-agendamento"
           
            onClick={aoMarcar}
          >
            {t("Marcar horário")}
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("Mais ações da agenda")}
              data-testid="mais-acoes-da-agenda"
              data-so-icone=""
              className={BOTAO_MAIS}
            >
              <DotsThree size={24} weight="bold" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[250px]">
            <DropdownMenuLabel className={grupo}>{t("Agenda")}</DropdownMenuLabel>
            {temTurmas && (
              <DropdownMenuItem asChild>
                <Link href="/app/agenda/turmas">{t("Turmas")}</Link>
              </DropdownMenuItem>
            )}
            {podeConfigurar && (
              <DropdownMenuItem asChild>
                <Link href="/app/settings/tenant/agenda">{t("Tipos de horário")}</Link>
              </DropdownMenuItem>
            )}
            {temPessoas && (
              <DropdownMenuItem data-testid="agenda-ver-uma-pessoa" onSelect={() => aoAbrir("pessoa")}>
                {t("Ver só uma pessoa")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem data-testid="agenda-ir-para-um-dia" onSelect={() => aoAbrir("dia")}>
              {t("Ir para um dia")}
            </DropdownMenuItem>
            {temTipos && (
              <DropdownMenuItem data-testid="agenda-horarios-livres-de" onSelect={() => aoAbrir("tipo")}>
                {t("Escolher os horários livres")}
              </DropdownMenuItem>
            )}
            <DropdownMenuLabel className={grupo}>{t("Junto da agenda")}</DropdownMenuLabel>
            <DropdownMenuItem data-testid="agenda-conexoes" onSelect={() => aoAbrir("conexoes")}>
              {t("Google Agenda e Outlook")}
            </DropdownMenuItem>
            {temDatas && (
              <DropdownMenuItem data-testid="agenda-datas-dos-negocios" onSelect={() => aoAbrir("datas")}>
                {t("Datas dos negócios")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
    </TopoDaTela>
  );
}

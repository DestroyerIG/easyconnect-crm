"use client";

import * as React from "react";

import type { Pessoa } from "@/components/agenda/tipos";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

import { CamadaDatasDosNegocios } from "./CamadaDatasDosNegocios";
import { CartaoDaConexaoGoogle } from "./CartaoDaConexaoGoogle";
import { CartaoDaConexaoOutlook } from "./CartaoDaConexaoOutlook";
import type { JanelaDaAgenda } from "./CabecalhoDaAgenda";
import { MiniCalendario } from "./MiniCalendario";

const TEXTOS: Record<JanelaDaAgenda, { titulo: string; frase: string }> = {
  dia: { titulo: "Ir para um dia", frase: "Os dias com ponto têm horário marcado." },
  pessoa: { titulo: "De quem é a agenda?", frase: "Mostre uma pessoa ou todas." },
  tipo: { titulo: "Horários livres de quê?", frase: "A agenda mostra os horários em que este atendimento cabe." },
  conexoes: {
    titulo: "Google Agenda e Outlook",
    frase: "O que está marcado lá aparece aqui como ocupado, e o CRM não oferece esse horário.",
  },
  datas: { titulo: "Datas dos negócios", frase: "As datas anotadas nos negócios, junto da agenda." },
};

function Escolhas({
  opcoes,
  atual,
  aoEscolher,
  testId,
}: {
  opcoes: { id: string | null; nome: string; detalhe?: string }[];
  atual: string | null;
  aoEscolher: (id: string | null) => void;
  testId: string;
}) {
  return (
    <div className="grid gap-2" data-testid={testId}>
      {opcoes.map((o) => (
        <button
          key={o.id ?? "todos"}
          type="button"
          data-testid={`${testId}-${o.id ?? "todos"}`}
          aria-pressed={o.id === atual}
          onClick={() => aoEscolher(o.id)}
          className={cn(
            "flex min-h-[52px] items-center justify-between gap-3 rounded-[3px_14px_3px_14px] px-4 text-left font-semibold",
            "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            o.id === atual ? "bg-cta text-cta-foreground" : "bg-accent-50 dark:bg-accent-soft hover:bg-cta-leve",
          )}
        >
          {o.nome}
          {o.detalhe ? <span className="font-normal tabular-nums opacity-80">{o.detalhe}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** O que antes morava na coluna ao lado da grade: cada assunto numa janela do menu "…". */
export function JanelasDaAgenda({
  aberta,
  aoFechar,
  calendario,
  pessoas,
  isolada,
  aoIsolar,
  tipos,
  tipoId,
  aoEscolherTipo,
  google,
  outlook,
  datas,
}: {
  aberta: JanelaDaAgenda | null;
  aoFechar: () => void;
  calendario: React.ComponentProps<typeof MiniCalendario>;
  pessoas: Pessoa[];
  isolada: string | null;
  aoIsolar: (id: string | null) => void;
  tipos: { id: string; nome: string; duracaoMin: number }[];
  tipoId: string | null;
  aoEscolherTipo: (id: string) => void;
  google: React.ComponentProps<typeof CartaoDaConexaoGoogle>;
  outlook?: React.ComponentProps<typeof CartaoDaConexaoOutlook> | null;
  datas: React.ComponentProps<typeof CamadaDatasDosNegocios>;
}) {
  const t = useT();
  if (!aberta) return null;
  return (
    <Dialog open onOpenChange={(abre) => (abre ? undefined : aoFechar())}>
      <DialogContent className="w-[calc(100%-2rem)]" data-testid={`janela-da-agenda-${aberta}`}>
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>{t(TEXTOS[aberta].titulo)}</DialogTitle>
          <DialogDescription>{t(TEXTOS[aberta].frase)}</DialogDescription>
        </DialogHeader>
        {aberta === "dia" && (
          <MiniCalendario
            {...calendario}
            onEscolher={(dia) => {
              calendario.onEscolher(dia);
              aoFechar();
            }}
          />
        )}
        {aberta === "pessoa" && (
          <Escolhas
            testId="filtro-de-pessoas"
            atual={isolada}
            opcoes={[{ id: null, nome: t("Todas as pessoas") }, ...pessoas.map((p) => ({ id: p.id, nome: p.nome }))]}
            aoEscolher={(id) => {
              aoIsolar(id);
              aoFechar();
            }}
          />
        )}
        {aberta === "tipo" && (
          <Escolhas
            testId="tipo-da-grade"
            atual={tipoId}
            opcoes={tipos.map((o) => ({ id: o.id, nome: o.nome, detalhe: `${o.duracaoMin} min` }))}
            aoEscolher={(id) => {
              if (id) aoEscolherTipo(id);
              aoFechar();
            }}
          />
        )}
        {aberta === "conexoes" && (
          <div className="grid gap-4">
            <CartaoDaConexaoGoogle {...google} />
            {outlook && <CartaoDaConexaoOutlook {...outlook} />}
          </div>
        )}
        {aberta === "datas" && <CamadaDatasDosNegocios {...datas} />}
      </DialogContent>
    </Dialog>
  );
}

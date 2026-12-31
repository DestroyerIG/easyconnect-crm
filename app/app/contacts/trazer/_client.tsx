"use client";

import Link from "next/link";
import { useState } from "react";

import { ImportContactsDialog } from "@/components/contacts/ImportContactsDialog";
import { ImportWhatsAppLabelsDialog } from "@/components/contacts/ImportWhatsAppLabelsDialog";
import { SyncPhoneContactsDialog } from "@/components/contacts/SyncPhoneContactsDialog";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";

type Origem = "planilha" | "celular" | "etiquetas";

const ESCOLHA =
  "block border-b border-border px-6 py-5 text-left hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset max-md:px-[18px] max-md:py-4 max-md:last:border-b-0 md:odd:border-r md:nth-last-[-n+2]:border-b-0";

function Texto({ nome, frase }: { nome: string; frase: string }) {
  return (
    <>
      <b className="block font-display text-xl leading-tight font-semibold">{nome}</b>
      <small className="text-[15px] text-text-muted">{frase}</small>
    </>
  );
}

/** De onde os contatos podem vir. Cada origem abre o próprio passo a passo. */
export function TrazerContatos({ temImportacoes }: { temImportacoes: boolean }) {
  const t = useT();
  const [aberta, setAberta] = useState<Origem | null>(null);
  const aoMudar = (aberto: boolean) => !aberto && setAberta(null);

  return (
    <div className="grid gap-6">
      <TopoDaTela
        titulo={t("Trazer contatos")}
        frase={t("Escolha de onde eles vêm. Ninguém é duplicado.")}
        voltar={{ href: "/app/contacts", nome: t("Contatos") }}
      >
        {temImportacoes ? (
          <Button asChild>
            <Link href="/app/imports">{t("Ver importações")}</Link>
          </Button>
        ) : null}
      </TopoDaTela>

      <div className="quina grid overflow-hidden border border-border bg-surface shadow-sm md:grid-cols-2">
        <button type="button" className={ESCOLHA} onClick={() => setAberta("planilha")} data-testid="trazer-planilha">
          <Texto nome={t("Planilha")} frase={t("Arquivo CSV do Excel ou do Google.")} />
        </button>
        <button type="button" className={ESCOLHA} onClick={() => setAberta("celular")} data-testid="trazer-celular">
          <Texto nome={t("Agenda do celular")} frase={t("Os contatos salvos no aparelho conectado.")} />
        </button>
        <button type="button" className={ESCOLHA} onClick={() => setAberta("etiquetas")} data-testid="trazer-etiquetas">
          <Texto nome={t("Etiquetas do WhatsApp Business")} frase={t("Para quem já está no CRM.")} />
        </button>
        <Link href="/app/connections" className={ESCOLHA} data-testid="trazer-conversas">
          <Texto nome={t("Conversas antigas")} frase={t("O histórico de um número conectado.")} />
        </Link>
      </div>

      <ImportContactsDialog open={aberta === "planilha"} onOpenChange={aoMudar} />
      <SyncPhoneContactsDialog open={aberta === "celular"} onOpenChange={aoMudar} />
      <ImportWhatsAppLabelsDialog open={aberta === "etiquetas"} onOpenChange={aoMudar} />
    </div>
  );
}

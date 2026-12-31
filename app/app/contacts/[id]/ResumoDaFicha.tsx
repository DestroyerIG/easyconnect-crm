"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { Fita, type CorDaFita } from "@/components/marca/Fita";
import { TimelineView } from "@/components/contacts/TimelineView";
import { DadosEmPares, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRelacaoDoContato } from "@/hooks/contacts/useRelacaoDoContato";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import type { PedacoDaRelacao } from "@/lib/contacts/relacao-do-contato";
import { autorizouOfertasEm } from "@/lib/lgpd/autorizacao-de-ofertas";
import { recusaRegistrada } from "@/lib/lgpd/recusa-registrada";
import { formatSomaDeNegocios } from "@/lib/money";
import type { Contact } from "@/lib/types/contacts";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

const LINK = "min-h-9 w-fit rounded-sm text-left font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11";

/** A primeira aba: como anda a relação, o que houve e o essencial da pessoa. */
export function ResumoDaFicha({
  contato,
  ehCliente,
  ehAdmin,
  acimaDoHistorico,
  aoLado,
  recusa,
  aoApagarDados,
}: {
  contato: Contact;
  ehCliente: boolean;
  ehAdmin: boolean;
  /** O que pede uma decisão da pessoa vem antes de tudo. */
  acimaDoHistorico?: ReactNode;
  aoLado?: ReactNode;
  recusa?: ReactNode;
  /** Ausente = não pode, ou já foram apagados. */
  aoApagarDados?: () => void;
}) {
  const t = useT();
  const escrever = useDataEscrita();
  const relacao = useRelacaoDoContato(contato.id);
  const compras = relacao.data?.compras.totais ?? [];
  const autorizou = autorizouOfertasEm(contato.consent);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 md:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 gap-3.5 md:gap-5">
        {acimaDoHistorico}
        <QuadroDaTela>
          <h2 className="mb-2.5 font-display text-[23px] leading-[1.15] font-semibold">{t("A relação em uma fita")}</h2>
          {relacao.isLoading ? (
            <Skeleton className="h-11 w-full" />
          ) : relacao.isError ? (
            <div className="grid justify-items-start gap-2.5">
              <p className="text-error-fg">{t("Não consegui ler as conversas e os negócios.")}</p>
              <Button size="sm" variant="outline" onClick={() => void relacao.refetch()}>
                {t("Tentar de novo")}
              </Button>
            </div>
          ) : (
            <FitaDaRelacao pedacos={relacao.data?.fita ?? []} cliente={ehCliente || compras.length > 0} />
          )}
          <h2 className="mt-6 font-display text-[23px] leading-[1.15] font-semibold">{t("Histórico")}</h2>
          <TimelineView contactId={contato.id} />
        </QuadroDaTela>
      </div>
      <div className="grid min-w-0 gap-3.5 md:gap-4">
        <QuadroDaTela titulo={t("Ficha")} calmo data-testid="ficha-essencial">
          <DadosEmPares
            pares={[
              [t("Telefone"), contato.phone_number ? telefoneCurto(contato.phone_number) : t("Não informado")],
              [t("E-mail"), contato.email ?? t("Não informado")],
              [t("Aniversário"), <Aniversario key="a" dia={contato.birthdate} />],
              [
                t("Já comprou"),
                relacao.data
                  ? compras.length > 0
                    ? formatSomaDeNegocios(compras)
                    : t("Nada ainda")
                  : null,
              ],
              [t("Etiquetas"), contato.tags.join(", ") || t("Nenhuma")],
            ]}
          />
        </QuadroDaTela>
        {aoLado}
        <QuadroDaTela titulo={t("Privacidade")} data-testid={ehAdmin ? "ficha-lgpd" : undefined}>
          <div className="grid justify-items-start gap-1">
            {contato.is_anonymized ? (
              <p className="text-text-muted">
                {contato.anonymized_at
                  ? t("Os dados pessoais foram apagados em {data}.").replace("{data}", escrever(contato.anonymized_at))
                  : t("Os dados pessoais foram apagados.")}
              </p>
            ) : (
              <>
                {autorizou ? (
                  <p className="text-text-muted">
                    {t("Autorizou mensagens em {data}.").replace("{data}", escrever(autorizou))}
                  </p>
                ) : !recusaRegistrada(contato.consent, "marketing") ? (
                  <p className="text-text-muted">{t("Ainda não há autorização registrada para receber ofertas.")}</p>
                ) : recusa ? null : (
                  <p className="text-text-muted">{t("Não quer receber ofertas.")}</p>
                )}
                {recusa}
                {ehAdmin && (
                  <Link href="/app/lgpd/requests" className={cn(LINK, "mt-1.5 inline-flex items-center")}>
                    {t("Exportar dados")}
                  </Link>
                )}
                {aoApagarDados && (
                  <button type="button" className={LINK} onClick={aoApagarDados} data-testid="apagar-dados-pessoais">
                    {t("Apagar dados pessoais")}
                  </button>
                )}
              </>
            )}
          </div>
        </QuadroDaTela>
      </div>
    </div>
  );
}

function Aniversario({ dia }: { dia: string | null }) {
  const t = useT();
  const locale = useLocaleDeData();
  return <>{dia ? format(diaSemHora(dia), t("d 'de' MMMM"), { locale }) : t("Não informado")}</>;
}

const AMOSTRA = "h-[9px] w-[18px] flex-none [clip-path:polygon(5px_0,100%_0,calc(100%_-_5px)_100%,0_100%)]";
const TOM_DA_AMOSTRA: Record<CorDaFita, string> = {
  ia: "bg-[#3bc6f4]",
  equipe: "bg-cta",
  esperando: "bg-espera",
  fechado: "bg-[#0a1f8f] dark:bg-[#5f86ff]",
  vazio: "bg-border-strong",
};

/** Quem cuidou das conversas, na ordem, e o que a pessoa é hoje. */
function FitaDaRelacao({ pedacos, cliente }: { pedacos: readonly PedacoDaRelacao[]; cliente: boolean }) {
  const t = useT();
  const locale = useLocaleDeData();
  const NOMES: Record<PedacoDaRelacao["quem"], string> = {
    ia: t("IA"),
    equipe: t("Equipe"),
    esperando: t("Esperou"),
    fechado: t("Encerrada"),
  };
  if (pedacos.length === 0 && !cliente) {
    return <p className="text-text-muted">{t("A fita aparece depois da primeira conversa.")}</p>;
  }
  const meses = pedacos.map((p) => (p.desde ? format(new Date(p.desde), "LLLL", { locale }) : ""));
  const visuais: { cor: CorDaFita; peso: number; texto: string }[] = pedacos.map((p, i) => {
    const mes = meses[i] ?? "";
    // O mês só é dito quando muda: a fita tem pouco espaço.
    const novoMes = mes !== "" && mes !== meses.slice(0, i).findLast(Boolean);
    const nome = NOMES[p.quem];
    return {
      cor: p.cor,
      peso: p.peso,
      texto: novoMes && p.quem !== "esperando" ? `${mes.charAt(0).toUpperCase()}${mes.slice(1)}: ${nome}` : nome,
    };
  });
  if (cliente) {
    const peso = visuais.length > 0 ? visuais.reduce((s, p) => s + p.peso, 0) / visuais.length : 1;
    visuais.push({ cor: "fechado", peso, texto: t("Hoje: cliente") });
  }
  return (
    <>
      <Fita
        className="[--fita-h:44px] max-md:[&>span>span]:sr-only"
        pedacos={visuais.map((p) => (p.cor === "esperando" ? { ...p, texto: undefined } : p))}
        descricao={visuais.map((p) => p.texto).join(", ")}
      />
      {/* No celular o nome não cabe dentro do pedaço: vai para a legenda. */}
      <ul aria-hidden className="m-0 mt-2.5 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm font-semibold md:hidden">
        {visuais
          .filter((p) => p.cor !== "esperando")
          .map((p, i) => (
            <li key={i} className="flex items-center gap-2">
              <i className={cn(AMOSTRA, TOM_DA_AMOSTRA[p.cor])} />
              {p.texto}
            </li>
          ))}
      </ul>
      <ul aria-hidden className="m-0 mt-2.5 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm text-text-muted">
        {[
          ["bg-[#3bc6f4]", t("IA atendendo")],
          ["bg-cta", t("Equipe atendendo")],
          ["bg-espera", t("Cliente esperando")],
        ].map(([cor, nome]) => (
          <li key={nome} className="flex items-center gap-2">
            <i className={cn(AMOSTRA, cor)} />
            {nome}
          </li>
        ))}
      </ul>
    </>
  );
}

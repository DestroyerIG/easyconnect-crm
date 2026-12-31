"use client";

import Link from "next/link";
import { useT } from "@/hooks/i18n/useT";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { duracaoCurtaDaEspera } from "@/lib/inbox/comando-da-conversa";
import { rotuloDoMotivoDePerda } from "@/lib/schemas/leads";
import type { Lead } from "@/lib/types/leads";
import { ChatCircle, Checks, Paperclip } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { useChatFlutuante } from "./chat-flutuante/contexto";

/** As contagens do cartão com detalhes: tarefas abertas, arquivos e conversa sem ler. */
export function MetaDoCard({ lead }: { lead: Lead }) {
  const t = useT();
  // Na tela do funil, "sem ler" abre o chat flutuante (mesmo gesto do item
  // "Abrir conversa" do ⋯); fora dela (sem o provider) vai ao Inbox.
  const chat = useChatFlutuante();
  const abertas = lead.tarefas?.abertas ?? 0;
  const arquivos = (lead.anexos ?? []).reduce((a, b) => a + b.total, 0);
  const semLer = lead.conversa?.unread ?? 0;
  const primeiroArquivo = (lead.anexos ?? []).flatMap((c) => c.arquivos)[0] ?? null;
  if (abertas === 0 && arquivos === 0 && semLer === 0) return null;
  return (
    <div
      data-testid="meta-do-card"
      className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-text-muted"
    >
      {abertas > 0 && (
        <span className="inline-flex items-center gap-1">
          <Checks size={14} aria-hidden />
          {abertas} {abertas === 1 ? t("tarefa aberta") : t("tarefas abertas")}
        </span>
      )}
      {arquivos > 0 &&
        (primeiroArquivo ? (
          // "Abrir arquivo" do protótipo: abre o anexo mais recente; os outros
          // ficam nos campos do negócio, no dossiê.
          <a
            href={primeiroArquivo.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title={`${t("Abrir arquivo")}: ${primeiroArquivo.nome}`}
            data-testid="card-arquivos"
            className="inline-flex items-center gap-1 hover:text-accent"
          >
            <Paperclip size={14} aria-hidden />
            {arquivos} {arquivos === 1 ? t("arquivo") : t("arquivos")}
          </a>
        ) : (
          <span className="inline-flex items-center gap-1" data-testid="card-arquivos">
            <Paperclip size={14} aria-hidden />
            {arquivos} {arquivos === 1 ? t("arquivo") : t("arquivos")}
          </span>
        ))}
      {semLer > 0 && lead.conversa && (
        <Link
          href={`/app/inbox?id=${lead.conversa.id}`}
          onClick={(e) => {
            e.stopPropagation();
            // Clique "puro" no funil abre a janela; com modificador (ou fora do
            // funil) o navegador segue o href, que é o Inbox de sempre.
            if (!chat || !lead.conversa) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            chat.abrir(lead.conversa.id);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          title={
            chat
              ? t("Abrir esta conversa aqui, sem sair do funil")
              : t("Abrir esta conversa no Inbox")
          }
          data-abre={chat ? "chat-flutuante" : "inbox"}
          className="inline-flex items-center gap-1 hover:text-accent"
        >
          <ChatCircle size={14} aria-hidden />
          {t("sem ler")}
        </Link>
      )}
    </div>
  );
}

/**
 * A linha do cartão: o que falta fazer neste negócio, uma coisa só. A ordem é a da
 * urgência: tarefa vencida, cliente esperando, próxima tarefa, negócio parado, a IA
 * atendendo e, por fim, a data prevista. Em coral quando alguém precisa agir.
 */
export function LinhaDoCard({ lead, parado, agora }: { lead: Lead; parado: string | null; agora: Date }) {
  const t = useT();
  const escrita = useDataEscrita();
  const proxima = lead.tarefas?.proxima ?? null;
  const atrasada = proxima?.atrasada === true;
  const conversa = lead.conversa ?? null;
  const espera =
    lead.status === "open" && conversa?.quem && conversa.fita?.some((p) => p.cor === "esperando")
      ? conversa.esperando_desde
        ? t("Espera resposta há {tempo}").replace("{tempo}", duracaoCurtaDaEspera(conversa.esperando_desde, agora, t))
        : t("Espera resposta")
      : null;
  const encerrado =
    lead.status === "won"
      ? lead.closed_at
        ? t("Ganho em {data}").replace("{data}", escrita(lead.closed_at))
        : t("Ganho")
      : lead.status === "lost"
        ? lead.lost_reason
          ? t(rotuloDoMotivoDePerda(lead.lost_reason))
          : t("Perdido")
        : null;
  const quando = proxima?.due_date ? escrita(proxima.due_date, { hora: true, perto: true }) : null;

  const [texto, urgente] = encerrado
    ? [encerrado, false]
    : atrasada && proxima
      ? [proxima.titulo, true]
      : espera
        ? [espera, true]
        : proxima
          ? [proxima.titulo, false]
          : parado
            ? [parado, true]
            : conversa?.quem === "automatico"
              ? [t("A IA está atendendo"), false]
              : lead.expected_close_date
                ? [t("Fecha em {data}").replace("{data}", escrita(diaSemHora(lead.expected_close_date))), false]
                : [t("Sem próximo passo"), false];

  return (
    <p
      data-testid="proximo-passo-do-card"
      data-urgente={urgente ? "" : undefined}
      title={proxima && quando ? `${proxima.titulo}, ${quando}` : undefined}
      className={cn(
        "mt-[7px] line-clamp-2 text-[13.5px] leading-snug wrap-anywhere",
        urgente ? "font-semibold text-espera-texto" : "text-text-muted",
      )}
    >
      {texto}
      {urgente && atrasada && texto === proxima?.titulo ? <span className="sr-only"> ({t("atrasado")})</span> : null}
    </p>
  );
}

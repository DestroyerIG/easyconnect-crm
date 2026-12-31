"use client";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { dataDaFala } from "@/lib/inbox/data-da-fala";
import { useT } from "@/hooks/i18n/useT";
import { Trash } from "@/lib/ui/icons";
import type { Note } from "@/lib/types/messaging";

import { AudioPlayer } from "@/components/inbox/media/AudioPlayer";
import { DocumentCard } from "@/components/inbox/media/DocumentCard";
import { ImageMedia } from "@/components/inbox/media/ImageMedia";
import { MediaUnavailable } from "@/components/inbox/media/MediaUnavailable";
import { VideoMedia } from "@/components/inbox/media/VideoMedia";
import { TextoComLinks } from "@/components/inbox/TextoComLinks";
import { kindFromMime } from "@/lib/messaging/media/upload-validation";
import { partesDoCorpo } from "@/lib/notifications/mentions";

/**
 * O anexo da nota interna (#1863, F3).
 *
 * A URL é a da ROTA DA NOTA, não a de mensagem: `/notes/{id}/media` devolve um
 * 302 para signed URL de 60 s no bucket `internal-media`. Um anexo de nota não
 * tem `messages.id`, e servir pela rota de mensagem seria servir pelo caminho
 * que leva ao cliente.
 *
 * O tipo não vem do banco: `conversation_notes` guarda só o mime GRAVADO, e
 * `kindFromMime` é o MESMO corte que decidiu se o upload era aceito — o que
 * renderiza é necessariamente o que passou pela validação. Mime que a função não
 * conhece cai em documento, o fallback que sempre dá para baixar o arquivo.
 *
 * ─── O anexo que o PRAZO apagou (#3756) ──────────────────────────────────────
 *
 * A retenção por idade da 0572 zera os três ponteiros da nota, e até aqui o
 * "sem caminho" era lido como "nota só de texto": o operador lia a nota e não
 * sabia que ali havia um arquivo. A mensagem já tinha o seu aviso desde a 0557;
 * a nota passa a ter o equivalente, no lugar do anexo e no MESMO desenho — o
 * `MediaUnavailable` que a bolha usa (`MessageBubble`, ramo `mediaExpirada`),
 * não um segundo cartão inventado aqui: dois avisos para a mesma política
 * ensinariam dois vocabulários. A marca (`media_expired_at`, com os dias que a
 * política tinha no instante da remoção) é o que distingue os dois casos: sem
 * ela, nota apagada e nota que nunca teve anexo são a mesma coisa.
 */
export function NoteMedia({ note }: { note: Note }) {
  const t = useT();
  if (!note.media_storage_path) {
    // O aviso carrega os DIAS, como o da mensagem: "por política" sem o número
    // é promessa sem medida. Nota marcada por uma versão que não gravava os
    // dias (ou marca sem valor) cai no texto genérico, nunca em erro.
    if (!note.media_expired_at) return null; // nota só de texto
    const aviso =
      typeof note.media_retention_days === "number"
        ? t("Anexo da nota apagado pela política de retenção ({n} dias)").replace(
            "{n}",
            String(note.media_retention_days),
          )
        : t("Anexo da nota apagado pela política de retenção.");
    return (
      <div className="mt-1.5">
        <MediaUnavailable detalhe={aviso} />
      </div>
    );
  }
  const src = `/api/v1/conversations/${note.conversation_id}/notes/${note.id}/media`;
  switch (kindFromMime(note.media_mime ?? "") ?? "document") {
    case "image":
      return (
        <div className="mt-1.5">
          <ImageMedia messageId={note.id} src={src} alt={t("Imagem da nota interna")} />
        </div>
      );
    case "video":
      return (
        <div className="mt-1.5">
          <VideoMedia messageId={note.id} src={src} />
        </div>
      );
    case "audio":
      return (
        <div className="mt-1.5">
          <AudioPlayer messageId={note.id} src={src} isOutbound={false} />
        </div>
      );
    default:
      return (
        <div className="mt-1.5">
          <DocumentCard
            messageId={note.id}
            src={src}
            mime={note.media_mime}
            sizeBytes={note.media_size_bytes}
            storagePath={note.media_storage_path}
            isOutbound={false}
          />
        </div>
      );
  }
}

interface Props {
  note: Note;
  onDelete?: () => void;
}

/** Onda 5.2: nota interna inline no thread — nunca vai ao cliente, destaque âmbar (token `warning`). */
export function NoteCard({ note, onDelete }: Props) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const time = dataDaFala(note.created_at, new Date(), localeDaData, t);

  return (
    // Design "Órbita": a `.msg--note` do protótipo — a linha "Fulana · Nota
    // interna · só o time vê" FORA do balão, em âmbar, e o balão listrado de
    // borda tracejada ocupando a largura do fio.
    <div className="quina-p w-fit max-w-[80%] min-w-0 self-center border border-dashed border-[#a9b7da] bg-[#eef1f9] px-4 py-2.5 text-[15px] leading-[1.45] text-text max-md:max-w-[92%] dark:border-[#41559b] dark:bg-[#1e2c61]">
      <b className="block text-[13.5px] font-semibold text-text-muted">{t("Nota para a equipe")}</b>
      <NoteMedia note={note} />
      {note.body && (
        <p className="inline whitespace-pre-wrap wrap-anywhere">
          {partesDoCorpo(note.body).map((parte, i) =>
            parte.mencao ? (
              <span key={i} className="rounded-sm bg-cta-leve px-0.5 font-semibold text-cta-forte">
                {`@${parte.mencao.nome}`}
              </span>
            ) : (
              <span key={i}><TextoComLinks texto={parte.texto} /></span>
            ),
          )}
        </p>
      )}{" "}
      <span className="text-[13.5px] text-text-muted">
        {note.created_by_name ?? t("Alguém")}, {time}
      </span>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="ml-1.5 inline-grid size-6 place-items-center rounded-md align-middle text-text-muted hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-1 pointer-coarse:size-11"
          aria-label={t("Excluir nota")}
        >
          <Trash size={14} weight="bold" />
        </button>
      )}
    </div>
  );
}

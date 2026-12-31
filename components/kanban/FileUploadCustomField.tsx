"use client";

import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { useT } from "@/hooks/i18n/useT";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NOME_DO_CAMPO } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { FileText, Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LeadAttachment } from "@/app/api/v1/leads/[id]/attachments/route";

interface Props {
  fieldKey: string;
  label: string;
  required?: boolean;
  leadId?: string;
  /**
   * Só AVISA a lista atual (o diálogo de campos obrigatórios a usa para liberar
   * o botão). Nunca é para gravar em `custom_fields`: a fonte da verdade é
   * `crm_lead_attachments`, e é ela que a régua de etapa conta no servidor.
   */
  onChange?: (files: LeadAttachment[]) => void;
  disabled?: boolean;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export function FileUploadCustomField({
  fieldKey,
  label,
  required = false,
  leadId,
  onChange,
  disabled = false,
}: Props) {
  const t = useT();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<LeadAttachment | null>(null);

  const [files, setFiles] = useState<LeadAttachment[]>([]);
  const avisar = useRef(onChange);
  useEffect(() => {
    avisar.current = onChange;
  });
  useEffect(() => {
    avisar.current?.(files);
  }, [files]);

  // A lista vem SEMPRE da tabela: o componente não recebe valor de fora.
  useEffect(() => {
    if (!leadId) return;

    let cancelado = false;
    async function carregarAnexos() {
      try {
        const res = await fetch(
          `/api/v1/leads/${leadId}/attachments?field_key=${encodeURIComponent(fieldKey)}`,
        );
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json();
        if (!cancelado) setFiles((json.data?.files ?? []) as LeadAttachment[]);
      } catch {
        if (!cancelado) toast.error(t("Não foi possível carregar os anexos."));
      }
    }
    void carregarAnexos();
    return () => {
      cancelado = true;
    };
  }, [leadId, fieldKey, t]);

  async function uploadFiles(selectedFiles: File[]) {
    if (selectedFiles.length === 0) return;

    if (!leadId) {
      toast.error(t("Salve o negócio antes de anexar arquivos."));
      return;
    }

    setIsUploading(true);
    let currentList = [...files];

    try {
      for (const selectedFile of selectedFiles) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("field_key", fieldKey);

        const res = await fetch(`/api/v1/leads/${leadId}/attachments`, {
          method: "POST",
          body: formData,
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = json.error?.message || json.message || t("Falha ao subir arquivo.");
          throw new Error(msg);
        }

        currentList = json.data?.files || [...currentList, json.data?.attachment];
        setFiles(currentList);
      }

      toast.success(
        selectedFiles.length === 1
          ? t("Arquivo anexado.")
          : t("{n} arquivos anexados.").replace("{n}", () => String(selectedFiles.length)),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("Erro desconhecido");
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = "";
    if (selectedFiles.length > 0) {
      void uploadFiles(selectedFiles);
    }
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isUploading) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || isUploading) return;

    const droppedFiles = Array.from(e.dataTransfer.files || []);
    if (droppedFiles.length > 0) {
      void uploadFiles(droppedFiles);
    }
  }

  async function handleRemove(attachmentId: string) {
    if (disabled || isUploading) return;

    if (leadId) {
      try {
        const res = await fetch(`/api/v1/leads/${leadId}/attachments`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ field_key: fieldKey, attachment_id: attachmentId }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = json.error?.message || json.message || t("Falha ao remover arquivo.");
          throw new Error(msg);
        }
        setFiles(json.data?.files || files.filter((f) => f.id !== attachmentId));
        toast.success(t("Arquivo removido."));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("Erro ao remover."));
      }
    }
  }

  const enderecoDe = (file: LeadAttachment) =>
    file.url || (leadId ? `/api/v1/leads/${leadId}/attachments/${file.id}/media` : "");
  const idDoCampo = `arquivo-${fieldKey}`;

  return (
    <div
      onDragOver={handleDragOver}
      onDragEnter={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="grid min-w-0 gap-2 md:col-span-2"
    >
      {label && (
        <p className={cn(NOME_DO_CAMPO, "mb-0")}>
          {label}
          {!required && ` (${t("opcional")})`}
        </p>
      )}

      {files.length > 0 && (
        <ul>
          {files.map((file) => {
            const fileUrl = enderecoDe(file);
            const daParaVer = file.type?.startsWith("image/") || file.type === "application/pdf";
            return (
              <li
                key={file.id}
                className="flex min-h-[56px] flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2 last:border-b-0"
              >
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block font-semibold wrap-anywhere">{file.name}</span>
                  <span className="block text-sm text-text-muted">{formatBytes(file.size)}</span>
                </span>
                <span className="flex flex-none items-center gap-1">
                  {daParaVer && fileUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="max-md:min-h-11"
                      onClick={() => setPreviewAttachment({ ...file, url: fileUrl })}
                    >
                      {t("Ver")}
                    </Button>
                  )}
                  {fileUrl && (
                    <Button asChild variant="ghost" size="sm" className="max-md:min-h-11">
                      <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                        {t("Abrir")}
                      </a>
                    </Button>
                  )}
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => handleRemove(file.id)}
                      className="grid size-9 place-items-center rounded-sm text-error-fg hover:bg-error-bg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:size-11"
                      aria-label={t("Remover arquivo")}
                      title={t("Remover arquivo")}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {!disabled && (
        <div>
          <input
            id={idDoCampo}
            ref={fileInputRef}
            type="file"
            multiple
            accept="application/pdf,image/png,image/jpeg,image/webp,image/jpg"
            className="peer sr-only"
            aria-label={label || t("Arquivos")}
            onChange={handleFileSelected}
            disabled={isUploading}
          />
          <label
            htmlFor={idDoCampo}
            className={cn(
              "quina grid min-h-[92px] cursor-pointer place-content-center justify-items-center border-2 border-dashed border-accent-300 bg-accent-50 px-4 py-4 text-center peer-focus-visible:ring-2 peer-focus-visible:ring-ring hover:bg-cta-leve dark:border-border-control dark:bg-accent-soft",
              isDragging && "border-cta bg-cta-leve",
              isUploading && "cursor-wait opacity-60",
            )}
          >
            <b className="flex items-center gap-2 font-display text-lg leading-tight font-semibold text-cta-forte">
              {isUploading && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {isUploading
                ? t("Enviando…")
                : isDragging
                  ? t("Solte aqui")
                  : files.length > 0
                    ? t("Escolher mais arquivos")
                    : t("Escolher arquivos")}
            </b>
            <small className="text-sm text-text-muted">{t("Ou arraste até aqui. PDF ou imagem, até 50 MB.")}</small>
          </label>
        </div>
      )}

      <Dialog open={!!previewAttachment} onOpenChange={(aberto) => !aberto && setPreviewAttachment(null)}>
        <DialogContent className="flex max-h-[92dvh] max-w-4xl flex-col" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{previewAttachment?.name}</DialogTitle>
          </DialogHeader>
          <div className="flex min-h-[50vh] w-full flex-1 items-center justify-center overflow-auto">
            {previewAttachment?.type?.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewAttachment.url}
                alt={previewAttachment.name}
                className="max-h-[70vh] w-auto max-w-full object-contain"
              />
            ) : previewAttachment?.type === "application/pdf" ? (
              <iframe src={previewAttachment.url} title={previewAttachment.name} className="h-[70vh] w-full border-0" />
            ) : (
              <p className="flex items-center gap-2 text-text-muted">
                <FileText className="size-5" aria-hidden />
                {t("Não dá para ver este tipo de arquivo aqui. Baixe para abrir.")}
              </p>
            )}
          </div>
          {previewAttachment?.url && (
            <DialogFooter>
              <Button asChild variant="outline">
                <a href={previewAttachment.url} download={previewAttachment.name}>
                  {t("Baixar")}
                </a>
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";
import { useState } from "react";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/types";
import { Warning } from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";
import {
  capabilitiesOf,
  DEFAULT_CHANNEL_PROVIDER,
  transportaMensagem,
  type ChannelProvider,
} from "@/lib/channels/capabilities";
import { channelLabel, useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useImportWhatsAppLabels } from "@/hooks/contacts/useImportWhatsAppLabels";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

/**
 * "Importar etiquetas do WhatsApp" (#5296, saída 3): lê as etiquetas do
 * WhatsApp Business pela conexão pareada e SOMA aos contatos que já existem.
 *
 * Fica ao lado de "Sincronizar agenda" e "Importar CSV" porque os três são a
 * mesma intenção — trazer base de fora. A diferença é a origem: aqui é a
 * etiqueta que a pessoa já organizou no aplicativo.
 *
 * O gesto só é oferecido a canal que declara `whatsappLabels` (capability, não
 * provider — invariante 1 da doutrina). O resumo fica no diálogo, não em toast:
 * "quantas etiquetas, quantos contatos, quantas conversas sem contato" é a
 * resposta de "o que aconteceu com a minha base?" e some rápido demais.
 */
export function ImportWhatsAppLabelsDialog({ open, onOpenChange }: Props) {
  const t = useT();
  const canais = useChannelSessions({ enabled: open });
  const importar = useImportWhatsAppLabels();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [resumo, setResumo] = useState<Awaited<ReturnType<typeof importar.mutateAsync>> | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  // `transportaMensagem` primeiro porque `capabilitiesOf` LANÇA para canal que
  // não conversa (linha de voz) — lançar dentro do render derrubaria o diálogo.
  const conectados = (canais.data ?? []).filter(
    (c) =>
      transportaMensagem(c.provider) &&
      capabilitiesOf((c.provider ?? DEFAULT_CHANNEL_PROVIDER) as ChannelProvider).whatsappLabels &&
      c.status === "WORKING",
  );
  const numero = escolhido ?? conectados[0]?.id ?? null;

  function reset() {
    setResumo(null);
    setFalha(null);
    setEscolhido(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!numero) return;
    setFalha(null);
    try {
      setResumo(await importar.mutateAsync(numero));
    } catch (err) {
      const mensagem = err instanceof ApiError ? err.message : t("Não foi possível importar as etiquetas agora.");
      setFalha(mensagem);
      toast.error(mensagem);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Trazer etiquetas do WhatsApp Business")}</DialogTitle>
          <DialogDescription>
            {t(
              "Vale para quem já está no CRM. Nada muda no WhatsApp.",
            )}
          </DialogDescription>
        </DialogHeader>

        {falha && (
          <div role="alert" className="quina-p flex items-start gap-2 bg-error-bg px-4 py-3">
            <Warning size={18} weight="duotone" aria-hidden className="mt-0.5 shrink-0 text-error-fg" />
            <p>{falha}</p>
          </div>
        )}

        {!resumo && (
          <form onSubmit={onSubmit} className="space-y-4">
            {canais.isLoading ? (
              <Skeleton className="h-11 w-full" />
            ) : canais.isError ? (
              <p className="text-error-fg">{t("Não foi possível carregar seus números conectados.")}</p>
            ) : conectados.length === 0 ? (
              <p className="text-text-muted">
                {t("Nenhum número conectado pelo aplicativo. Conecte um número em Conexões para trazer as etiquetas.")}
              </p>
            ) : (
              <>
                {conectados.length > 1 ? (
                  <Select value={numero ?? undefined} onValueChange={(v) => setEscolhido(v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={t("Escolha o número")} />
                    </SelectTrigger>
                    <SelectContent>
                      {conectados.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {channelLabel(c, t)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-text-muted">
                    {t("Número")} {channelLabel(conectados[0]!, t)}
                  </p>
                )}
              </>
            )}
            {/* O limite fica no caminho do clique, não escondido na descrição:
                quem espera "trazer a base" precisa saber que contato novo não
                nasce aqui. */}
            <p role="note">{t("Quem ainda não é contato fica de fora. Traga essas pessoas antes, por planilha ou pela agenda.")}</p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={importar.isPending}>
                {t("Cancelar")}
              </Button>
              <Button type="submit" disabled={!numero || importar.isPending || canais.isLoading}>
                {importar.isPending ? t("Trazendo…") : t("Trazer etiquetas")}
              </Button>
            </DialogFooter>
          </form>
        )}

        {resumo && (
          <div className="space-y-3">
            <div className="grid gap-1.5" data-testid="resumo-das-etiquetas-do-whatsapp">
              <span>
                {resumo.etiquetas_lidas} {t("etiqueta(s) lida(s)")}
              </span>
              <span>
                {resumo.etiquetas_importadas} {t("etiqueta(s) de negócio")}
              </span>
              <span>
                {resumo.conversas_lidas} {t("conversa(s) lida(s)")}
              </span>
              <span className="font-semibold">
                {resumo.contatos_com_etiqueta} {t("contato(s) com etiqueta acrescentada")}
              </span>
              <span>
                {resumo.etiquetas_acrescentadas} {t("etiqueta(s) acrescentada(s)")}
              </span>
              {resumo.sem_contato > 0 && (
                <span>
                  {resumo.sem_contato} {t("conversa(s) sem contato no CRM")}
                </span>
              )}
            </div>
            {resumo.etiquetas_importadas === 0 && (
              <p className="text-text-muted">
                {t("Nenhuma etiqueta do WhatsApp Business encontrada neste número.")}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={reset}>
                {t("Trazer de novo")}
              </Button>
              <Button type="button" onClick={() => onOpenChange(false)}>
                {t("Concluir")}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

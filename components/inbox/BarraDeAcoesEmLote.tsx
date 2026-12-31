"use client";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useT } from "@/hooks/i18n/useT";
import { Check } from "@/lib/ui/icons";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

interface Props {
  /** Quantas conversas estão marcadas. Zero = a barra não existe. */
  quantidade: number;
  pendente: boolean;
  onFechar: () => void;
  onArquivar: () => void;
  onMarcarComoLida: () => void;
  onPausarIa: () => void;
  onDevolverAoAutomatico: () => void;
  /** Abre o diálogo de destino e devolve `(to_user_id, reason)`. */
  onTransferir: (toUserId: string, reason?: string) => void;
  /** Quem foi escolhido, para conferir antes de agir em todos. */
  nomes?: string[];
  /** No celular as ações ficam embaixo da lista, em duas colunas. */
  compacta?: boolean;
  /**
   * O "Etiquetar" (`EtiquetarConversasEmLote`), ao lado de "Marcar como lida".
   * Vem montado de fora porque a etiqueta é do contato: quem conhece os
   * contatos das conversas marcadas é a Inbox, e a barra continua só delegando.
   */
  etiquetar?: ReactNode;
}

/**
 * A barra de ações do lote da Inbox (#2484, fatia F1).
 *
 * Ela SÓ EXISTE com seleção: `quantidade === 0` devolve `null`. Uma barra
 * permanente ocuparia a única linha estreita da lista ensinando o olho a
 * ignorá-la — e é justamente a área onde moram as ações de risco.
 *
 * Fechar e Marcar como lida ficam na frente: são os dois gestos do relato da
 * issue ("fechar e abrir toda hora está complicado"). Arquivar, Pausar IA,
 * Devolver para a IA e Transferir para… moram no "Mais ações" — a coluna
 * da lista tem ~380px, e sete botões lado a lado não caberiam sem quebrar o
 * layout na largura mais apertada.
 *
 * A organização NÃO passa por aqui: a rota de lote lê a org da sessão. Esta
 * barra só escolhe a ação e os ids já marcados.
 */
export function BarraDeAcoesEmLote({
  quantidade,
  pendente,
  onFechar,
  onArquivar,
  onMarcarComoLida,
  onPausarIa,
  onDevolverAoAutomatico,
  onTransferir,
  nomes = [],
  compacta = false,
  etiquetar,
}: Props) {
  const t = useT();
  const [transferirAberto, setTransferirAberto] = useState(false);
  const [destino, setDestino] = useState("");
  const [motivo, setMotivo] = useState("");
  const membros = useAssignableMembers(transferirAberto);
  const lista = membros.data ?? [];

  if (quantidade === 0) return null;

  const confirmarTransferencia = () => {
    if (!destino) {
      toast.error(t("Escolha para quem transferir."));
      return;
    }
    onTransferir(destino, motivo.trim() || undefined);
    setTransferirAberto(false);
    setDestino("");
    setMotivo("");
  };

  return (
    <section
      data-testid="barra-de-acoes-em-lote"
      aria-label={t("Ações em lote")}
      className={
        compacta
          ? "shrink-0 border-t border-border bg-surface px-4 py-3"
          : "grid h-full content-center justify-items-start gap-3.5 px-[8%] py-10"
      }
    >
      {!compacta && (
        <>
          <h2 className="font-display text-[44px] leading-none font-semibold">
            {quantidade === 1 ? t("1 conversa") : `${quantidade} ${t("conversas")}`}
          </h2>
          {nomes.length > 0 && <p className="text-text-muted">{nomes.join(", ")}</p>}
        </>
      )}
      <div className={compacta ? "grid grid-cols-2 gap-2 [&>button]:w-full [&>button]:px-2" : "flex max-w-[460px] flex-wrap gap-2.5"}>
        <Button disabled={pendente} onClick={() => setTransferirAberto(true)} data-testid="lote-transferir">
          {t("Transferir")}
        </Button>
        {etiquetar}
        <Button variant="outline" disabled={pendente} onClick={onMarcarComoLida} data-testid="lote-marcar-como-lida">
          {t("Marcar como lidas")}
        </Button>
        <Button variant="outline" disabled={pendente} onClick={onPausarIa} data-testid="lote-pausar-ia">
          {t("Pausar a IA")}
        </Button>
        <Button variant="outline" disabled={pendente} onClick={onDevolverAoAutomatico} data-testid="lote-devolver-ao-automatico">
          {t("Devolver para a IA")}
        </Button>
        <Button variant="outline" disabled={pendente} onClick={onFechar} data-testid="lote-fechar">
          {t("Fechar")}
        </Button>
        <Button variant="outline" disabled={pendente} onClick={onArquivar} data-testid="lote-arquivar">
          {t("Arquivar")}
        </Button>
      </div>
      <Dialog
        open={transferirAberto}
        onOpenChange={(v) => {
          setTransferirAberto(v);
          if (!v) {
            setDestino("");
            setMotivo("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {quantidade === 1
                ? t("Transferir 1 conversa")
                : t("Transferir {n} conversas").replace("{n}", String(quantidade))}
            </DialogTitle>
            <DialogDescription>
              {t("A pessoa vira responsável por todas na hora.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="lote-destino">{t("Para quem")}</Label>
              <Select value={destino} onValueChange={setDestino}>
                <SelectTrigger id="lote-destino">
                  <SelectValue placeholder={t("Escolha um atendente")} />
                </SelectTrigger>
                <SelectContent>
                  {lista.map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>
                      {rotuloDoMembro(m, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!membros.isLoading && lista.length === 0 && (
                <p className="text-xs text-text-subtle">
                  {t("Nenhum atendente disponível para transferir.")}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lote-motivo">{t("Motivo (opcional)")}</Label>
              <Textarea
                id="lote-motivo"
                value={motivo}
                maxLength={500}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferirAberto(false)}>
              {t("Cancelar")}
            </Button>
            <Button
              onClick={confirmarTransferencia}
              disabled={pendente || destino.length === 0}
              data-testid="lote-transferir-confirmar"
            >
              <Check size={14} className="mr-1.5" aria-hidden />
              {t("Transferir")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** A tira escura no topo da lista enquanto se escolhe: quantas, e a saída. */
export function BarraDaSelecao({ quantidade, onLimpar }: { quantidade: number; onLimpar: () => void }) {
  const t = useT();
  return (
    <div className="flex min-h-[60px] shrink-0 items-center justify-between gap-3 bg-accent-950 px-4 py-2.5 text-white" role="status">
      <b className="font-[650]">
        {quantidade === 0
          ? t("Toque nas conversas")
          : quantidade === 1
            ? t("1 selecionada")
            : `${quantidade} ${t("selecionadas")}`}
      </b>
      <button
        type="button"
        onClick={onLimpar}
        data-testid="lote-limpar"
        className="min-h-8 rounded-sm font-semibold text-[#aee9ff] underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white max-md:min-h-11"
      >
        {quantidade === 0 ? t("Sair") : t("Limpar")}
      </button>
    </div>
  );
}

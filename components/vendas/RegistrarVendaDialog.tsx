"use client";

/**
 * "Registrar venda" — valor, data, tags e observação.
 *
 * Abre do botão "+" do card do funil e da seção "Vendas" do negócio (no funil e
 * no Inbox). A venda conta no painel de vendas em qualquer etapa do card, e o
 * mesmo negócio aceita várias (recompra). A data vem preenchida com HOJE, no
 * calendário do aparelho, e pode ser trocada para registrar uma venda antiga.
 *
 * As tags são digitadas separadas por vírgula e normalizadas pelo servidor (a
 * mesma régua das tags do contato): o que a prévia mostra é o que o filtro do
 * painel vai casar.
 */
import { useRef, useState } from "react";
import { toast } from "sonner";

import { CampoDeDinheiro } from "@/components/kanban/CampoDeDinheiro";
import { CAMPO, Campo, MaisOpcoes } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import { useRegistrarVenda } from "@/hooks/vendas/useVendasRegistradas";
import { normalizarTags } from "@/lib/contacts/tag-normalizada";
import { parseReaisToCents } from "@/lib/money";

/** "Atacado, recompra ,  VIP" → as tags como o servidor vai gravar. */
export function tagsDoTexto(texto: string): string[] {
  return normalizarTags(texto.split(","));
}

/** Hoje no calendário do aparelho, em AAAA-MM-DD. */
export function hojeNoAparelho(agora: Date = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  /** O nome do negócio, para a janela dizer de quem é a venda. */
  titulo?: string | null;
  moeda?: string;
  /** Depois de gravar — para quem mostra o valor fora do TanStack Query (o Inbox). */
  aoRegistrar?: () => void;
}

export function RegistrarVendaDialog({ open, onOpenChange, leadId, titulo, moeda = "BRL", aoRegistrar }: Props) {
  const t = useT();
  const registrar = useRegistrarVenda();
  const [valor, setValor] = useState("");
  // Hoje, lido quando a JANELA nasce: quem a usa monta este componente só
  // depois do clique (nunca na primeira renderização da página), então não há
  // HTML do servidor para discordar.
  const [data, setData] = useState(() => hojeNoAparelho());
  const [tags, setTags] = useState("");
  const [observacao, setObservacao] = useState("");

  // Reaberta sem desmontar: começa de novo, com a data de hoje.
  function aoMudarAberto(proximo: boolean) {
    if (proximo) {
      setValor("");
      setData(hojeNoAparelho());
      setTags("");
      setObservacao("");
    }
    onOpenChange(proximo);
  }

  const valorCents = parseReaisToCents(valor, moeda);
  const valido = valorCents !== null && valorCents > 0 && data !== "";

  // Trava de verdade contra dois cliques no mesmo instante: `isPending` só muda
  // no próximo render, e o segundo clique ainda lê o valor velho.
  const enviando = useRef(false);

  async function salvar() {
    if (!valido || registrar.isPending || enviando.current) return;
    enviando.current = true;
    try {
      await registrar.mutateAsync({
        lead_id: leadId,
        valor_cents: valorCents,
        data,
        tags: tagsDoTexto(tags),
        ...(observacao.trim() ? { observacao: observacao.trim() } : {}),
      });
      toast.success(t("Venda registrada."));
      aoRegistrar?.();
      onOpenChange(false);
    } catch {
      // o erro já virou toast em `useRegistrarVenda`
    } finally {
      enviando.current = false;
    }
  }

  const previa = tagsDoTexto(tags);

  return (
    <Dialog open={open} onOpenChange={aoMudarAberto}>
      <DialogContent data-testid="registrar-venda">
        <DialogHeader>
          <DialogTitle>{t("Registrar venda")}</DialogTitle>
          <DialogDescription>
            {titulo && <span className="block font-semibold text-text wrap-anywhere">{titulo}</span>}
            {t("Entra no faturamento do mês da venda.")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          <Campo nome={t("O que foi vendido")} para="observacao-da-venda" opcional>
            <input
              id="observacao-da-venda"
              className={CAMPO}
              maxLength={500}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
            />
          </Campo>
          <Campo nome={t("Valor")} para="valor-da-venda">
            <CampoDeDinheiro
              id="valor-da-venda"
              moeda={moeda}
              value={valor}
              onChange={(e) => setValor(e.target.value)}
            />
          </Campo>
          <Campo nome={t("Data")} para="data-da-venda">
            <input
              id="data-da-venda"
              type="date"
              className={CAMPO}
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </Campo>
          <MaisOpcoes>
            <Campo nome={t("Etiquetas")} para="tags-da-venda" opcional>
              <input
                id="tags-da-venda"
                className={CAMPO}
                placeholder={t("Separe por vírgula")}
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </Campo>
            {previa.length > 0 && (
              <div className="-mt-2 flex flex-wrap gap-1.5" data-testid="previa-das-tags">
                {previa.map((tag) => (
                  <span key={tag} className="rounded-[3px_10px_3px_10px] bg-accent-50 px-2.5 py-0.5 text-sm font-semibold dark:bg-accent-soft">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </MaisOpcoes>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={registrar.isPending}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={!valido || registrar.isPending} data-testid="salvar-venda">
              {registrar.isPending ? t("Salvando…") : t("Registrar venda")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

/**
 * "NÃO É UMA VENDA" (#4191): golpe, engano, fornecedor. O negócio sai dos relatórios e as
 * retomadas param, sem apagar nada. A janela tira; o aviso na página diz por quê e devolve.
 * A mesma função valida o motivo aqui e no servidor, para as duas frases não divergirem.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { Campo, CAMPO } from "@/components/tela/Campo";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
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
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import {
  MAX_MOTIVO_NAO_COMERCIAL,
  ehNaoComercial,
  recusaDoMotivoDoNaoComercial,
} from "@/lib/leads/elegibilidade-comercial";
import type { Lead } from "@/lib/types/leads";
import { cn } from "@/lib/utils";

type Classificado = Pick<Lead, "id" | "status" | "nao_comercial_em" | "nao_comercial_motivo">;

/** Uma escrita por vez, o erro na tela e as consultas que leem a classificação relidas. */
function useClassificar(leadId: string) {
  const t = useT();
  const qc = useQueryClient();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // `ocupado` só chega no próximo desenho, e dois cliques no mesmo instante dariam dois pedidos.
  const trava = useRef(false);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  async function enviar(motivo: string | null): Promise<boolean> {
    if (trava.current) return false;
    trava.current = true;
    setOcupado(true);
    setErro(null);
    const caminho = `/api/v1/leads/${leadId}/classificacao-comercial`;
    try {
      if (motivo === null) await apiClient.delete(caminho);
      else await apiClient.post(caminho, { motivo });
      for (const queryKey of [
        ["board"],
        ["timeline", leadId],
        ["leads-at-risk"],
        ["metrics"],
        ["previsao"],
        ["stage-win-rates"],
      ]) {
        void qc.invalidateQueries({ queryKey });
      }
      return true;
    } catch (e) {
      if (vivo.current) {
        // A frase do servidor já vem no idioma de quem pediu; sem envelope, não foi escrita para a tela.
        setErro(
          e instanceof ApiError && !e.semEnvelope
            ? e.message
            : t("Não foi possível confirmar o resultado. Recarregue antes de tentar novamente."),
        );
      }
      return false;
    } finally {
      trava.current = false;
      if (vivo.current) setOcupado(false);
    }
  }
  return { enviar, ocupado, erro };
}

function Erro({ texto }: { texto: string | null }) {
  return texto ? (
    <p role="alert" data-testid="classificacao-erro" className="text-error-fg">
      {texto}
    </p>
  ) : null;
}

/** A janela "Este contato não é uma venda?". */
export function ClassificarComoNaoVenda({
  lead,
  aoFechar,
  aoMudar,
}: {
  lead: Pick<Lead, "id">;
  aoFechar: () => void;
  aoMudar?: () => void;
}) {
  const t = useT();
  const [motivo, setMotivo] = useState("");
  const { enviar, ocupado, erro } = useClassificar(lead.id);
  const recusa = recusaDoMotivoDoNaoComercial(motivo);

  async function confirmar() {
    if (recusa !== null || !(await enviar(motivo))) return;
    aoFechar();
    aoMudar?.();
  }
  return (
    <Dialog open onOpenChange={(v) => !v && !ocupado && aoFechar()}>
      <DialogContent data-testid="classificacao-comercial">
        <DialogHeader>
          <DialogTitle>{t("Este contato não é uma venda?")}</DialogTitle>
          <DialogDescription>{t("O negócio sai dos relatórios e as retomadas param.")}</DialogDescription>
        </DialogHeader>
        <Campo nome={t("Por quê?")} para="motivo-nao-venda" ajuda={t("Nada é apagado, e você pode desfazer.")}>
          <textarea
            id="motivo-nao-venda"
            rows={3}
            value={motivo}
            disabled={ocupado}
            maxLength={MAX_MOTIVO_NAO_COMERCIAL}
            placeholder={t("Ex.: golpe, engano, fornecedor")}
            onChange={(e) => setMotivo(e.target.value)}
            className={cn(CAMPO, "block resize-y")}
          />
        </Campo>
        {motivo.trim() !== "" && recusa !== null && (
          <p role="status" className="text-sm text-text-muted">
            {t(recusa.mensagem)}
          </p>
        )}
        <Erro texto={erro} />
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={ocupado}>
            {t("Cancelar")}
          </Button>
          <Button onClick={() => void confirmar()} disabled={ocupado || recusa !== null}>
            {ocupado ? t("Salvando…") : t("Tirar das vendas")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** O aviso na página: por que o negócio está fora das vendas, e a volta. */
export function ClassificacaoComercial({
  lead,
  podeEditar,
  aoMudar,
}: {
  lead: Classificado;
  podeEditar: boolean;
  aoMudar?: () => void;
}) {
  const t = useT();
  const { enviar, ocupado, erro } = useClassificar(lead.id);
  if (!ehNaoComercial(lead)) return null;
  // Depois da anonimização o texto não é mais da equipe, e a volta não existe.
  const anonimizado = lead.nao_comercial_motivo === "anonimizado";
  return (
    <QuadroDaTela
      titulo={t("Fora das vendas")}
      aoLado={<Selo>{t("Não é uma venda")}</Selo>}
      data-testid="classificacao-comercial"
    >
      <p data-testid="classificacao-motivo" className="font-semibold wrap-anywhere">
        {anonimizado ? t("O motivo foi apagado com os dados do contato.") : lead.nao_comercial_motivo}
      </p>
      <p className="mt-1 text-text-muted">
        {anonimizado
          ? t("Os dados deste contato foram apagados, e o negócio não volta para as vendas.")
          : t("O negócio não entra nos relatórios e as retomadas dele estão paradas. Ao voltar, elas não recomeçam sozinhas.")}
      </p>
      <Erro texto={erro} />
      {podeEditar && !anonimizado && (
        <Button
          size="sm"
          variant="outline"
          className="mt-3.5"
          disabled={ocupado}
          onClick={() => void enviar(null).then((ok) => ok && aoMudar?.())}
        >
          {ocupado ? t("Salvando…") : t("Voltar para as vendas")}
        </Button>
      )}
    </QuadroDaTela>
  );
}

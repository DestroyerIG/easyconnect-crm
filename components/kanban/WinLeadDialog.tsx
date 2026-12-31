"use client";
import { useState } from "react";
import { useT } from "@/hooks/i18n/useT";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CAMPO, Campo } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { ApiError } from "@/lib/api/types";
import { useEditLead, useWinLead } from "@/hooks/kanban/useUpdateLead";
import { MOEDA_PADRAO, parseReaisToCents } from "@/lib/money";
import type { Lead } from "@/lib/types/leads";

import { CampoDeDinheiro, valorParaDigitar } from "./CampoDeDinheiro";

/**
 * "MARCAR COMO GANHO" PEDE O MOTIVO (issue #5181) — quando há o que perguntar.
 *
 * ─── Por que esta caixa existe ────────────────────────────────────────────
 *
 * O menu do card fechava o negócio com `mutate({ leadId })`: nenhuma pergunta.
 * Com `settings.won_reasons` cadastrado, a pessoa nem sabia que havia lista;
 * digitava nada, e o servidor — que já era dono da régua — recusava depois com
 * `required_fields_missing` (motivo faltando) ou `won_reason_invalid` (motivo
 * fora da lista), na altura em que ela já tinha clicado. E mais: com a lista
 * cadastrada, o ganho por este caminho NUNCA acertava o vocabulário do funil,
 * porque o corpo ia sem `won_reason`.
 *
 * ─── O que ele NÃO decide ─────────────────────────────────────────────────
 *
 * Não torna nada obrigatório: quem decide isso é `settings.won_reason_required`
 * no funil, e a caixa só se abre quando ele está ligado ou quando o funil tem
 * lista (`useRegraDoMotivoDeGanho`). Funil sem lista e sem obrigatoriedade
 * continua fechando em um clique, sem janela nenhuma — o caminho "nada mudou".
 *
 * Não valida vocabulário: a lista que ele mostra É a do funil, mas quem aceita
 * ou recusa o valor é o servidor. A recusa dele (`won_reason_invalid`) volta
 * como mensagem DENTRO da caixa, ao lado da lista que a pessoa precisa reler —
 * nunca como toast genérico, que some justamente quando ela precisa da lista.
 */
interface WinLeadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  pipelineId: string;
  /** O negócio na confirmação — o card pode ter título igual ao do vizinho. */
  leadLabel?: string;
  /** `settings.won_reasons`: vazio é TEXTO LIVRE, o comportamento do servidor. */
  motivos: string[];
  /** `settings.won_reason_required`: só com ele a caixa não aceita ficar vazia. */
  exigido: boolean;
  /** Depois de gravar — para quem mora fora do quadro recarregar o que mostra. */
  onGanho?: () => void;
  /**
   * Modo FORA DO QUADRO (#5181, item 2): quem chamou executa a escrita.
   *
   * O Inbox move o negócio para a etapa de ganho pelo `POST /leads/[id]/move`
   * — a MESMA escrita do quadro, que grava o motivo na linha e emite
   * `lead.stage_changed`. Fechar pelo `/win` perderia esse evento. Ausente =
   * o `/win` de sempre, que é o caminho do menu do card.
   */
  onConfirm?: (wonReason: string) => void | Promise<void>;
  /**
   * O valor do negócio, para a pergunta "Valor final". Ausente, a janela só pede
   * o motivo. Com venda registrada o campo não aparece: ali o valor é a soma das
   * vendas, calculada pelo banco.
   */
  valor?: Pick<Lead, "value_cents" | "currency" | "valor_pelas_vendas">;
}

/** O mesmo teto do schema do motivo (`won_reason: z.string().max(500)`). */
const MAX_LEN = 500;

/**
 * A frase da recusa que a caixa mostra.
 *
 * O texto vem DA ROTA (#5181, item 3): ela conhece a lista aceita agora, e é
 * ela que acabou de recusar o valor. `ApiError` sem `message` usa o próprio
 * código (`super(message ?? code)`) e resposta sem envelope pode ser HTML —
 * nenhum dos dois serve para quem está na tela; aí volta a frase localizada.
 */
function mensagemDaRecusa(erro: ApiError, fallback: string): string {
  const texto = erro.message.trim();
  return texto.length > 0 && texto !== erro.code && !erro.semEnvelope ? texto : fallback;
}

export function WinLeadDialog({
  open,
  onOpenChange,
  leadId,
  pipelineId,
  leadLabel,
  motivos,
  exigido,
  onGanho,
  onConfirm,
  valor,
}: WinLeadDialogProps) {
  const t = useT();
  const [motivoDaLista, setMotivoDaLista] = useState("");
  const [textoLivre, setTextoLivre] = useState("");
  const [recusa, setRecusa] = useState<string | null>(null);
  const [enviandoPeloChamador, setEnviandoPeloChamador] = useState(false);

  const moeda = valor?.currency ?? MOEDA_PADRAO;
  const [valorFinal, setValorFinal] = useState<string | null>(null);
  const editar = useEditLead(pipelineId);
  const pedeValor = valor !== undefined && !valor.valor_pelas_vendas;
  const valorNaTela = valorFinal ?? valorParaDigitar(valor?.value_cents, moeda);
  const valorLido = parseReaisToCents(valorNaTela, moeda);
  const valorInvalido = pedeValor && valorNaTela.trim() !== "" && valorLido === null;

  const temLista = motivos.length > 0;
  /**
   * A ESCOLHA SÓ VALE ENQUANTO EXISTIR NA LISTA ATUAL (#5340).
   *
   * `motivoDaLista` é estado do CLIQUE; `motivos` é a lista do FUNIL, e o funil
   * muda por fora — outra pessoa edita, o quadro recarrega, e a lista que volta
   * já não tem o que estava marcado. Guardar a escolha antiga sem conferir a
   * prop deixava o rádio marcado num valor que o servidor acabou de recusar com
   * `won_reason_invalid`, com "Confirmar ganho" habilitado para repetir o 422.
   * Derivar da prop (em vez de só limpar no clique) é o que reconcilia o estado
   * local com a lista que a caixa está mostrando agora.
   */
  const escolhaDaLista =
    temLista && motivos.includes(motivoDaLista) ? motivoDaLista : "";
  // Com lista, o que vale é a escolha; sem lista, o texto digitado. O `trim` é
  // o mesmo do servidor (`recusaDeMotivoDoGanho` apara antes de comparar).
  const motivo = temLista ? escolhaDaLista : textoLivre.trim();

  const recusaLocalizada = t(
    "Este motivo de ganho não está na lista do funil. Escolha um dos motivos cadastrados.",
  );

  const mutation = useWinLead(pipelineId, {
    // A recusa é da CAIXA, não do toast: o texto é o mesmo da rota, para a
    // pessoa não achar que são dois problemas (`lib/leads/campos-exigidos.ts`).
    onMotivoRecusado: (erro) => setRecusa(mensagemDaRecusa(erro, recusaLocalizada)),
  });

  const emVoo = mutation.isPending || enviandoPeloChamador || editar.isPending;
  /**
   * Sem motivo só fecha onde ele é opcional. E, logo depois de uma recusa, nem aí:
   * a escolha que o servidor negou saiu da lista, e um segundo clique fecharia
   * sem motivo sem a pessoa perceber. Ela escolhe de novo primeiro.
   */
  const podeConfirmar =
    (motivo.length > 0 || (!exigido && !recusa)) && motivo.length <= MAX_LEN && !valorInvalido && !emVoo;

  /**
   * Fechar — por sucesso, "Cancelar" ou Escape — encerra ESTA tentativa.
   *
   * O painel do Inbox mantém o componente montado, então sem isto a recusa (e
   * a escolha) de uma tentativa antiga reaparecia na próxima abertura, antes
   * de a pessoa escolher qualquer coisa (#5181, revisão).
   */
  const limpar = () => {
    setRecusa(null);
    setMotivoDaLista("");
    setTextoLivre("");
    setValorFinal(null);
  };
  const aoMudarAberto = (aberto: boolean) => {
    if (!aberto) limpar();
    onOpenChange(aberto);
  };

  const fecharCom = async (wonReason?: string) => {
    const motivoFinal = wonReason ?? "";

    // O valor entra ANTES do ganho: é ele que o aviso de venda e os relatórios
    // leem. Se falhar, o hook avisa e o negócio não fecha com o número errado.
    if (pedeValor && valorFinal !== null && valorLido !== (valor?.value_cents ?? null)) {
      try {
        await editar.mutateAsync({ leadId, patch: { value_cents: valorLido } });
      } catch {
        return;
      }
    }

    if (onConfirm) {
      setEnviandoPeloChamador(true);
      try {
        await onConfirm(motivoFinal);
        aoMudarAberto(false);
        onGanho?.();
      } catch (erro) {
        if (erro instanceof ApiError && erro.code === "won_reason_invalid") {
          setRecusa(mensagemDaRecusa(erro, recusaLocalizada));
        } else {
          showApiError(erro);
        }
      } finally {
        setEnviandoPeloChamador(false);
      }
      return;
    }

    mutation.mutate(
      { leadId, ...(motivoFinal ? { wonReason: motivoFinal } : {}) },
      {
        onSuccess: () => {
          aoMudarAberto(false);
          onGanho?.();
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={aoMudarAberto}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Marcar como ganho")}</DialogTitle>
          <DialogDescription>
            {leadLabel && <span className="block font-semibold text-text wrap-anywhere">{leadLabel}</span>}
            {t("Parabéns! O que fez o cliente decidir?")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <Campo
            nome={t("Motivo")}
            para="won-reason"
            opcional={!exigido}
            ajuda={
              recusa ? (
                <span role="alert" className="text-error-fg">
                  {recusa}
                </span>
              ) : exigido ? (
                t("Este funil pede o motivo para fechar o negócio.")
              ) : undefined
            }
          >
            {temLista ? (
              <select
                id="won-reason"
                className={CAMPO}
                value={escolhaDaLista}
                onChange={(e) => {
                  setMotivoDaLista(e.target.value);
                  setRecusa(null);
                }}
              >
                <option value="" disabled={exigido}>
                  {exigido ? t("Escolha") : t("Sem motivo")}
                </option>
                {/* O rótulo é o texto do funil: dado, não interface — não se traduz. */}
                {motivos.map((opcao) => (
                  <option key={opcao} value={opcao}>
                    {opcao}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="won-reason"
                className={CAMPO}
                value={textoLivre}
                maxLength={MAX_LEN}
                onChange={(e) => {
                  setTextoLivre(e.target.value);
                  setRecusa(null);
                }}
              />
            )}
          </Campo>
          {pedeValor && (
            <Campo
              nome={t("Valor final")}
              para="won-value"
              ajuda={
                valorInvalido ? (
                  <span role="alert" className="text-error-fg">
                    {t("Valor inválido")}
                  </span>
                ) : undefined
              }
            >
              <CampoDeDinheiro
                id="won-value"
                moeda={moeda}
                aria-invalid={valorInvalido ? true : undefined}
                value={valorNaTela}
                onChange={(e) => setValorFinal(e.target.value)}
              />
            </Campo>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => aoMudarAberto(false)} disabled={emVoo}>
            {t("Cancelar")}
          </Button>
          <Button onClick={() => void fecharCom(motivo)} disabled={!podeConfirmar}>
            {emVoo ? t("Salvando…") : t("Confirmar ganho")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

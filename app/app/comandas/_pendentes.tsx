"use client";
/**
 * ATENDIMENTOS QUE ACONTECERAM E FICARAM SEM COMANDA.
 *
 * No sistema de origem, um agente externo disparava isto às 20h — e a medição
 * mostrou que era a única das 22 capacidades dele realmente viva. Aqui ela é uma
 * lista que alguém confere e fatura, que é o que ela sempre deveria ter sido.
 *
 * ⚠️ NADA VEM MARCADO. Faturar é irreversível (o desfazer é estorno, um por um),
 * e uma lista pré-marcada transforma "conferir" em "clicar em faturar". Quem
 * confere marca.
 *
 * ⚠️ O ATENDIMENTO SEM PREÇO APARECE, mas não pode ser marcado. Escondê-lo faria
 * o atendimento sumir das duas telas — não estaria aqui nem viraria comanda —, e
 * ninguém descobriria que ele existe. Aparecendo com o aviso, a pessoa sabe que
 * precisa abrir a comanda à mão ou pôr preço no serviço.
 */
import { useState } from "react";

import { CAMPO } from "@/components/tela/Campo";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Button } from "@/components/ui/button";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { TETO_DO_LOTE } from "@/lib/financeiro/limite-do-lote";
import { formatCents, formatSomaPorMoeda, somaPorMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

export type Pendente = {
  appointment_id: string;
  title: string;
  starts_at: string;
  contact_id: string | null;
  service_name: string | null;
  suggested_price_cents: number | null;
  /**
   * A moeda do preço sugerido (#1531).
   *
   * Hoje a rota de pendentes NÃO devolve moeda: `calendar_event_types` não tem
   * coluna de moeda (0358) e todo preço nasce na da organização, então a linha
   * vem sem `currency` e a tela usa `moeda` (a da organização). O campo existe
   * porque é o contrato que impede a tela de somar dois centavos de moedas
   * diferentes no dia em que ele passar a chegar — somar sem olhar é
   * justamente o defeito da issue.
   */
  currency?: string | null;
};

export type FormaDePagamento = { id: string; name: string; account_id: string | null };

export function AtendimentosSemComanda({
  pendentes,
  formas,
  moeda,
  podeLancar,
  pendenteDeEnvio,
  onFaturar,
}: {
  pendentes: Pendente[];
  formas: FormaDePagamento[];
  /**
   * A moeda da organização (#1531): é a de TODO preço sugerido de hoje
   * (`calendar_event_types` não tem coluna de moeda — 0358) e a régua do
   * total. Nada aqui escreve `"BRL"` em duro: uma organização em euro vivia
   * mostrando `R$` no balcão por causa dessa string.
   */
  moeda: string;
  podeLancar: boolean;
  pendenteDeEnvio: boolean;
  onFaturar: (corpo: { appointment_ids: string[]; payment_method_id: string }) => void;
}) {
  const t = useT();
  const data = useDataEscrita();
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [formaId, setFormaId] = useState("");

  const faturaveis = pendentes.filter((p) => p.suggested_price_cents !== null);
  const marcadosComPreco = faturaveis.filter((p) => marcados.has(p.appointment_id));
  const idsDoLote = marcadosComPreco.map((p) => p.appointment_id);
  const loteCheio = idsDoLote.length >= TETO_DO_LOTE;

  // Drop stale selections even if the queue empties. A returning appointment
  // needs a fresh check before it can be billed again.
  if (idsDoLote.length < marcados.size) setMarcados(new Set(idsDoLote));

  if (pendentes.length === 0) return null;

  const alternar = (id: string) => {
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else if (novo.size < TETO_DO_LOTE) novo.add(id);
      return novo;
    });
  };

  // SOMA POR MOEDA (#1531): R$ 5.000,00 mais 5.000,00 € não são 10.000 de
  // nada. Cada moeda no seu balde, lado a lado, sem conversão — com uma moeda
  // só o texto é exatamente o de antes.
  const total = somaPorMoeda(
    marcadosComPreco,
    (p) => p.suggested_price_cents,
    (p) => p.currency ?? moeda,
  );

  const escolhida = formas.find((f) => f.id === formaId);

  return (
    <QuadroDaTela
      titulo={t("Atendimentos sem comanda")}
      frase={t("Já aconteceram e ninguém faturou. Marque o que quer cobrar.")}
    >
      <ul className="grid">
        {pendentes.map((p) => {
          const semPreco = p.suggested_price_cents === null;
          const marcado = marcados.has(p.appointment_id);
          const desligado = semPreco || !podeLancar || (loteCheio && !marcado);
          return (
            <li key={p.appointment_id} className="border-b border-border/70 last:border-b-0">
              <label className={cn("flex min-h-[52px] items-center gap-3 py-2", !desligado && "cursor-pointer")}>
                <input
                  type="checkbox"
                  checked={marcado}
                  disabled={desligado}
                  onChange={() => alternar(p.appointment_id)}
                  data-testid={`pendente-${p.appointment_id}`}
                  className="size-5 flex-none accent-cta focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold wrap-anywhere">{p.service_name ?? p.title}</span>
                  <span className="block text-sm text-text-muted">{data(p.starts_at, { hora: true, perto: true })}</span>
                </span>
                {semPreco ? (
                  <span className="text-sm text-error-fg">{t("sem preço no serviço")}</span>
                ) : (
                  <span className="font-display text-[17px] font-semibold tabular-nums">
                    {formatCents(p.suggested_price_cents ?? 0, p.currency ?? moeda)}
                  </span>
                )}
              </label>
            </li>
          );
        })}
      </ul>

      {faturaveis.length > TETO_DO_LOTE && (
        <p role="status" className="text-sm text-text-muted">
          {loteCheio &&
            t("Limite de {n} atendimentos por lote. Desmarque um para escolher outro.").replace(
              "{n}",
              String(TETO_DO_LOTE),
            )}
        </p>
      )}

      {podeLancar && faturaveis.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            aria-label={t("Forma de pagamento")}
            value={formaId}
            data-testid="forma-do-lote"
            onChange={(e) => setFormaId(e.target.value)}
            className={cn(CAMPO, "md:max-w-60")}
          >
            <option value="">{t("Forma de pagamento")}</option>
            {formas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <Button
            className="max-md:w-full"
            disabled={idsDoLote.length === 0 || !formaId || pendenteDeEnvio}
            data-testid="faturar-lote"
            onClick={() => onFaturar({ appointment_ids: idsDoLote, payment_method_id: formaId })}
          >
            {t("Faturar")}
            {total.size > 0 ? ` ${formatSomaPorMoeda(total, formatCents, { primeira: moeda })}` : ""}
          </Button>

          {/*
            O mesmo aviso do fechamento avulso, e pela mesma razão — só que aqui
            ele evita um erro multiplicado por trinta.
          */}
          {escolhida && !escolhida.account_id ? (
            <p role="status" className="w-full text-error-fg">
              {t("Esta forma de pagamento ainda não tem conta de destino. Defina em Configurações, Financeiro.")}
            </p>
          ) : null}
        </div>
      ) : null}
    </QuadroDaTela>
  );
}

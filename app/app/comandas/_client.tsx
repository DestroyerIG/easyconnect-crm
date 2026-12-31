"use client";
/**
 * O balcão: a lista das comandas e, embaixo, os atendimentos que ficaram sem uma.
 * Cada comanda abre na página dela (`[id]`).
 *
 * ⚠️ O TOTAL DE UMA COMANDA ABERTA VEM DA API, e não de uma soma local paralela.
 * `sales.total_cents` só é gravado na finalização, e a rota devolve o derivado —
 * recalcular aqui criaria um segundo número para a mesma pergunta, e o da tela
 * seria o que a pessoa acredita.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { iniciaisDe } from "@/components/agenda/paleta";
import { VinculoDaMarcacao } from "@/components/agenda/VinculoDaMarcacao";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CorpoDaLista } from "@/components/tela/CorpoDaLista";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Paginacao } from "@/components/ui/paginacao";
import { usePessoasDaAgenda } from "@/hooks/agenda/usePessoasDaAgenda";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { formatCents } from "@/lib/money";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { cn } from "@/lib/utils";

import { numeroDaComanda, type Comanda, type Forma, type SituacaoDaComanda as Situacao } from "./_comum";
import { AtendimentosSemComanda, type Pendente } from "./_pendentes";
import { SituacaoDaComanda } from "./_situacao";

type Filtro = Situacao | "todas";

const FILTROS: readonly { id: Filtro; nome: string }[] = [
  { id: "open", nome: "Abertas" },
  { id: "finalized", nome: "Fechadas" },
  { id: "cancelled", nome: "Canceladas" },
  { id: "todas", nome: "Todas" },
];

export function Comandas({
  podeLancar,
  moedaDaOrg,
}: {
  podeLancar: boolean;
  /** A moeda da organização (#1531) — repassada aos pendentes, que não têm outra. */
  moedaDaOrg: string;
}) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const pessoas = usePessoasDaAgenda();
  const [abrindo, setAbrindo] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("open");
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);

  // A chave começa por "comandas": o `recarregar` das mutações já a alcança.
  const lista = useQuery({
    queryKey: ["comandas", "lista", filtro, pagina, tamanho],
    queryFn: async () =>
      await apiClient.get<{ data: Comanda[]; meta?: { total: number; total_pages: number } }>(
        `/api/v1/financeiro/comandas?page=${pagina}&per_page=${tamanho}${filtro === "todas" ? "" : `&status=${filtro}`}`,
      ),
    placeholderData: (anterior) => anterior,
  });
  const meta = lista.data?.meta;
  // Fechou a última da página final: a página some, volta à última que existe.
  if (meta && !lista.isPlaceholderData && pagina > meta.total_pages) setPagina(meta.total_pages);

  const formas = useQuery({
    queryKey: ["financeiro", "catalogo", "formas_de_pagamento"],
    queryFn: async () =>
      (await apiClient.get<{ data: Forma[] }>("/api/v1/financeiro/catalogo/formas_de_pagamento")).data,
  });

  const pendentes = useQuery({
    queryKey: ["comandas", "pendentes"],
    enabled: podeLancar,
    queryFn: async () => (await apiClient.get<{ data: Pendente[] }>("/api/v1/financeiro/comandas/pendentes")).data,
  });

  const faturarLote = useMutation({
    mutationFn: (corpo: { appointment_ids: string[]; payment_method_id: string }) =>
      apiClient.post("/api/v1/financeiro/comandas/faturar-lote", corpo),
    onSuccess: () => {
      // O prefixo já inclui os pendentes. Invalidá-los de novo recomeçaria a leitura.
      void qc.invalidateQueries({ queryKey: ["comandas"] });
      void qc.invalidateQueries({ queryKey: ["fidelidade"] });
    },
    onError: showApiError,
  });

  const quemFez = (c: Comanda) =>
    [...new Set((c.sale_items ?? []).map((i) => i.attendant_user_id))]
      .map((id) => pessoas.data?.find((p) => p.id === id)?.nome)
      .filter(Boolean)
      .join(", ");

  const linhas = lista.data?.data ?? [];

  return (
    <div className="grid gap-5">
      <TopoDaTela titulo={t("Comandas")} frase={t("O que foi feito, por quem e quanto o cliente paga.")}>
        {podeLancar ? (
          <Button onClick={() => setAbrindo(true)} data-testid="abrir-comanda">
            {t("Abrir comanda")}
          </Button>
        ) : null}
      </TopoDaTela>

      <div
        role="group"
        aria-label={t("Situação")}
        className="flex gap-1 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:py-0.5 max-md:[scrollbar-width:none] md:flex-wrap"
      >
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filtro === f.id}
            data-testid={`aba-${f.id}`}
            className={cn(FILTRO, filtro === f.id && FILTRO_LIGADO)}
            onClick={() => {
              setFiltro(f.id);
              setPagina(1);
            }}
          >
            {t(f.nome)}
            {f.id === filtro && filtro === "open" && meta && !lista.isPlaceholderData ? ` ${meta.total}` : ""}
          </button>
        ))}
      </div>

      <CorpoDaLista
        lista={{
          linhas: linhas as never,
          carregando: lista.isPending || lista.isPlaceholderData,
          falhou: lista.isError && !lista.data,
          recarregar: lista.refetch as never,
          paginacao: { total: 0 } as never,
        }}
        erro={t("Não consegui carregar os dados agora.")}
        vazio={
          filtro === "open"
            ? {
                titulo: t("Nenhuma comanda aberta"),
                frase: t("Abra uma quando o atendimento começar e vá somando o que for feito."),
              }
            : { titulo: t("Nenhuma comanda aqui"), frase: t("Escolha outra situação para ver as demais.") }
        }
      >
        <TabelaDaTela
          rotulo={t("Comandas")}
          testId="lista-de-comandas"
          linhas={linhas}
          chave={(c) => c.id}
          aoAbrir={(c) => router.push(`/app/comandas/${c.id}`)}
          colunas={[
            {
              nome: t("Cliente"),
              celula: (c) => {
                const nome = c.contact_name ?? t("Sem cliente");
                return (
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden
                      style={estiloDoAvatar(c.contact_id ?? c.id)}
                      className="grid size-[34px] flex-none place-items-center rounded-[50%_50%_50%_12px] text-xs font-semibold"
                    >
                      {iniciaisDe(nome)}
                    </span>
                    <span className="min-w-0">
                      <Link
                        href={`/app/comandas/${c.id}`}
                        data-testid={`comanda-${c.number}`}
                        className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                      >
                        {nome}
                      </Link>
                      <span className="block text-sm text-text-muted tabular-nums">
                        {t("Comanda {n}").replace("{n}", numeroDaComanda(c.number))}
                      </span>
                    </span>
                  </div>
                );
              },
            },
            {
              nome: t("Situação"),
              celula: (c) => <SituacaoDaComanda comanda={c} formas={formas.data ?? []} />,
            },
            {
              nome: t("O que foi feito"),
              celula: (c) =>
                (c.sale_items ?? [])
                  .map((i) => (i.quantity > 1 ? `${i.quantity} x ${i.description}` : i.description))
                  .join(", ") || t("Nada ainda"),
            },
            { nome: t("Quem fez"), celula: quemFez },
            { nome: t("Total"), numero: true, celula: (c) => formatCents(c.total_cents, c.currency) },
          ]}
        />
      </CorpoDaLista>
      {meta && meta.total > 20 ? (
        <Paginacao
          pagina={pagina}
          totalDePaginas={meta.total_pages}
          total={meta.total}
          tamanho={tamanho}
          onPagina={setPagina}
          onTamanho={(n) => {
            setTamanho(n);
            setPagina(1);
          }}
          carregando={lista.isFetching}
        />
      ) : null}

      <AtendimentosSemComanda
        pendentes={pendentes.data ?? []}
        formas={formas.data ?? []}
        moeda={moedaDaOrg}
        podeLancar={podeLancar}
        pendenteDeEnvio={faturarLote.isPending || pendentes.isFetching}
        onFaturar={(corpo) => faturarLote.mutate(corpo)}
      />

      {abrindo ? <AbrirComanda aoFechar={() => setAbrindo(false)} /> : null}
    </div>
  );
}

function AbrirComanda({ aoFechar }: { aoFechar: () => void }) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const [contato, setContato] = useState("");

  const abrir = useMutation({
    mutationFn: () =>
      apiClient.post<{ data: Comanda }>("/api/v1/financeiro/comandas", contato ? { contact_id: contato } : {}),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["comandas"] });
      router.push(`/app/comandas/${r.data.id}`);
    },
    onError: showApiError,
  });

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !abrir.isPending && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Abrir comanda")}</DialogTitle>
          <DialogDescription>{t("Vá somando o que for feito durante o atendimento.")}</DialogDescription>
        </DialogHeader>
        <div>
          <VinculoDaMarcacao soCliente contactId={contato} conversationId="" onChange={setContato} />
          <p className="mt-1 text-sm text-text-muted">
            {t("Sem cliente a comanda também abre, mas não soma pontos de fidelidade.")}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={abrir.isPending}>
            {t("Cancelar")}
          </Button>
          <Button onClick={() => abrir.mutate()} disabled={abrir.isPending} data-testid="confirmar-abertura">
            {abrir.isPending ? t("Abrindo…") : t("Abrir")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

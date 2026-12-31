"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { CorpoDaLista, OrdemDaLista } from "@/components/tela/CorpoDaLista";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { NumerosDaTela } from "@/components/tela/QuadroDaTela";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useLocaleDeData, useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { useListaPaginada } from "@/hooks/ui/useListaPaginada";
import { apiClient } from "@/lib/api/client";
import type { ApiSuccess } from "@/lib/api/wrappers";
import type { ProposalStatus } from "@/lib/propostas/tipos";

import { MaisDaProposta } from "./_components/MaisDaProposta";
import { clienteAbriu, diasAte, dinheiro, numeroDaProposta, SituacaoDaProposta, type MensagemDaProposta } from "./_components/situacao";

interface PropostaResumo {
  id: string;
  contact_id?: string | null;
  titulo: string;
  status: ProposalStatus;
  total_cents: number;
  moeda: string;
  numero: number | null;
  ano: number | null;
  versao: number;
  valid_until?: string | null;
  sent_at?: string | null;
  decided_at?: string | null;
  drafted_by_agent_id: string | null;
  cliente?: { name: string | null } | null;
  mensagem?: MensagemDaProposta | null;
}

type Filtro = "todas" | "rascunhos" | "enviadas" | "aceitas" | "vencidas";

const SITUACOES: Record<Filtro, string> = {
  todas: "",
  rascunhos: "rascunho",
  enviadas: "enviada,enviando",
  aceitas: "aceita",
  vencidas: "vencida",
};

/** Teto da leitura sem página da rota. Chegando nele a soma não é a da empresa inteira. */
const TETO_DA_LEITURA = 500;

/** Uma linha por moeda: somar moedas diferentes não diz nada. */
function soma(lista: readonly PropostaResumo[]): string {
  const porMoeda = new Map<string, number>();
  for (const p of lista) porMoeda.set(p.moeda, (porMoeda.get(p.moeda) ?? 0) + p.total_cents);
  return [...porMoeda].map(([moeda, cents]) => dinheiro(cents, moeda)).join(" + ");
}

/**
 * Os números do topo, da empresa inteira e não só da página: o que espera o cliente,
 * o que ele aceitou neste mês e quanto tempo levou entre receber e aceitar.
 */
function NumerosDasPropostas() {
  const t = useT();
  const idioma = useTagDeIdioma();
  const leitura = useQuery({
    queryKey: ["propostas", "numeros"],
    retry: false,
    queryFn: async () => {
      const [enviadas, aceitas] = await Promise.all(
        (["enviada", "aceita"] as const).map((s) =>
          apiClient.get<ApiSuccess<PropostaResumo[]>>(`/api/v1/proposals?status=${s}`),
        ),
      );
      return { enviadas: enviadas!.data, aceitas: aceitas!.data };
    },
  });
  if (!leitura.data) return null;
  const { enviadas, aceitas } = leitura.data;
  if (enviadas.length + aceitas.length === 0 || enviadas.length >= TETO_DA_LEITURA) return null;

  const hoje = new Date();
  const doMes = aceitas.filter((p) => {
    if (!p.decided_at) return false;
    const d = new Date(p.decided_at);
    return d.getFullYear() === hoje.getFullYear() && d.getMonth() === hoje.getMonth();
  });
  const tempos = doMes
    .filter((p) => p.sent_at && p.decided_at)
    .map((p) => (new Date(p.decided_at!).getTime() - new Date(p.sent_at!).getTime()) / 86_400_000)
    .filter((dias) => dias >= 0);
  const media = tempos.length > 0 ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null;
  const vencem = enviadas.filter((p) => {
    const dias = p.valid_until ? diasAte(p.valid_until) : -1;
    return dias >= 0 && dias <= 7;
  }).length;

  const quantas = (n: number) =>
    n === 0 ? t("Nenhuma proposta") : n === 1 ? t("1 proposta") : t("{n} propostas").replace("{n}", String(n));
  const vencendo =
    vencem === 0 ? null : vencem === 1 ? t("1 vence esta semana") : t("{n} vencem esta semana").replace("{n}", String(vencem));

  const numeros = [
    {
      nome: t("Em aberto"),
      valor: enviadas.length > 0 ? soma(enviadas) : "0",
      detalhe: [quantas(enviadas.length), vencendo].filter(Boolean).join(", "),
    },
    { nome: t("Aceitas no mês"), valor: doMes.length > 0 ? soma(doMes) : "0", detalhe: quantas(doMes.length) },
  ];
  if (media !== null) {
    const dias = new Intl.NumberFormat(idioma, { maximumFractionDigits: 1 }).format(media);
    numeros.push({
      nome: t("Tempo até o aceite"),
      valor:
        media < 1
          ? t("menos de 1 dia")
          : (dias === "1" ? t("{n} dia") : t("{n} dias")).replace("{n}", dias),
      detalhe: t("média do mês"),
    });
  }
  return (
    <div data-testid="numeros-das-propostas">
      <NumerosDaTela numeros={numeros} />
    </div>
  );
}

export function ProposalsClient({ podeCriar }: { podeCriar: boolean }) {
  const t = useT();
  const router = useRouter();
  const locale = useLocaleDeData();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const lista = useListaPaginada<PropostaResumo>({
    rota: "/api/v1/proposals",
    // Rascunho da IA primeiro: é o que espera uma decisão.
    ordemInicial: "prioridade:desc",
    extras: { status: SITUACOES[filtro] },
  });

  function aberta(p: PropostaResumo): string {
    if (p.status === "rascunho" || p.status === "enviando" || !p.mensagem) return "";
    if (!clienteAbriu(p)) return t("Ainda não");
    if (!p.mensagem.read_at) return t("Sim");
    const quando = formatDistanceToNow(new Date(p.mensagem.read_at), { addSuffix: true, locale });
    return t("Sim, {quando}").replace("{quando}", quando);
  }

  const nova = podeCriar ? (
    <Button asChild>
      <Link href="/app/proposals/novo">{t("Nova proposta")}</Link>
    </Button>
  ) : null;
  const filtrada = Boolean(lista.busca) || filtro !== "todas";

  return (
    <div className="grid gap-5 max-md:gap-4">
      <TopoDaTela titulo={t("Propostas")} frase={t("Do orçamento ao aceite, sabendo quando o cliente abriu.")}>
        {nova}
        <MaisDaProposta rotulo={t("Mais opções de propostas")} />
      </TopoDaTela>

      <NumerosDasPropostas />

      <FiltrosDaTela
        busca={lista.digitado}
        aoBuscar={lista.setDigitado}
        rotuloDaBusca={t("Buscar por título, cliente ou número")}
        rotuloDosFiltros={t("Quais propostas")}
        filtros={[
          { id: "todas", nome: t("Todas") },
          { id: "rascunhos", nome: t("Rascunho") },
          { id: "enviadas", nome: t("Enviadas") },
          { id: "aceitas", nome: t("Aceitas") },
          { id: "vencidas", nome: t("Vencidas") },
        ]}
        atual={filtro}
        aoEscolher={(f) => {
          setFiltro(f);
          lista.irParaAPrimeira();
        }}
      >
        <OrdemDaLista
          ordem={lista.ordem}
          aoMudar={lista.setOrdem}
          opcoes={[
            { valor: "prioridade:desc", nome: t("O que espera revisão primeiro") },
            { valor: "updated_at:desc", nome: t("Mudou há menos tempo") },
            { valor: "titulo:asc", nome: t("Título, de A a Z") },
            { valor: "titulo:desc", nome: t("Título, de Z a A") },
            { valor: "total_cents:desc", nome: t("Maior valor") },
            { valor: "total_cents:asc", nome: t("Menor valor") },
            { valor: "status:asc", nome: t("Situação") },
          ]}
        />
      </FiltrosDaTela>

      <CorpoDaLista
        lista={lista}
        erro={t("Não consegui ler as propostas.")}
        vazio={
          filtrada
            ? { titulo: t("Nada encontrado"), frase: t("Tente outro nome ou outro filtro.") }
            : {
                titulo: t("Nenhuma proposta ainda"),
                frase: t("Escolha um negócio, junte os itens e envie o documento pelo WhatsApp."),
                acao: nova,
              }
        }
      >
        <TabelaDaTela
          rotulo={t("Propostas")}
          testId="lista-de-propostas"
          linhas={lista.linhas}
          chave={(p) => p.id}
          aoAbrir={(p) => router.push(`/app/proposals/${p.id}`)}
          colunas={[
            {
              nome: t("Proposta"),
              celula: (p) => {
                const numero = numeroDaProposta(p, t);
                return (
                  <span className="block min-w-0">
                    <Link
                      href={`/app/proposals/${p.id}`}
                      className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                    >
                      {numero ? t("Nº {n}").replace("{n}", numero) : p.titulo}
                    </Link>
                    <span className="block text-sm text-text-muted wrap-anywhere">{numero ? p.titulo : t("Sem número ainda")}</span>
                  </span>
                );
              },
            },
            { nome: t("Situação"), celula: (p) => <SituacaoDaProposta proposta={p} /> },
            {
              nome: t("Cliente"),
              celula: (p) =>
                p.cliente?.name ? (
                  <span className="flex items-center gap-2.5 font-semibold">
                    <FotoDoContato contato={{ id: p.contact_id ?? p.id, avatar_updated_at: null }} nome={p.cliente.name} />
                    <span className="min-w-0 wrap-anywhere">{p.cliente.name}</span>
                  </span>
                ) : (
                  ""
                ),
            },
            { nome: t("Aberta"), celula: aberta },
            {
              nome: t("Valor"),
              numero: true,
              celula: (p) => (p.total_cents > 0 ? dinheiro(p.total_cents, p.moeda) : ""),
            },
          ]}
        />
      </CorpoDaLista>
    </div>
  );
}

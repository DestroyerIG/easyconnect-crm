"use client";
/**
 * A lista de campanhas (PRD §24): em que pé está, para quantas pessoas, quanto já
 * saiu e o que voltou. Quem quiser o resto abre a campanha.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { EstadoDaCampanha, rotuloDoEstado } from "@/components/campanhas/EstadoDaCampanha";
import { Medidor } from "@/components/campanhas/Medidor";
import { FILTRO, FILTRO_LIGADO, FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useCampanhas, type CampanhaDaLista } from "@/hooks/campanhas/useCampanhas";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { STATUS_DA_CAMPANHA, type StatusDaCampanha } from "@/lib/campanhas/tipos";
import { formatSomaDeNegocios } from "@/lib/money";
import { cn } from "@/lib/utils";

/** As que ficam à vista; as outras situações moram em "Outras situações". */
const A_VISTA = ["running", "scheduled", "completed"] as const;
const OUTRAS = STATUS_DA_CAMPANHA.filter((s) => !(A_VISTA as readonly string[]).includes(s));

export function ListaDeCampanhas() {
  const t = useT();
  const data = useDataEscrita();
  const router = useRouter();
  const [status, setStatus] = useState<StatusDaCampanha | "todas">("todas");
  const [digitado, setDigitado] = useState("");
  const [busca, setBusca] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setBusca(digitado.trim()), 250);
    return () => clearTimeout(timer);
  }, [digitado]);

  const filtros = useMemo(
    () => ({ status: status === "todas" ? undefined : status, busca: busca || undefined }),
    [status, busca],
  );
  const q = useCampanhas(filtros);
  const campanhas = useMemo(() => q.data?.pages.flatMap((p) => p.data) ?? [], [q.data]);
  const filtrada = status !== "todas" || busca !== "";

  /** Embaixo do nome: para quantos vai e a data que importa para o estado. */
  function detalhe(c: CampanhaDaLista): string {
    const quantos =
      c.snapshot_eligible > 0
        ? c.snapshot_eligible === 1
          ? t("1 contato")
          : t("{n} contatos").replace("{n}", String(c.snapshot_eligible))
        : t("Lista ainda não preparada");
    const fora = c.snapshot_excluded > 0 ? t("{n} de fora").replace("{n}", String(c.snapshot_excluded)) : null;
    return [quantos, fora, quando(c)].filter(Boolean).join(", ");
  }
  function quando(c: CampanhaDaLista): string {
    if (c.status === "scheduled" && c.scheduled_at)
      return t("começa em {data}").replace("{data}", () => data(c.scheduled_at!, { hora: true }));
    if (c.completed_at) return t("terminou em {data}").replace("{data}", () => data(c.completed_at!));
    if (c.started_at) return t("começou em {data}").replace("{data}", () => data(c.started_at!));
    return t("criada em {data}").replace("{data}", () => data(c.created_at));
  }

  const nova = (
    <Button asChild>
      <Link href="/app/campaigns/new">{t("Nova campanha")}</Link>
    </Button>
  );

  return (
    <div className="grid gap-5">
      <TopoDaTela titulo={t("Campanhas")} frase={t("Fale com uma lista escolhida, no ritmo seguro para o seu número.")}>
        <Button variant="outline" asChild>
          <Link href="/app/campaigns/settings">{t("Limites de envio")}</Link>
        </Button>
        {nova}
      </TopoDaTela>

      <FiltrosDaTela<StatusDaCampanha | "todas">
        busca={digitado}
        aoBuscar={setDigitado}
        rotuloDaBusca={t("Buscar campanha pelo nome")}
        rotuloDosFiltros={t("Quais campanhas")}
        filtros={[
          { id: "todas", nome: t("Todas") },
          { id: "running", nome: t("Enviando") },
          { id: "scheduled", nome: t("Agendadas") },
          { id: "completed", nome: t("Concluídas") },
        ]}
        atual={status}
        aoEscolher={setStatus}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-testid="outras-situacoes"
              className={cn(FILTRO, (OUTRAS as readonly string[]).includes(status) && FILTRO_LIGADO)}
            >
              {(OUTRAS as readonly string[]).includes(status)
                ? t(rotuloDoEstado(status as StatusDaCampanha))
                : t("Outras situações")}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup value={status} onValueChange={(v) => setStatus(v as StatusDaCampanha)}>
              {OUTRAS.map((s) => (
                <DropdownMenuRadioItem key={s} value={s} className="min-h-11">
                  {t(rotuloDoEstado(s))}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </FiltrosDaTela>

      {q.isLoading ? (
        <div role="status" aria-label={t("Carregando…")}>
          <Skeleton className="quina h-64 w-full" />
        </div>
      ) : q.isError ? (
        <QuadroDaTela>
          <p role="alert" className="mb-3 text-error-fg">
            {t("Não consegui ler as campanhas.")}
          </p>
          <Button variant="outline" size="sm" onClick={() => void q.refetch()}>
            {t("Tentar de novo")}
          </Button>
        </QuadroDaTela>
      ) : campanhas.length === 0 ? (
        filtrada ? (
          <QuadroDaTela titulo={t("Nada encontrado")} frase={t("Tente outro nome ou outro filtro.")} />
        ) : (
          <QuadroDaTela
            titulo={t("Nenhuma campanha ainda")}
            frase={t("Escolha quem recebe e escreva a mensagem. O envio respeita o ritmo do seu número.")}
          >
            <div className="mt-3">{nova}</div>
          </QuadroDaTela>
        )
      ) : (
        <>
          <div aria-busy={q.isPlaceholderData} className={cn(q.isPlaceholderData && "opacity-60")}>
            <TabelaDaTela
              rotulo={t("Campanhas")}
              testId="lista-de-campanhas"
              linhas={campanhas}
              chave={(c) => c.id}
              aoAbrir={(c) => router.push(`/app/campaigns/${c.id}`)}
              colunas={[
                {
                  nome: t("Campanha"),
                  celula: (c) => (
                    <span className="block min-w-0">
                      <Link
                        href={`/app/campaigns/${c.id}`}
                        className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                      >
                        {c.name}
                      </Link>
                      <span className="block text-sm text-text-muted">{detalhe(c)}</span>
                    </span>
                  ),
                },
                { nome: t("Situação"), celula: (c) => <EstadoDaCampanha status={c.status} /> },
                {
                  nome: t("Envio"),
                  celula: (c) =>
                    c.resumo && c.snapshot_eligible > 0 ? (
                      <Medidor valor={c.resumo.progresso ?? 0} descricao={t("Quanto já saiu")} />
                    ) : (
                      ""
                    ),
                },
                { nome: t("Responderam"), numero: true, celula: (c) => c.resumo?.responderam ?? "" },
                {
                  nome: t("Vendas"),
                  numero: true,
                  celula: (c) => (c.resumo?.vendas.somas.length ? formatSomaDeNegocios(c.resumo.vendas.somas) : ""),
                },
              ]}
            />
          </div>
          {q.hasNextPage && (
            <Button
              variant="outline"
              className="justify-self-center"
              onClick={() => void q.fetchNextPage()}
              disabled={q.isFetchingNextPage}
            >
              {q.isFetchingNextPage ? t("Carregando…") : t("Carregar mais")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

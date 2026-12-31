"use client";
/**
 * A lista do catálogo de serviços (#3480). Criar e editar moram nas páginas
 * `novo` e `[id]`, com o formulário de `_ficha.tsx`.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CorpoDaLista } from "@/components/tela/CorpoDaLista";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { TIPOS_DE_SERVICO, type ServicoMontado, type TipoDeServico } from "@/lib/catalogo/servicos";
import { formatCents } from "@/lib/money";

import { CHAVE, ROTULO_DA_UNIDADE, ROTULO_DO_TIPO } from "./_rascunho";

type Pagina = { data: ServicoMontado[]; meta?: { pagina: number; has_more: boolean } };

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function ServicosClient({ podeEditar, moeda }: { podeEditar: boolean; moeda: string }) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<"todos" | TipoDeServico>("todos");

  const consulta = useInfiniteQuery({
    queryKey: [...CHAVE, "lista"],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => apiClient.get<Pagina>(`/api/v1/servicos?pagina=${pageParam}`),
    getNextPageParam: (ultima, todas) => (ultima.meta?.has_more ? todas.length + 1 : undefined),
  });

  const alternarAtivo = useMutation({
    // O serviço é um item do catálogo: desativar é o PATCH do item.
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) => apiClient.patch(`/api/v1/products/${id}`, { ativo }),
    onSuccess: (_r, { ativo }) => {
      toast.success(ativo ? t("Serviço reativado") : t("Serviço desativado"));
      void qc.invalidateQueries({ queryKey: CHAVE });
    },
    onError: (erro) => showApiError(erro),
  });

  // A rota pagina sem filtro. Procurar só no que já desceu diria "nada
  // encontrado" de um serviço que existe: com busca ou filtro, busca o resto.
  const termo = semAcento(busca.trim());
  const procurando = termo !== "" || tipo !== "todos";
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = consulta;
  useEffect(() => {
    if (procurando && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
  }, [procurando, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  const linhas = (consulta.data?.pages.flatMap((p) => p.data) ?? []).filter(
    (s) => (tipo === "todos" || s.tipo === tipo) && (!termo || semAcento(`${s.nome} ${s.codigo}`).includes(termo)),
  );

  const detalhe = (s: ServicoMontado) =>
    [
      s.codigo,
      s.variacoes.length === 1 ? t("1 variação") : null,
      s.variacoes.length > 1 ? t("{n} variações").replace("{n}", String(s.variacoes.length)) : null,
      s.ia_oferece ? null : t("a IA não oferece"),
    ]
      .filter(Boolean)
      .join(", ");

  return (
    <div className="grid gap-5" data-testid="tela-servicos">
      <TopoDaTela titulo={t("Serviços")} frase={t("Hora marcada, projeto ou plano, com prazo, preço e sinal.")}>
        {podeEditar ? (
          <Button asChild>
            <Link href="/app/servicos/novo">{t("Novo serviço")}</Link>
          </Button>
        ) : null}
      </TopoDaTela>

      <FiltrosDaTela
        busca={busca}
        aoBuscar={setBusca}
        rotuloDaBusca={t("Buscar por nome ou código")}
        rotuloDosFiltros={t("Quais serviços")}
        filtros={[
          { id: "todos", nome: t("Todos") },
          ...TIPOS_DE_SERVICO.map((id) => ({ id, nome: t(ROTULO_DO_TIPO[id]) })),
        ]}
        atual={tipo}
        aoEscolher={setTipo}
      />

      <div data-testid={!consulta.isPending && !consulta.isError && linhas.length === 0 ? "servicos-vazio" : undefined}>
        <CorpoDaLista
          lista={{
            linhas: linhas as never,
            carregando: consulta.isPending || (procurando && hasNextPage),
            falhou: consulta.isError && !consulta.data,
            recarregar: consulta.refetch as never,
            paginacao: { total: 0 } as never,
          }}
          erro={t("Não consegui carregar os serviços.")}
          vazio={
            procurando
              ? { titulo: t("Nada encontrado"), frase: t("Tente outro nome ou outro filtro.") }
              : {
                  titulo: t("Nenhum serviço ainda"),
                  frase: t("Sem serviço aqui, a IA não tem preço, prazo nem sinal para responder."),
                }
          }
        >
          <TabelaDaTela
            rotulo={t("Serviços")}
            linhas={linhas}
            chave={(s) => s.id}
            testIdDaLinha={() => "servico"}
            aoAbrir={(s) => router.push(`/app/servicos/${s.id}`)}
            colunas={[
              {
                nome: t("Serviço"),
                celula: (s) => (
                  <div className="min-w-0">
                    <Link
                      href={`/app/servicos/${s.id}`}
                      className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                    >
                      {s.nome}
                    </Link>
                    <span className="block text-sm text-text-muted wrap-anywhere">{detalhe(s)}</span>
                  </div>
                ),
              },
              {
                nome: t("Tipo"),
                celula: (s) => (s.ativo ? <Selo>{t(ROTULO_DO_TIPO[s.tipo])}</Selo> : <Selo>{t("Desativado")}</Selo>),
              },
              {
                nome: t("Cobrança"),
                celula: (s) =>
                  s.prazo_dias_uteis
                    ? `${t(ROTULO_DA_UNIDADE[s.unidade])}, ${
                        s.prazo_dias_uteis === 1
                          ? t("1 dia útil")
                          : t("{n} dias úteis").replace("{n}", String(s.prazo_dias_uteis))
                      }`
                    : t(ROTULO_DA_UNIDADE[s.unidade]),
              },
              {
                nome: t("Sinal"),
                celula: (s) =>
                  s.sinal?.cents != null
                    ? `${formatCents(s.sinal.cents, moeda)}${s.sinal.tipo === "percentual" ? ` (${s.sinal.valor}%)` : ""}`
                    : t("Sem sinal"),
              },
              {
                nome: t("Preço"),
                numero: true,
                celula: (s) => (
                  <>
                    {/* "a partir de" sempre que há variação: a resposta traz o menor
                        preço da família, e não o do próprio serviço. */}
                    {s.variacoes.length > 0 ? (
                      <span className="font-sans text-sm font-normal text-text-muted">{t("a partir de")} </span>
                    ) : null}
                    {s.preco_a_partir_cents === 0 ? t("Grátis") : formatCents(s.preco_a_partir_cents, moeda)}
                  </>
                ),
              },
              ...(podeEditar
                ? [
                    {
                      nome: t("Ações"),
                      soLeitor: true,
                      soNoComputador: true,
                      celula: (s: ServicoMontado) => (
                        <div className="flex justify-end">
                          <MaisDaLinha
                            rotulo={t("Ações de {nome}").replace("{nome}", () => s.nome)}
                            itens={[
                              { nome: t("Editar"), aoEscolher: () => router.push(`/app/servicos/${s.id}`) },
                              {
                                nome: s.ativo ? t("Desativar") : t("Reativar"),
                                aoEscolher: () => alternarAtivo.mutate({ id: s.id, ativo: !s.ativo }),
                              },
                            ]}
                          />
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </CorpoDaLista>
      </div>

      {hasNextPage && !procurando ? (
        <Button variant="outline" className="w-fit" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
          {isFetchingNextPage ? t("Carregando…") : t("Ver mais serviços")}
        </Button>
      ) : null}
    </div>
  );
}

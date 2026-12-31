"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { formatCents } from "@/lib/money";
import type { Produto } from "@/lib/schemas/produtos";
import { cn } from "@/lib/utils";

import { ImportarProdutos } from "./_importar";
import { queryDosProdutos, type FiltroDeProdutos } from "./_url";

function SituacaoDoProduto({ produto }: { produto: Produto }) {
  const t = useT();
  if (!produto.ativo) return <Selo>{t("Desativado")}</Selo>;
  if (produto.controla_estoque && produto.quantidade <= 0) return <Selo tom="espera">{t("Sem estoque")}</Selo>;
  return <Selo tom="ok">{t("Ativo")}</Selo>;
}

export function ProdutosClient({
  inicial,
  total,
  pagina,
  porPagina,
  buscaInicial,
  filtro = "todos",
  urlsDasFotos,
  podeEditar,
  capacidadeLigada = false,
  fonteDoFeed = null,
}: {
  /** A página atual, já filtrada no servidor (ver `lib/catalogo/busca-da-tela.ts`). */
  inicial: Produto[];
  /** Quantos produtos casam com a busca e o filtro no catálogo INTEIRO, não só nesta página. */
  total: number;
  pagina: number;
  porPagina: number;
  buscaInicial: string;
  filtro?: FiltroDeProdutos;
  urlsDasFotos: Record<string, string>;
  podeEditar: boolean;
  /** A chave da empresa (`capacidade_do_produto`). Desligada, o valor não aparece. */
  capacidadeLigada?: boolean;
  /** A seção do módulo `catalogo_por_feed`; `null` com o módulo desligado. */
  fonteDoFeed?: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const [busca, setBusca] = useState(buscaInicial);
  const [carregando, iniciarNavegacao] = useTransition();
  const [importando, setImportando] = useState(false);

  // A URL pode mudar sem passar pela caixa: Voltar/Avançar do navegador, ou um
  // link. A página não remonta quando só as searchParams mudam, então a caixa
  // precisa acompanhar — senão o debounce abaixo via a caixa diferente da URL e
  // mandava de volta para a busca antiga. Quando a URL muda POR CAUSA da caixa
  // (o termo já é o mesmo, sem os espaços das pontas), nada a fazer: reescrever
  // a caixa tiraria o espaço que a pessoa acabou de digitar.
  const [buscaDaUrl, setBuscaDaUrl] = useState(buscaInicial);
  if (buscaInicial !== buscaDaUrl) {
    setBuscaDaUrl(buscaInicial);
    if (busca.trim() !== buscaInicial) setBusca(buscaInicial);
  }

  // A busca vai à URL, e a URL ao servidor, que procura no catálogo INTEIRO.
  const irPara = useCallback(
    (termo: string, novaPagina: number, novoFiltro: FiltroDeProdutos) => {
      const destino = queryDosProdutos(termo, novaPagina, novoFiltro) || "?";
      iniciarNavegacao(() => router.replace(destino, { scroll: false }));
    },
    [router],
  );

  useEffect(() => {
    if (busca.trim() === buscaInicial) return;
    // Espera a pessoa parar de digitar: cada consulta conta o catálogo inteiro.
    const timer = window.setTimeout(() => irPara(busca, 1, filtro), 350);
    return () => window.clearTimeout(timer);
  }, [busca, buscaInicial, filtro, irPara]);

  const primeiro = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const ultimo = Math.min(pagina * porPagina, total);
  const procurando = buscaInicial !== "" || filtro !== "todos";
  const temCapa = inicial.some((p) => p.fotos?.[0] && urlsDasFotos[p.fotos[0]]);

  async function alternarAtivo(p: Produto) {
    try {
      await apiClient.patch(`/api/v1/products/${p.id}`, { ativo: !p.ativo });
      toast.success(p.ativo ? t("Produto desativado") : t("Produto reativado"));
      router.refresh();
    } catch (e) {
      showApiError(e);
    }
  }

  /** Embaixo do nome: o código e o que ajuda a reconhecer. Sem descrição, a IA só sabe nome e preço. */
  const detalhe = (p: Produto) =>
    [
      p.codigo,
      p.marca,
      capacidadeLigada ? p.capacidade : null,
      p.descricao?.trim() ? null : t("sem descrição"),
    ]
      .filter(Boolean)
      .join(", ");

  return (
    <div className="grid gap-5" data-testid="tela-produtos">
      <TopoDaTela titulo={t("Produtos")} frase={t("O catálogo e o preço que a IA responde.")}>
        {podeEditar ? (
          <>
            <Button variant="outline" onClick={() => setImportando(true)} data-testid="importar-planilha">
              {t("Importar planilha")}
            </Button>
            <Button asChild data-testid="novo-produto">
              <Link href="/app/products/novo">{t("Novo produto")}</Link>
            </Button>
          </>
        ) : null}
      </TopoDaTela>

      <FiltrosDaTela
        busca={busca}
        aoBuscar={setBusca}
        rotuloDaBusca={t("Buscar por nome, código ou marca")}
        rotuloDosFiltros={t("Quais produtos")}
        filtros={[
          { id: "todos", nome: t("Todos") },
          { id: "ativos", nome: t("Ativos") },
          { id: "sem-estoque", nome: t("Sem estoque") },
          { id: "desativados", nome: t("Desativados") },
        ]}
        atual={filtro}
        aoEscolher={(f) => irPara(busca, 1, f)}
      />

      {inicial.length === 0 ? (
        procurando ? (
          <QuadroDaTela
            data-testid="produtos-busca-vazia"
            titulo={t("Nada encontrado")}
            frase={t("Tente outro nome ou outro filtro.")}
          />
        ) : (
          <QuadroDaTela
            data-testid="produtos-vazio"
            titulo={t("Nenhum produto ainda")}
            frase={t("Com o catálogo vazio, a IA responde que não encontrou o produto, mesmo que você venda.")}
          />
        )
      ) : (
        <div className={cn(carregando && "opacity-60")} aria-busy={carregando}>
          <TabelaDaTela
            rotulo={t("Produtos")}
            testId="lista-produtos"
            linhas={inicial}
            chave={(p) => p.id}
            testIdDaLinha={(p) => `produto-${p.codigo}`}
            aoAbrir={(p) => router.push(`/app/products/${p.id}`)}
            colunas={[
              {
                nome: t("Produto"),
                celula: (p) => {
                  const capa = p.fotos?.[0] ? urlsDasFotos[p.fotos[0]] : undefined;
                  return (
                    <span className="flex min-w-0 items-center gap-3">
                      {capa ? (
                        // URL assinada e curta, de outro host: `next/image` exigiria allowlist no build.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={capa} alt="" className="quina-p size-9 flex-none object-cover" />
                      ) : temCapa ? (
                        <span aria-hidden className="quina-p size-9 flex-none bg-accent-100 dark:bg-accent-soft" />
                      ) : null}
                      <span className="min-w-0">
                        <Link
                          href={`/app/products/${p.id}`}
                          className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                        >
                          {p.nome}
                        </Link>
                        <span className="block text-sm text-text-muted wrap-anywhere">{detalhe(p)}</span>
                      </span>
                    </span>
                  );
                },
              },
              { nome: t("Situação"), celula: (p) => <SituacaoDoProduto produto={p} /> },
              {
                nome: t("Estoque"),
                celula: (p) => (p.controla_estoque ? p.quantidade : t("Sem controle")),
              },
              {
                nome: t("Preço"),
                numero: true,
                celula: (p) => <span data-testid="preco-do-produto">{formatCents(p.preco_cents, p.moeda)}</span>,
              },
              ...(podeEditar
                ? [
                    {
                      nome: t("Ações"),
                      soLeitor: true,
                      soNoComputador: true,
                      celula: (p: Produto) => (
                        <div className="flex justify-end">
                          <MaisDaLinha
                            rotulo={t("Ações de {nome}").replace("{nome}", () => p.nome)}
                            itens={[
                              { nome: t("Editar"), aoEscolher: () => router.push(`/app/products/${p.id}`) },
                              {
                                nome: p.ativo ? t("Desativar") : t("Reativar"),
                                aoEscolher: () => void alternarAtivo(p),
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
        </div>
      )}

      {total > porPagina || (procurando && total > 0) ? (
        <nav
          aria-label={t("Páginas")}
          className="flex flex-wrap items-center justify-between gap-2 text-text-muted"
          data-testid="paginacao-produtos"
        >
          <span className="tabular-nums" data-testid="contagem-produtos">
            {t("{inicio} a {fim} de {total}")
              .replace("{inicio}", String(primeiro))
              .replace("{fim}", String(ultimo))
              .replace("{total}", String(total))}
          </span>
          {total > porPagina ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagina <= 1 || carregando}
                onClick={() => irPara(busca, pagina - 1, filtro)}
                data-testid="pagina-anterior"
              >
                {t("Página anterior")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={ultimo >= total || carregando}
                onClick={() => irPara(busca, pagina + 1, filtro)}
                data-testid="proxima-pagina"
              >
                {t("Próxima página")}
              </Button>
            </div>
          ) : null}
        </nav>
      ) : null}

      {fonteDoFeed}
      {importando ? <ImportarProdutos aoFechar={() => setImportando(false)} /> : null}
    </div>
  );
}

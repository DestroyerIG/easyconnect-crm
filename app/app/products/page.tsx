import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import {
  FAIXA_ALEM_DO_FIM,
  filtroDaBuscaDoCatalogo,
  intervaloDaPagina,
  paginaDaUrl,
  PRODUTOS_POR_PAGINA,
  ultimaPagina,
} from "@/lib/catalogo/busca-da-tela";
import { comCustoDoCatalogo } from "@/lib/catalogo/custo-do-produto";
import { fonteDoFeedNaTela } from "@/lib/catalogo/fonte-do-feed";
import { tagDeIdioma } from "@/lib/i18n/datas";
import { traduzir } from "@/lib/i18n/dicionario";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";
import { COLUNAS_DO_PRODUTO, type Produto } from "@/lib/schemas/produtos";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { assinarFotos, quemVeOCatalogo } from "./_carregar";
import { ProdutosClient } from "./_client";
import { FonteDoFeed } from "./_fonte-do-feed";
import { filtroDaUrl, queryDosProdutos } from "./_url";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Produtos" };

/**
 * O CATÁLOGO DA LOJA — onde o preço que a IA responde é cadastrado.
 *
 * ─── Por que esta tela precisa existir ───────────────────────────────────
 *
 * A ferramenta `crm_search_products` já vinha ligada em todo agente novo, e
 * lia uma tabela que ninguém nunca preencheu. O efeito não era silêncio: era o
 * agente respondendo "não tenho nada com esse nome no catálogo" para uma loja
 * com o estoque cheio. Ferramenta que devolve vazio para 100% das lojas é pior
 * que ferramenta ausente — ela mente com autoridade.
 *
 * ─── Quem pode o quê ─────────────────────────────────────────────────────
 *
 * `viewer` VÊ o catálogo: saber quanto custa é informação de operação, e quem
 * atende precisa dela. Cadastrar e alterar preço é `manager`, e a rota cobra de
 * novo — a tela esconder o botão é cortesia, não autorização. O custo só vai
 * ao navegador de quem edita, lido pelo servidor: a sessão não tem SELECT na
 * coluna (migration 9764).
 */
export default async function ProdutosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { user, orgId, podeEditar } = await quemVeOCatalogo();
  const t = (texto: string) => traduzir(texto, user.idioma);

  // Busca e página moram na URL: o servidor traz só a página pedida, de TODO o
  // catálogo. Antes eram os 500 primeiros, filtrados no navegador — o resto não
  // aparecia nem pela busca (ver `lib/catalogo/busca-da-tela.ts`).
  const parametros = await searchParams;
  const busca = (parametros.busca ?? "").trim();
  const pagina = paginaDaUrl(parametros.pagina);
  const daBusca = filtroDaBuscaDoCatalogo(busca);
  const filtro = filtroDaUrl(parametros.filtro);

  const supabase = await createClient();
  const consultaDoCatalogo = (soContar: boolean) => {
    let q = supabase
      .from("catalog_products")
      .select(soContar ? "id" : COLUNAS_DO_PRODUTO, { count: "exact", head: soContar })
      .eq("organization_id", orgId);
    if (filtro === "ativos") q = q.eq("ativo", true);
    if (filtro === "desativados") q = q.eq("ativo", false);
    // "Sem estoque" é o que a IA diz que acabou: ativo, com controle e zerado.
    if (filtro === "sem-estoque") q = q.eq("ativo", true).eq("controla_estoque", true).lte("quantidade", 0);
    return daBusca ? q.or(daBusca) : q;
  };

  let produtos: Produto[] = [];
  let total = 0;
  // Termo abaixo do piso (uma letra, só pontuação) NÃO vai ao banco e não lista
  // nada — o mesmo desfecho da rota e da busca de contatos. Ignorar o termo
  // mostraria o catálogo inteiro com a palavra na caixa: ruído que parece resposta.
  if (busca === "" || daBusca !== null) {
    const { data, count, error } = await consultaDoCatalogo(false)
      .order("ativo", { ascending: false })
      .order("nome")
      .order("id")
      .range(...intervaloDaPagina(pagina));

    // Página além da última (apagaram o último produto dela, ou o link é antigo):
    // vai para a última que existe, com a mesma busca. Os dois jeitos de o
    // PostgREST dizer isso — 416 quando o início passa do total, e 206 vazio
    // quando começa EXATAMENTE nele — dão no mesmo lugar.
    const alemDoFim = error?.code === FAIXA_ALEM_DO_FIM || (!error && pagina > 1 && (data ?? []).length === 0);
    if (alemDoFim) {
      const agora = error ? (await consultaDoCatalogo(true)).count : count;
      redirect(`/app/products${queryDosProdutos(busca, ultimaPagina(agora ?? 0), filtro)}`);
    }
    // Erro do banco não vira "nenhum produto cadastrado": a tela de erro do app
    // diz que algo falhou, em vez de afirmar que o catálogo está vazio.
    if (error) {
      throw new Error(
        t("Não consegui ler o catálogo: {erro}").replace("{erro}", () => error.message),
      );
    }
    produtos = (data ?? []) as unknown as Produto[];
    if (podeEditar) {
      const comCusto = await comCustoDoCatalogo(orgId, produtos);
      if (!comCusto) throw new Error("Não consegui ler o custo do catálogo.");
      produtos = comCusto;
    }
    total = count ?? produtos.length;
  }

  const capacidadeLigada = (await capacidadesDaOrganizacao(supabase, orgId)).includes(
    "capacidade_do_produto",
  );

  // O módulo `catalogo_por_feed` (doc 322, A): desligado, a seção nem existe e a
  // fonte nem é lida. A leitura é pelo cliente da sessão (RLS da organização).
  let fonteDoFeed: ReactNode = null;
  if (await moduloLigado(createAdminClient(), "catalogo_por_feed")) {
    const { data: linha, error: erroDaFonte } = await supabase
      .from("catalog_feed_sources")
      .select("url,formato,ultima_leitura_em,ultimo_resumo,falhas_seguidas,ultimo_erro")
      .eq("organization_id", orgId)
      .maybeSingle();
    if (erroDaFonte) {
      throw new Error(
        t("Não consegui ler a fonte do catálogo: {erro}").replace(
          "{erro}",
          () => erroDaFonte.message,
        ),
      );
    }
    // A URL inteira (que pode levar token) só para quem pode editar (`manager`+).
    const fonte = linha
      ? fonteDoFeedNaTela(linha, {
          podeVerUrl: podeEditar,
          formatarData: (iso) => new Date(iso).toLocaleString(tagDeIdioma(user.idioma)),
        })
      : null;
    fonteDoFeed = <FonteDoFeed fonte={fonte} podeEditar={podeEditar} />;
  }

  return (
    <ProdutosClient
      inicial={produtos}
      total={total}
      pagina={pagina}
      porPagina={PRODUTOS_POR_PAGINA}
      buscaInicial={busca}
      filtro={filtro}
      urlsDasFotos={await assinarFotos(orgId, produtos)}
      podeEditar={podeEditar}
      capacidadeLigada={capacidadeLigada}
      fonteDoFeed={fonteDoFeed}
    />
  );
}

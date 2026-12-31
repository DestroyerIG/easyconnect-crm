"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Campo, CAMPO } from "@/components/tela/Campo";
import { Liga, SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Selo } from "@/components/tela/Selo";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import {
  corpoDaEdicao,
  quantidadeDoFormulario,
  rascunhoDaEdicao,
  sincronizadoDeOrigem,
  type RascunhoDaEdicao,
} from "@/lib/catalogo/edicao-do-produto";
import { precoParaCentavos, type Produto } from "@/lib/schemas/produtos";
import { DotsThree } from "@/lib/ui/icons";

import { CatalogProductAiPresentation } from "./_apresentacao-ia";
import { FotosDoProduto } from "./_fotos";

const VAZIO: RascunhoDaEdicao = {
  codigo: "",
  nome: "",
  marca: "",
  categoria: "",
  capacidade: "",
  preco: "",
  custo: "",
  quantidade: "0",
  controla_estoque: true,
  descricao: "",
};

function corpoDaCriacao(
  r: RascunhoDaEdicao,
  t: (s: string) => string,
): { corpo: Record<string, unknown>; erro?: undefined } | { erro: string } {
  const preco_cents = precoParaCentavos(r.preco);
  if (preco_cents === null) return { erro: t("Preço inválido. Escreva assim: 5.499,00") };
  const custo_cents = r.custo.trim() === "" ? null : precoParaCentavos(r.custo);
  if (r.custo.trim() !== "" && custo_cents === null) return { erro: t("Custo inválido.") };
  const quantidade = r.controla_estoque ? quantidadeDoFormulario(r.quantidade, t) : 0;
  if (typeof quantidade !== "number") return quantidade;
  return {
    corpo: {
      codigo: r.codigo.trim(),
      nome: r.nome.trim(),
      ...(r.marca.trim() ? { marca: r.marca.trim() } : {}),
      ...(r.categoria.trim() ? { categoria: r.categoria.trim() } : {}),
      ...(r.capacidade.trim() ? { capacidade: r.capacidade.trim() } : {}),
      preco_cents,
      custo_cents,
      controla_estoque: r.controla_estoque,
      quantidade,
      ...(r.descricao.trim() ? { descricao: r.descricao.trim() } : {}),
    },
  };
}

/** Os três blocos de campos, iguais para criar e para editar. `fotos` entra entre a descrição e o estoque. */
function CamposDoProduto({
  prefixo,
  valor,
  aoMudar,
  desligado,
  comCusto,
  capacidadeLigada,
  fotos,
}: {
  /** Também é o começo dos `data-testid`: `produto-nome`, `edicao-nome`. */
  prefixo: "produto" | "edicao";
  valor: RascunhoDaEdicao;
  aoMudar: (novo: RascunhoDaEdicao) => void;
  desligado: boolean;
  comCusto: boolean;
  capacidadeLigada: boolean;
  fotos?: ReactNode;
}) {
  const t = useT();
  type Texto = Exclude<keyof RascunhoDaEdicao, "controla_estoque">;
  const caixa = (campo: Texto) => ({
    id: `${prefixo}-${campo}`,
    "data-testid": `${prefixo}-${campo}`,
    className: CAMPO,
    disabled: desligado,
    value: valor[campo],
    onChange: (e: { target: { value: string } }) => aoMudar({ ...valor, [campo]: e.target.value }),
  });

  return (
    <>
      <SecaoDaTela titulo={t("Produto")}>
        <Campo nome={t("Nome")} para={`${prefixo}-nome`}>
          <input {...caixa("nome")} />
        </Campo>
        <Campo nome={t("Código")} para={`${prefixo}-codigo`}>
          <input {...caixa("codigo")} />
        </Campo>
        <Campo nome={t("Categoria")} para={`${prefixo}-categoria`} opcional>
          <input {...caixa("categoria")} />
        </Campo>
        <Campo nome={t("Marca")} para={`${prefixo}-marca`} opcional>
          <input {...caixa("marca")} />
        </Campo>
        {capacidadeLigada ? (
          <Campo nome={t("Capacidade")} para={`${prefixo}-capacidade`} opcional>
            <input {...caixa("capacidade")} maxLength={60} placeholder={t("Ex.: 128GB")} />
          </Campo>
        ) : null}
        <Campo nome={t("Preço")} para={`${prefixo}-preco`}>
          <input {...caixa("preco")} inputMode="decimal" placeholder="5.499,00" />
        </Campo>
        {comCusto ? (
          <Campo
            nome={t("Custo")}
            para={`${prefixo}-custo`}
            opcional
            ajuda={t("A IA usa para saber até onde negociar. O cliente nunca vê.")}
          >
            <input {...caixa("custo")} inputMode="decimal" placeholder={t("Só a equipe vê")} />
          </Campo>
        ) : null}
      </SecaoDaTela>

      <SecaoDaTela titulo={t("O que a IA conta")} frase={t("Ela repete o que está aqui e não inventa o que faltar.")}>
        <Campo nome={t("Descrição")} para={`${prefixo}-descricao`} opcional>
          <textarea
            {...caixa("descricao")}
            rows={4}
            maxLength={2000}
            placeholder={t("Para que serve, medidas, materiais, diferenciais.")}
          />
        </Campo>
      </SecaoDaTela>

      {fotos}

      <SecaoDaTela titulo={t("Estoque")} frase={t("Desligado, o produto aparece sempre como disponível.")}>
        <Liga
          id={`${prefixo}-controla-estoque`}
          testId={`${prefixo}-controla-estoque`}
          nome={t("Controlar estoque")}
          marcado={valor.controla_estoque}
          desligado={desligado}
          aoMudar={(controla_estoque) => aoMudar({ ...valor, controla_estoque })}
        />
        {valor.controla_estoque ? (
          <Campo nome={t("Quantidade")} para={`${prefixo}-quantidade`}>
            <input {...caixa("quantidade")} inputMode="numeric" />
          </Campo>
        ) : null}
      </SecaoDaTela>
    </>
  );
}

/** Produto novo. Salvo, abre a ficha dele, onde entram as fotos. */
export function NovoProduto({ capacidadeLigada = false }: { capacidadeLigada?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [rascunho, setRascunho] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    const saida = corpoDaCriacao(rascunho, t);
    if (saida.erro !== undefined) {
      toast.error(saida.erro);
      return;
    }
    setSalvando(true);
    try {
      const { data } = await apiClient.post<{ data: { id: string } }>("/api/v1/products", saida.corpo);
      toast.success(t("Produto cadastrado"));
      router.replace(`/app/products/${data.id}`);
    } catch (e) {
      setSalvando(false);
      showApiError(e);
    }
  }

  return (
    <form
      className="grid gap-5"
      data-testid="form-produto"
      onSubmit={(e) => {
        e.preventDefault();
        void salvar();
      }}
    >
      <TopoDaTela
        voltar={{ href: "/app/products", nome: t("Produtos") }}
        titulo={t("Novo produto")}
        frase={t("O que a IA mostra e responde sobre este produto.")}
      >
        <Button type="submit" disabled={salvando} data-testid="salvar-produto">
          {salvando ? t("Salvando…") : t("Salvar produto")}
        </Button>
      </TopoDaTela>
      <CamposDoProduto
        prefixo="produto"
        valor={rascunho}
        aoMudar={setRascunho}
        desligado={salvando}
        comCusto
        capacidadeLigada={capacidadeLigada}
        fotos={
          <SecaoDaTela titulo={t("Fotos")} frase={t("Até 5. A primeira é a capa.")}>
            <p className="text-text-muted">{t("Salve o produto e adicione as fotos em seguida.")}</p>
          </SecaoDaTela>
        }
      />
    </form>
  );
}

/**
 * A ficha do produto. Duas decisões têm régua própria em
 * `lib/catalogo/edicao-do-produto.ts`: grava só o que mudou, e produto que veio
 * de uma integração abre somente leitura, porque a próxima sincronização
 * sobrescreveria. Fotos seguem livres: a integração não mexe nelas.
 */
export function EdicaoDoProduto({
  produto,
  urlsDasFotos,
  podeEditar = true,
  apresentacaoLigada = false,
  capacidadeLigada = false,
}: {
  produto: Produto;
  urlsDasFotos: Record<string, string>;
  podeEditar?: boolean;
  apresentacaoLigada?: boolean;
  capacidadeLigada?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  // A tela pode ser atualizada com o rascunho aberto. Compara com os valores de
  // quando ele abriu, para um campo intocado nunca desfazer uma importação.
  const [inicial, setInicial] = useState(produto);
  const [rascunho, setRascunho] = useState<RascunhoDaEdicao>(() => rascunhoDaEdicao(produto));
  const [salvando, setSalvando] = useState(false);
  const daOrigem = sincronizadoDeOrigem(produto.origem);
  const podeSalvar = podeEditar && !daOrigem;

  async function salvar() {
    const { corpo, erro } = corpoDaEdicao(rascunho, inicial, t);
    if (erro) {
      toast.error(erro);
      return;
    }
    if (Object.keys(corpo).length === 0) {
      toast.error(t("Nada para alterar."));
      return;
    }
    setSalvando(true);
    try {
      await apiClient.patch(`/api/v1/products/${produto.id}`, corpo);
      toast.success(t("Produto atualizado"));
      setInicial({ ...inicial, ...corpo } as Produto);
      router.refresh();
    } catch (e) {
      showApiError(e);
    } finally {
      setSalvando(false);
    }
  }

  async function alternarAtivo() {
    try {
      await apiClient.patch(`/api/v1/products/${produto.id}`, { ativo: !produto.ativo });
      toast.success(produto.ativo ? t("Produto desativado") : t("Produto reativado"));
      router.refresh();
    } catch (e) {
      showApiError(e);
    }
  }

  return (
    <div className="grid gap-5" data-testid={`edicao-${produto.codigo}`}>
      <TopoDaTela
        voltar={{ href: "/app/products", nome: t("Produtos") }}
        titulo={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 wrap-anywhere">{produto.nome}</span>
            {produto.ativo ? null : <Selo className="font-sans">{t("Desativado")}</Selo>}
          </span>
        }
        frase={t("O que a IA mostra e responde sobre este produto.")}
      >
        {podeSalvar ? (
          <Button onClick={() => void salvar()} disabled={salvando} data-testid="salvar-edicao">
            {salvando ? t("Salvando…") : t("Salvar produto")}
          </Button>
        ) : null}
        {podeEditar ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" data-so-icone className={BOTAO_MAIS} aria-label={t("Mais ações")}>
                <DotsThree weight="bold" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="min-h-11"
                onSelect={() => void alternarAtivo()}
                data-testid={`alternar-${produto.codigo}`}
              >
                {produto.ativo ? t("Desativar") : t("Reativar")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </TopoDaTela>

      {daOrigem ? (
        <p
          className="quina-p bg-[#ffe3dc] px-4 py-3 font-semibold text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]"
          data-testid="aviso-sincronizado"
        >
          {t("Este produto vem de {origem}. Edite lá: o que mudar aqui se perde na próxima sincronização.").replace(
            "{origem}",
            () => produto.origem,
          )}
        </p>
      ) : podeEditar ? null : (
        <p className="text-text-muted">{t("Só gerentes editam.")}</p>
      )}

      <CamposDoProduto
        prefixo="edicao"
        valor={rascunho}
        aoMudar={setRascunho}
        desligado={!podeSalvar || salvando}
        comCusto={podeEditar}
        capacidadeLigada={capacidadeLigada}
        fotos={
          <SecaoDaTela
            titulo={t("Fotos")}
            frase={t("Até 5. A primeira é a capa, e a IA manda nesta ordem.")}
          >
            <FotosDoProduto produto={produto} urls={urlsDasFotos} podeEditar={podeEditar} />
          </SecaoDaTela>
        }
      />
      {podeEditar && apresentacaoLigada ? (
        <CatalogProductAiPresentation product={produto} photoUrls={urlsDasFotos} />
      ) : null}
    </div>
  );
}

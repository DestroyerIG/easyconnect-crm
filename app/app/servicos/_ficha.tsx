"use client";
/**
 * A ficha do serviço: cria e edita o que as rotas `/api/v1/servicos` aceitam.
 *
 * ─── O que esta tela NÃO faz, e por quê ────────────────────────────────────
 *
 * - **Editar uma variação.** O `PATCH /api/v1/servicos/[id]` exige a revisão
 *   que quem edita viu, e a resposta montada (`VariacaoDoServico`) não traz a
 *   revisão da variação. Sem ela não há PATCH válido; a variação se desativa e
 *   se cadastra de novo.
 * - **Desativar pela rota de serviço.** O schema do PATCH de serviço não tem
 *   `ativo`. O serviço É um item do catálogo, e desativar um item é o
 *   `PATCH /api/v1/products/[id]` com `{ ativo }` — o mesmo botão da tela de
 *   produtos.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Campo, CAMPO, Segmento } from "@/components/tela/Campo";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Liga, SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Selo } from "@/components/tela/Selo";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import {
  TIPOS_DE_SERVICO,
  UNIDADES_POR_TIPO,
  type ServicoMontado,
  type TipoDeServico,
  type UnidadeDeCobranca,
} from "@/lib/catalogo/servicos";
import { formatCents } from "@/lib/money";
import { precoParaCentavos } from "@/lib/schemas/produtos";
import { DotsThree } from "@/lib/ui/icons";

import {
  CHAVE,
  corpoDoRascunho,
  lerRecusa,
  rascunhoDe,
  ROTULO_DA_UNIDADE,
  ROTULO_DO_TIPO,
  textoDasRecusas,
  VAZIO,
  type Rascunho,
} from "./_rascunho";

function AvisoDaRecusa({ id, mensagem }: { id?: string; mensagem: string }) {
  return mensagem ? (
    <p id={id} role="alert" className="mt-1 text-error-fg">
      {mensagem}
    </p>
  ) : null;
}

function Formulario({ servico, podeEditar, moeda }: { servico?: ServicoMontado; podeEditar: boolean; moeda?: string }) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  // Compara com o que estava aberto, não com o que chega depois: uma releitura
  // no meio da edição não apaga o que a pessoa já escreveu.
  const [inicial, setInicial] = useState<Rascunho>(() => (servico ? rascunhoDe(servico) : VAZIO));
  const [r, setR] = useState<Rascunho>(inicial);
  const campo = (nome: string) => `servico-${nome}`;

  const salvar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      servico
        ? apiClient.patch<{ data: { id: string } }>(`/api/v1/servicos/${servico.id}`, corpo)
        : apiClient.post<{ data: { id: string } }>("/api/v1/servicos", corpo),
    onSuccess: ({ data }) => {
      toast.success(servico ? t("Serviço atualizado") : t("Serviço cadastrado"));
      void qc.invalidateQueries({ queryKey: CHAVE });
      if (servico) setInicial(r);
      else router.replace(`/app/servicos/${data.id}`);
    },
    onError: (erro) => {
      if (lerRecusa(erro).mostrarToast) showApiError(erro);
      // 409 de revisão: outra pessoa salvou antes. Recarregar traz a versão nova.
      void qc.invalidateQueries({ queryKey: CHAVE });
    },
  });

  const alternarAtivo = useMutation({
    mutationFn: (ativo: boolean) => apiClient.patch(`/api/v1/products/${servico!.id}`, { ativo }),
    onSuccess: (_r, ativo) => {
      toast.success(ativo ? t("Serviço reativado") : t("Serviço desativado"));
      void qc.invalidateQueries({ queryKey: CHAVE });
    },
    onError: (erro) => showApiError(erro),
  });

  const recusas = lerRecusa(salvar.error).regras;
  const erroSinal = textoDasRecusas(recusas.filter((x) => x.campo === "sinal").map((x) => x.codigo), t);
  const outrosErros = textoDasRecusas(recusas.filter((x) => x.campo !== "sinal").map((x) => x.codigo), t);

  function mudar(novo: Partial<Rascunho>) {
    if (salvar.isError) salvar.reset();
    setR((antes) => ({ ...antes, ...novo }));
  }

  function enviar() {
    // Sem a revisão que a pessoa viu, a rota recusa a edição.
    if (servico && servico.revision === null) return;
    const saida = corpoDoRascunho(
      r,
      t,
      servico ? { revision: servico.revision ?? 0, precoOriginal: inicial.preco } : undefined,
    );
    if ("erro" in saida) {
      toast.error(saida.erro);
      return;
    }
    salvar.mutate(saida.corpo);
  }

  function trocarTipo(tipo: TipoDeServico) {
    // Cada tipo só aceita a sua família de unidades: trocar o tipo leva a
    // unidade para a primeira compatível, em vez de deixar uma que a rota recusa.
    const unidades = UNIDADES_POR_TIPO[tipo];
    mudar({ tipo, unidade: unidades.includes(r.unidade) ? r.unidade : unidades[0]! });
  }

  return (
    <form
      className="grid gap-5"
      data-testid="form-servico"
      onSubmit={(e) => {
        e.preventDefault();
        enviar();
      }}
    >
      <TopoDaTela
        voltar={{ href: "/app/servicos", nome: t("Serviços") }}
        titulo={
          servico ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0 wrap-anywhere">{servico.nome}</span>
              {servico.ativo ? null : <Selo className="font-sans">{t("Desativado")}</Selo>}
            </span>
          ) : (
            t("Novo serviço")
          )
        }
        frase={t("O que é vendido com hora marcada, projeto ou plano.")}
      >
        {podeEditar ? (
          <Button type="submit" disabled={salvar.isPending || (servico && servico.revision === null)}>
            {salvar.isPending ? t("Salvando…") : t("Salvar serviço")}
          </Button>
        ) : null}
        {podeEditar && servico ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" data-so-icone className={BOTAO_MAIS} aria-label={t("Mais ações")}>
                <DotsThree weight="bold" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="min-h-11" onSelect={() => alternarAtivo.mutate(!servico.ativo)}>
                {servico.ativo ? t("Desativar") : t("Reativar")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </TopoDaTela>

      {podeEditar ? null : <p className="text-text-muted">{t("Só gerentes editam.")}</p>}
      {outrosErros ? (
        <QuadroDaTela>
          <AvisoDaRecusa mensagem={outrosErros} />
        </QuadroDaTela>
      ) : null}

      {/* `contents`: o fieldset só desliga os campos, sem entrar no desenho. */}
      <fieldset disabled={!podeEditar || salvar.isPending} className="contents">
        <SecaoDaTela titulo={t("Serviço")}>
          <Campo nome={t("Nome")} para={campo("nome")}>
            <input id={campo("nome")} className={CAMPO} value={r.nome} onChange={(e) => mudar({ nome: e.target.value })} />
          </Campo>
          <Campo nome={t("Código")} para={campo("codigo")}>
            <input
              id={campo("codigo")}
              className={CAMPO}
              value={r.codigo}
              onChange={(e) => mudar({ codigo: e.target.value })}
            />
          </Campo>
          <Segmento
            nome={t("Tipo")}
            testId="servico-tipo"
            valor={r.tipo}
            aoMudar={trocarTipo}
            opcoes={TIPOS_DE_SERVICO.map((valor) => ({ valor, nome: t(ROTULO_DO_TIPO[valor]) }))}
          />
          <Campo
            nome={t("Preço")}
            para={campo("preco")}
            ajuda={
              servico && servico.variacoes.length > 0
                ? t("Deixe em branco para manter o preço atual deste serviço.")
                : undefined
            }
          >
            <input
              id={campo("preco")}
              className={CAMPO}
              inputMode="decimal"
              placeholder="0,00"
              value={r.preco}
              onChange={(e) => mudar({ preco: e.target.value })}
            />
          </Campo>
          <Campo nome={t("Cobrança")} para={campo("unidade")}>
            <select
              id={campo("unidade")}
              className={CAMPO}
              value={r.unidade}
              onChange={(e) => mudar({ unidade: e.target.value as UnidadeDeCobranca })}
            >
              {UNIDADES_POR_TIPO[r.tipo].map((unidade) => (
                <option key={unidade} value={unidade}>
                  {t(ROTULO_DA_UNIDADE[unidade])}
                </option>
              ))}
            </select>
          </Campo>
          {r.tipo === "projeto" ? (
            <Campo nome={t("Prazo em dias úteis")} para={campo("prazo")} opcional>
              <input
                id={campo("prazo")}
                className={CAMPO}
                inputMode="numeric"
                value={r.prazo}
                onChange={(e) => mudar({ prazo: e.target.value })}
              />
            </Campo>
          ) : null}
        </SecaoDaTela>

        <SecaoDaTela titulo={t("Sinal")} frase={t("Cobrado antes para garantir o horário.")}>
          <Segmento
            nome={t("Pedir sinal")}
            testId="servico-sinal"
            valor={r.sinalTipo || "nao"}
            aoMudar={(v) => mudar({ sinalTipo: v === "nao" ? "" : v, sinalValor: "" })}
            opcoes={[
              { valor: "nao", nome: t("Não") },
              { valor: "percentual", nome: t("Percentual") },
              { valor: "fixo", nome: t("Valor fixo") },
            ]}
          />
          {r.sinalTipo ? (
            <Campo
              nome={r.sinalTipo === "percentual" ? t("Percentual do preço") : t("Valor do sinal")}
              para={campo("sinal-valor")}
            >
              <input
                id={campo("sinal-valor")}
                className={CAMPO}
                inputMode="decimal"
                placeholder={r.sinalTipo === "percentual" ? "30" : "50,00"}
                aria-invalid={erroSinal ? true : undefined}
                aria-describedby={erroSinal ? campo("sinal-erro") : undefined}
                value={r.sinalValor}
                onChange={(e) => mudar({ sinalValor: e.target.value })}
              />
              <AvisoDaRecusa id={campo("sinal-erro")} mensagem={erroSinal} />
            </Campo>
          ) : (
            <AvisoDaRecusa mensagem={erroSinal} />
          )}
        </SecaoDaTela>

        <SecaoDaTela titulo={t("O que a IA conta")} frase={t("Ela repete o que está aqui e não inventa o que faltar.")}>
          <Campo nome={t("Descrição")} para={campo("descricao")} opcional>
            <textarea
              id={campo("descricao")}
              className={CAMPO}
              rows={3}
              value={r.descricao}
              onChange={(e) => mudar({ descricao: e.target.value })}
            />
          </Campo>
          <Campo
            nome={t("Instruções para a IA")}
            para={campo("instrucoes")}
            opcional
            ajuda={t("Orientam a conversa. A IA não repete este texto ao cliente.")}
          >
            <textarea
              id={campo("instrucoes")}
              className={CAMPO}
              rows={3}
              value={r.instrucoes}
              onChange={(e) => mudar({ instrucoes: e.target.value })}
            />
          </Campo>
          <Liga
            id={campo("ia-oferece")}
            nome={t("A IA pode oferecer este serviço")}
            marcado={r.iaOferece}
            desligado={!podeEditar || salvar.isPending}
            aoMudar={(iaOferece) => mudar({ iaOferece })}
          />
        </SecaoDaTela>
      </fieldset>

      {servico && moeda ? <Variacoes servico={servico} podeEditar={podeEditar} moeda={moeda} /> : null}
    </form>
  );
}

function Variacoes({ servico, podeEditar, moeda }: { servico: ServicoMontado; podeEditar: boolean; moeda: string }) {
  const t = useT();
  const qc = useQueryClient();
  const [nova, setNova] = useState(false);

  const alternarAtivo = useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) => apiClient.patch(`/api/v1/products/${id}`, { ativo }),
    onSuccess: (_r, { ativo }) => {
      toast.success(ativo ? t("Variação reativada") : t("Variação desativada"));
      void qc.invalidateQueries({ queryKey: CHAVE });
    },
    onError: (erro) => showApiError(erro),
  });

  if (!podeEditar && servico.variacoes.length === 0) return null;
  return (
    <SecaoDaTela titulo={t("Variações")} frase={t("O mesmo serviço em tamanhos ou versões, cada um com o seu preço.")}>
      {servico.variacoes.length > 0 ? (
        <ul className="grid">
          {servico.variacoes.map((v) => (
            <li
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border/70 py-3 first:pt-0 last:border-b-0"
            >
              <span className="min-w-0">
                <span className="font-semibold wrap-anywhere">{v.nome}</span>
                <span className="block text-sm text-text-muted wrap-anywhere">
                  {v.ativo ? v.codigo : `${v.codigo}, ${t("desativada")}`}
                </span>
              </span>
              <span className="flex items-center gap-3">
                <span className="font-display text-[17px] font-semibold tabular-nums">
                  {v.preco_cents === 0 ? t("Grátis") : formatCents(v.preco_cents, moeda)}
                </span>
                {podeEditar ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={alternarAtivo.isPending}
                    aria-label={(v.ativo ? t("Desativar {nome}") : t("Reativar {nome}")).replace("{nome}", () => v.nome)}
                    onClick={() => alternarAtivo.mutate({ id: v.id, ativo: !v.ativo })}
                  >
                    {v.ativo ? t("Desativar") : t("Reativar")}
                  </Button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {podeEditar ? (
        <Button type="button" variant="outline" className="w-fit" onClick={() => setNova(true)}>
          {t("Nova variação")}
        </Button>
      ) : null}
      {nova ? <NovaVariacao pai={servico} aoFechar={() => setNova(false)} /> : null}
    </SecaoDaTela>
  );
}

function NovaVariacao({ pai, aoFechar }: { pai: ServicoMontado; aoFechar: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [codigo, setCodigo] = useState("");
  const [preco, setPreco] = useState("");

  const salvar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => apiClient.post("/api/v1/servicos", corpo),
    onSuccess: () => {
      toast.success(t("Variação cadastrada"));
      void qc.invalidateQueries({ queryKey: CHAVE });
      aoFechar();
    },
    onError: (erro) => {
      if (lerRecusa(erro).mostrarToast) showApiError(erro);
    },
  });

  const regras = lerRecusa(salvar.error).regras.map((recusa) => recusa.codigo);
  const erroPreco = regras.includes("sinal_fixo_acima_do_preco")
    ? t("Aumente o preço da variação ou reduza o sinal fixo do serviço.")
    : "";
  const outrosErros = textoDasRecusas(regras.filter((regra) => regra !== "sinal_fixo_acima_do_preco"), t);

  function enviar() {
    const centavos = precoParaCentavos(preco);
    if (centavos === null) {
      toast.error(t("Preço inválido. Escreva assim: 5.499,00"));
      return;
    }
    // A variação só tem nome, código e preço: tipo, unidade, prazo e sinal são
    // do principal, e a rota recusa a variação que os mande.
    salvar.mutate({ pai_id: pai.id, nome: nome.trim(), codigo: codigo.trim(), preco_cents: centavos });
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !salvar.isPending && aoFechar()}>
      <DialogContent>
        <form
          className="grid gap-4"
          data-testid="form-variacao"
          onChange={() => {
            if (salvar.isError) salvar.reset();
          }}
          onSubmit={(e) => {
            e.preventDefault();
            // O portal da janela borbulha até o formulário da ficha, que salvaria o serviço junto.
            e.stopPropagation();
            enviar();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("Nova variação")}</DialogTitle>
            <DialogDescription>
              {t("O tipo, a cobrança e o sinal são os de {nome}.").replace("{nome}", () => pai.nome)}
            </DialogDescription>
          </DialogHeader>
          <Campo nome={t("Nome da variação")} para="variacao-nome">
            <input id="variacao-nome" className={CAMPO} value={nome} onChange={(e) => setNome(e.target.value)} />
          </Campo>
          <Campo nome={t("Código da variação")} para="variacao-codigo">
            <input id="variacao-codigo" className={CAMPO} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </Campo>
          <Campo nome={t("Preço da variação")} para="variacao-preco">
            <input
              id="variacao-preco"
              className={CAMPO}
              inputMode="decimal"
              placeholder="0,00"
              value={preco}
              aria-invalid={Boolean(erroPreco)}
              aria-describedby={erroPreco ? "variacao-preco-erro" : undefined}
              onChange={(e) => setPreco(e.target.value)}
            />
            <AvisoDaRecusa id="variacao-preco-erro" mensagem={erroPreco} />
          </Campo>
          <AvisoDaRecusa mensagem={outrosErros} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={aoFechar} disabled={salvar.isPending}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={salvar.isPending}>
              {salvar.isPending ? t("Salvando…") : t("Adicionar variação")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NovoServico() {
  return <Formulario podeEditar />;
}

export function FichaDoServico({ id, podeEditar, moeda }: { id: string; podeEditar: boolean; moeda: string }) {
  const t = useT();
  const consulta = useQuery({
    queryKey: [...CHAVE, id],
    queryFn: () => apiClient.get<{ data: ServicoMontado }>(`/api/v1/servicos/${id}`),
  });

  if (consulta.data) return <Formulario servico={consulta.data.data} podeEditar={podeEditar} moeda={moeda} />;
  return (
    <div className="grid gap-5">
      <TopoDaTela voltar={{ href: "/app/servicos", nome: t("Serviços") }} titulo={t("Serviço")} />
      {consulta.isError ? (
        <QuadroDaTela>
          <p role="alert" className="mb-3 text-error-fg">
            {t("Não consegui carregar este serviço.")}
          </p>
          <Button variant="outline" size="sm" onClick={() => void consulta.refetch()}>
            {t("Tentar de novo")}
          </Button>
        </QuadroDaTela>
      ) : (
        <div role="status" aria-label={t("Carregando…")}>
          <Skeleton className="quina h-64 w-full" />
        </div>
      )}
    </div>
  );
}

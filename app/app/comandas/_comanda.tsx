"use client";
/**
 * Uma comanda: o que foi feito, o total e o recebimento.
 *
 * ⚠️ O TOTAL VEM DA API (ver a nota em `_client.tsx`): nada aqui soma item.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isToday } from "date-fns";
import { useState } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Campo, CAMPO, Segmento } from "@/components/tela/Campo";
import { DadosEmPares, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { usePessoasDaAgenda } from "@/hooks/agenda/usePessoasDaAgenda";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { centavosParaTexto } from "@/lib/catalogo/edicao-do-produto";
import { formatCents, parseReaisToCents } from "@/lib/money";
import { DotsThree, X } from "@/lib/ui/icons";

import { numeroDaComanda, type Comanda, type Forma, type Item } from "./_comum";
import { SituacaoDaComanda } from "./_situacao";

type Tipo = { id: string; name: string; default_price_cents: number | null };
type Janela = "servico" | "avulso" | "receber" | "cancelar" | "estornar";

const VOLTAR = "/app/comandas";

export function ComandaAberta({
  id,
  podeLancar,
  podeEstornar,
}: {
  id: string;
  podeLancar: boolean;
  podeEstornar: boolean;
}) {
  const t = useT();
  const qc = useQueryClient();
  const data = useDataEscrita();
  const pessoas = usePessoasDaAgenda();
  const [janela, setJanela] = useState<Janela | null>(null);
  const fechar = () => setJanela(null);

  const detalhe = useQuery({
    queryKey: ["comandas", id],
    queryFn: async () => (await apiClient.get<{ data: Comanda }>(`/api/v1/financeiro/comandas/${id}`)).data,
  });
  const comanda = detalhe.data ?? null;

  const formas = useQuery({
    queryKey: ["financeiro", "catalogo", "formas_de_pagamento"],
    queryFn: async () =>
      (await apiClient.get<{ data: Forma[] }>("/api/v1/financeiro/catalogo/formas_de_pagamento")).data,
  });

  const contactId = comanda?.contact_id ?? null;
  // Mesma chave e mesma leitura do campo "Cliente" (`VinculoDaMarcacao`).
  const cliente = useQuery({
    queryKey: ["agenda", "vinculos", contactId],
    enabled: Boolean(contactId),
    queryFn: async () =>
      (
        await apiClient.get<{ data: { contacts?: { id: string; name: string }[] } }>(
          `/api/v1/agenda/vinculos?${new URLSearchParams({ contact_id: contactId! })}`,
        )
      ).data,
  });

  // O saldo de pontos do cliente, ao lado do total. Sem isto, quem está no
  // balcão teria de abrir a ficha em outra tela para saber se o prêmio já pode
  // ser dado — e, na prática, não perguntaria.
  const fidelidade = useQuery({
    queryKey: ["fidelidade", contactId],
    enabled: Boolean(contactId),
    queryFn: async () =>
      (await apiClient.get<{ data: { saldo: number } }>(`/api/v1/financeiro/fidelidade?contact_id=${contactId}`)).data,
  });

  const recarregar = () => {
    void qc.invalidateQueries({ queryKey: ["comandas"] });
    // A finalização dá o ponto de fidelidade. Sem invalidar, o saldo continuaria
    // mostrando o de antes da venda.
    void qc.invalidateQueries({ queryKey: ["fidelidade"] });
  };
  const rota = `/api/v1/financeiro/comandas/${id}`;

  const incluirItem = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => apiClient.post(`${rota}/itens`, corpo),
    onSuccess: () => {
      recarregar();
      fechar();
    },
    onError: showApiError,
  });
  const removerItem = useMutation({
    mutationFn: (itemId: string) => apiClient.delete(`${rota}/itens/${itemId}`),
    onSuccess: recarregar,
    onError: showApiError,
  });
  const alterar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => apiClient.patch(rota, corpo),
    onSuccess: () => {
      recarregar();
      fechar();
    },
    onError: showApiError,
  });
  const finalizar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => apiClient.post(`${rota}/finalizar`, corpo),
    onSuccess: () => {
      toast.success(t("Pagamento confirmado"));
      recarregar();
      fechar();
    },
    onError: showApiError,
  });
  const estornar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => apiClient.post(`${rota}/estornar`, corpo),
    onSuccess: () => {
      toast.success(t("Pagamento estornado"));
      recarregar();
      fechar();
    },
    onError: showApiError,
  });

  if (!comanda) {
    return (
      <div className="grid gap-5">
        <TopoDaTela voltar={{ href: VOLTAR, nome: t("Comandas") }} titulo={t("Comanda")} />
        {detalhe.isError ? (
          <QuadroDaTela>
            <p role="alert" className="mb-3 text-error-fg">
              {t("Não consegui carregar os dados agora.")}
            </p>
            <Button variant="outline" onClick={() => void detalhe.refetch()} disabled={detalhe.isFetching}>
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

  const moeda = comanda.currency ?? "BRL";
  const numero = numeroDaComanda(comanda.number);
  const nomeDoCliente = cliente.data?.contacts?.[0]?.name;
  const nomeDe = (pessoa: string | null | undefined) => pessoas.data?.find((p) => p.id === pessoa)?.nome;
  const quando = (iso: string) => {
    const d = new Date(iso);
    return isToday(d) ? t("às {hora}").replace("{hora}", format(d, "HH:mm")) : t("em {data}").replace("{data}", () => data(d, { hora: true }));
  };
  const emAberto = comanda.status === "open" && podeLancar;
  const podeDesfazer = comanda.status === "finalized" && !comanda.reversed_at && podeEstornar;

  function frase(c: Comanda) {
    const partes: string[] = [];
    if (nomeDoCliente) partes.push(t("Número {n}.").replace("{n}", numero));
    const quem = nomeDe(c.attendant_user_id);
    if (c.created_at) {
      partes.push(
        (quem ? t("Aberta {quando} por {nome}.") : t("Aberta {quando}."))
          .replace("{quando}", () => quando(c.created_at!))
          .replace("{nome}", () => quem ?? ""),
      );
    }
    if (c.finalized_at) partes.push(t("Paga {quando}.").replace("{quando}", () => quando(c.finalized_at!)));
    if (c.reversed_at) partes.push(t("Estornada {quando}.").replace("{quando}", () => quando(c.reversed_at!)));
    if (c.cancelled_at) partes.push(t("Cancelada {quando}.").replace("{quando}", () => quando(c.cancelled_at!)));
    return partes.join(" ");
  }

  return (
    <div className="grid gap-5">
      <TopoDaTela
        voltar={{ href: VOLTAR, nome: t("Comandas") }}
        titulo={
          nomeDoCliente
            ? t("Comanda de {nome}").replace("{nome}", () => nomeDoCliente)
            : t("Comanda {n}").replace("{n}", numero)
        }
        frase={frase(comanda)}
      >
        {emAberto ? (
          <Button onClick={() => setJanela("receber")} data-testid="fechar-e-receber">
            {t("Fechar e receber")}
          </Button>
        ) : null}
        {emAberto || podeDesfazer ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-so-icone
                className={BOTAO_MAIS}
                aria-label={t("Mais ações")}
                data-testid="mais-da-comanda"
              >
                <DotsThree weight="bold" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {emAberto ? (
                <DropdownMenuItem
                  className="min-h-11 text-error-fg"
                  onSelect={() => setJanela("cancelar")}
                  data-testid="cancelar-comanda"
                >
                  {t("Cancelar comanda")}
                </DropdownMenuItem>
              ) : null}
              {podeDesfazer ? (
                <DropdownMenuItem
                  className="min-h-11 text-error-fg"
                  onSelect={() => setJanela("estornar")}
                  data-testid="abrir-estorno"
                >
                  {t("Estornar pagamento")}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </TopoDaTela>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,3fr)_minmax(260px,2fr)]">
        <QuadroDaTela>
          {(comanda.sale_items ?? []).length > 0 ? (
            <TabelaDaTela
              rotulo={t("O que foi feito")}
              linhas={comanda.sale_items ?? []}
              chave={(i) => i.id}
              colunas={[
                {
                  nome: t("Item"),
                  celula: (i) => (
                    <div className="min-w-0 wrap-anywhere">
                      {i.quantity > 1 ? `${i.quantity} x ${i.description}` : i.description}
                      {i.commission_percent > 0 ? (
                        <span className="block text-sm text-text-muted">
                          {t("Comissão de {n}%").replace("{n}", String(i.commission_percent))}
                        </span>
                      ) : null}
                    </div>
                  ),
                },
                { nome: t("Quem fez"), celula: (i) => nomeDe(i.attendant_user_id) ?? "" },
                { nome: t("Valor"), numero: true, celula: (i) => formatCents(i.total_cents, moeda) },
                ...(emAberto
                  ? [
                      {
                        nome: t("Remover"),
                        soLeitor: true,
                        celula: (i: Item) => (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              aria-label={t("Remover {nome}").replace("{nome}", () => i.description)}
                              disabled={removerItem.isPending}
                              onClick={() => removerItem.mutate(i.id)}
                              className="-mr-2 grid size-9 place-items-center rounded-full text-text-muted hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-50 max-md:size-11"
                            >
                              <X size={16} aria-hidden />
                            </button>
                          </div>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          ) : (
            <p className="text-text-muted">{t("Nada nesta comanda ainda.")}</p>
          )}
          {emAberto ? (
            <div className="mt-4 flex flex-wrap gap-2 max-md:*:flex-1">
              <Button variant="outline" onClick={() => setJanela("servico")} data-testid="adicionar-servico">
                {t("Adicionar serviço")}
              </Button>
              <Button variant="outline" onClick={() => setJanela("avulso")} data-testid="adicionar-avulso">
                {t("Adicionar item avulso")}
              </Button>
            </div>
          ) : null}
        </QuadroDaTela>

        <QuadroDaTela
          calmo
          titulo={t("Total")}
          aoLado={<SituacaoDaComanda comanda={comanda} formas={formas.data ?? []} />}
        >
          <p
            className="mb-3 font-display text-[38px] leading-tight font-semibold tabular-nums"
            data-testid="total-da-comanda"
          >
            {formatCents(comanda.total_cents, moeda)}
          </p>
          {emAberto ? (
            <Desconto
              key={comanda.discount_cents}
              atual={comanda.discount_cents ?? 0}
              moeda={moeda}
              ocupado={alterar.isPending}
              aoGravar={(discount_cents) => alterar.mutate({ discount_cents })}
            />
          ) : null}
          <DadosEmPares
            className="mt-4"
            pares={[
              [
                t("Desconto"),
                !emAberto && comanda.discount_cents > 0 ? formatCents(comanda.discount_cents, moeda) : null,
              ],
              [
                t("Pontos de fidelidade"),
                fidelidade.data ? (
                  <span key="saldo" data-testid="saldo-de-fidelidade">
                    {fidelidade.data.saldo}
                  </span>
                ) : null,
              ],
              [t("Observação"), comanda.notes],
              [t("Motivo do estorno"), comanda.reverse_reason],
            ]}
          />
        </QuadroDaTela>
      </div>

      {janela === "servico" || janela === "avulso" ? (
        <AdicionarItem
          comServico={janela === "servico"}
          // A régua do preço digitado é a da COMANDA aberta, que é a mesma com
          // que a tela escreve o total ao lado (#3367).
          moeda={moeda}
          pessoas={pessoas.data ?? []}
          ocupado={incluirItem.isPending}
          aoFechar={fechar}
          aoIncluir={(corpo) => incluirItem.mutate(corpo)}
        />
      ) : null}
      {janela === "receber" ? (
        <Receber
          comanda={comanda}
          moeda={moeda}
          formas={formas.data ?? []}
          ocupado={finalizar.isPending}
          aoFechar={fechar}
          aoConfirmar={(corpo) => finalizar.mutate(corpo)}
        />
      ) : null}
      {janela === "estornar" ? (
        <Estorno
          valor={formatCents(comanda.total_cents, moeda)}
          ocupado={estornar.isPending}
          aoFechar={fechar}
          aoEstornar={(reason) => estornar.mutate({ reason })}
        />
      ) : null}
      <AlertDialog open={janela === "cancelar"} onOpenChange={(aberto) => !aberto && fechar()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Cancelar esta comanda?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("Ela sai das abertas e nada é cobrado. Não dá para reabrir.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Voltar")}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={alterar.isPending}
              onClick={() => alterar.mutate({ cancel: true })}
              data-testid="confirmar-cancelamento"
            >
              {t("Cancelar comanda")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Desconto({
  atual,
  moeda,
  ocupado,
  aoGravar,
}: {
  atual: number;
  moeda: string;
  ocupado: boolean;
  aoGravar: (centavos: number) => void;
}) {
  const t = useT();
  const inicial = atual > 0 ? centavosParaTexto(atual) : "";
  const [valor, setValor] = useState(inicial);
  const centavos = valor.trim() === "" ? 0 : parseReaisToCents(valor, moeda);
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (centavos !== null && centavos !== atual) aoGravar(centavos);
      }}
    >
      <div className="min-w-0 flex-1">
        <Campo nome={t("Desconto")} para="desconto-da-comanda">
          <input
            id="desconto-da-comanda"
            data-testid="desconto-da-comanda"
            className={CAMPO}
            inputMode="decimal"
            placeholder="0,00"
            aria-invalid={centavos === null ? true : undefined}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
          />
        </Campo>
      </div>
      {valor !== inicial ? (
        <Button type="submit" variant="outline" disabled={ocupado || centavos === null}>
          {t("Aplicar")}
        </Button>
      ) : null}
    </form>
  );
}

function AdicionarItem({
  comServico,
  moeda,
  pessoas,
  ocupado,
  aoFechar,
  aoIncluir,
}: {
  comServico: boolean;
  /** A moeda em que o preço é digitado (#3367) — a da comanda aberta. */
  moeda: string;
  pessoas: readonly { id: string; nome: string }[];
  ocupado: boolean;
  aoFechar: () => void;
  aoIncluir: (corpo: Record<string, unknown>) => void;
}) {
  const t = useT();
  const [descricao, setDescricao] = useState("");
  const [preco, setPreco] = useState({ valor: "", manual: false });
  const [tipoId, setTipoId] = useState("");
  const [quem, setQuem] = useState("");

  const tipos = useQuery({
    queryKey: ["agenda", "tipos"],
    enabled: comServico,
    queryFn: async () => (await apiClient.get<{ data: Tipo[] }>("/api/v1/agenda/tipos")).data,
  });

  // O preço é digitado na moeda da comanda e convertido AQUI. `parseReaisToCents`
  // lê o separador pela régua dessa moeda (#3367) e devolve null no que não é
  // dinheiro, e o botão fica desabilitado — em vez de mandar `NaN` para uma rota
  // que lança venda.
  const cents = parseReaisToCents(preco.valor, moeda);
  const pode = descricao.trim().length > 0 && cents !== null && !ocupado;

  function escolherServico(id: string) {
    setTipoId(id);
    // A descrição acompanha o serviço escolhido, e continua editável: o que vai
    // para a linha da venda é o TEXTO, congelado, porque o nome do serviço muda e
    // a venda de ontem não.
    const escolhido = tipos.data?.find((x) => x.id === id);
    if (escolhido?.name) setDescricao(escolhido.name);
    // O preço sugerido é do serviço: só o valor digitado à mão sobrevive à troca.
    if (!preco.manual) {
      const padrao = escolhido?.default_price_cents;
      setPreco({ valor: padrao == null ? "" : (padrao / 100).toFixed(2), manual: false });
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !ocupado && aoFechar()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pode) return;
            aoIncluir({
              description: descricao.trim(),
              unit_price_cents: cents,
              event_type_id: tipoId || null,
              quantity: 1,
              // Sem escolha, o servidor põe quem atendeu o agendamento ou abriu a comanda.
              ...(quem ? { attendant_user_id: quem } : {}),
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{comServico ? t("Adicionar serviço") : t("Adicionar item avulso")}</DialogTitle>
            <DialogDescription>
              {comServico
                ? t("O preço vem do cadastro, e você pode mudar.")
                : t("Um produto ou outra cobrança. O estoque não muda por aqui.")}
            </DialogDescription>
          </DialogHeader>
          {comServico ? (
            <Campo nome={t("Serviço")} para="item-servico">
              <select
                id="item-servico"
                data-testid="item-servico"
                className={CAMPO}
                value={tipoId}
                onChange={(e) => escolherServico(e.target.value)}
              >
                <option value="">{t("Escolha")}</option>
                {(tipos.data ?? []).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </Campo>
          ) : null}
          <Campo nome={t("Descrição")} para="item-descricao">
            <input
              id="item-descricao"
              data-testid="item-descricao"
              className={CAMPO}
              maxLength={200}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </Campo>
          <Campo nome={t("Valor")} para="item-valor">
            <input
              id="item-valor"
              data-testid="item-valor"
              className={CAMPO}
              inputMode="decimal"
              placeholder="0,00"
              value={preco.valor}
              onChange={(e) => {
                const valor = e.target.value;
                setPreco({ valor, manual: valor.trim() !== "" });
              }}
            />
          </Campo>
          {pessoas.length > 0 ? (
            <Campo nome={t("Quem fez")} para="item-quem">
              <select
                id="item-quem"
                data-testid="item-quem"
                className={CAMPO}
                value={quem}
                onChange={(e) => setQuem(e.target.value)}
              >
                <option value="">{t("Quem atendeu ou abriu a comanda")}</option>
                {pessoas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </Campo>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={aoFechar} disabled={ocupado}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={!pode} data-testid="incluir-item">
              {t("Adicionar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Receber({
  comanda,
  moeda,
  formas,
  ocupado,
  aoFechar,
  aoConfirmar,
}: {
  comanda: Comanda;
  moeda: string;
  formas: readonly Forma[];
  ocupado: boolean;
  aoFechar: () => void;
  aoConfirmar: (corpo: Record<string, unknown>) => void;
}) {
  const t = useT();
  const [formaId, setFormaId] = useState("");
  const [pontos, setPontos] = useState("");
  const escolhida = formas.find((f) => f.id === formaId);

  // O ponto de fidelidade só existe se a comanda tem cliente: `loyalty_ledger`
  // exige `contact_id`, e oferecer o campo numa comanda avulsa seria um controle
  // que aceita número e não guarda nada.
  const temContato = Boolean(comanda.contact_id);
  const pontosNumero = Number(pontos);
  const pontosValidos = pontos === "" || (Number.isInteger(pontosNumero) && pontosNumero >= 0);

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !ocupado && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("Receber {valor}").replace("{valor}", () => formatCents(comanda.total_cents, moeda))}
          </DialogTitle>
          <DialogDescription>{t("A venda entra no faturamento de hoje.")}</DialogDescription>
        </DialogHeader>
        {formas.length > 0 ? (
          <Segmento
            nome={t("Pagamento")}
            testId="forma-de-pagamento"
            valor={formaId}
            aoMudar={setFormaId}
            opcoes={formas.map((f) => ({ valor: f.id, nome: f.name }))}
          />
        ) : (
          <p className="text-text-muted">{t("Cadastre uma forma de pagamento em Configurações, Financeiro.")}</p>
        )}
        {/*
          O aviso ANTES do erro. Uma forma sem conta faz a finalização recusar com
          `forma_sem_conta`, e a pessoa no balcão descobriria isso com a cliente na
          frente. Aqui ela vê antes de tentar, e o texto diz onde resolver.
        */}
        {escolhida && !escolhida.account_id ? (
          <p role="status" className="text-error-fg" data-testid="aviso-forma-sem-conta">
            {t("Esta forma de pagamento ainda não tem conta de destino. Defina em Configurações, Financeiro.")}
          </p>
        ) : null}
        {temContato ? (
          <Campo nome={t("Pontos de fidelidade")} para="pontos-de-fidelidade" opcional>
            <input
              id="pontos-de-fidelidade"
              data-testid="pontos-de-fidelidade"
              className={CAMPO}
              inputMode="numeric"
              placeholder="0"
              aria-invalid={pontosValidos ? undefined : true}
              value={pontos}
              onChange={(e) => setPontos(e.target.value)}
            />
          </Campo>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={ocupado}>
            {t("Cancelar")}
          </Button>
          <Button
            disabled={!formaId || ocupado || !pontosValidos}
            data-testid="finalizar-comanda"
            onClick={() =>
              aoConfirmar({
                payment_method_id: formaId,
                loyalty_points: temContato && pontos !== "" ? pontosNumero : 0,
              })
            }
          >
            {ocupado ? t("Salvando…") : t("Confirmar pagamento")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Estorno({
  valor,
  ocupado,
  aoFechar,
  aoEstornar,
}: {
  valor: string;
  ocupado: boolean;
  aoFechar: () => void;
  aoEstornar: (motivo: string) => void;
}) {
  const t = useT();
  const [motivo, setMotivo] = useState("");
  const pode = motivo.trim().length >= 3 && !ocupado;

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !ocupado && aoFechar()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (pode) aoEstornar(motivo.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("Estornar {valor}").replace("{valor}", () => valor)}</DialogTitle>
            <DialogDescription>{t("O valor sai do faturamento. A comanda continua no histórico.")}</DialogDescription>
          </DialogHeader>
          {/* Obrigatório na rota: um estorno sem motivo é um buraco no caixa que
              ninguém explica três meses depois. */}
          <Campo nome={t("Motivo do estorno")} para="motivo-do-estorno">
            <input
              id="motivo-do-estorno"
              data-testid="motivo-do-estorno"
              className={CAMPO}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </Campo>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={aoFechar} disabled={ocupado}>
              {t("Voltar")}
            </Button>
            <Button type="submit" variant="destructive" disabled={!pode} data-testid="estornar-comanda">
              {t("Estornar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

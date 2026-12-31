"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { NovoFunil, RenomearFunil, TirarFunil, textoDoErroDoFunil, useClientesLigado, type ListasDeFunis } from "@/components/kanban/JanelasDoFunil";
import { EmptyPipeline } from "@/components/empty";
import { Fita } from "@/components/marca/Fita";
import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { useEditarFunil, type PatchDeFunil } from "@/hooks/pipelines/usePipelines";
import type { ResumoDoFunilNaLista } from "@/lib/kanban/resumo-dos-funis";
import { formatSomaDeNegocios } from "@/lib/money";

export interface FunilDaLista {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  position: number;
  is_default: boolean;
  is_client_pipeline?: boolean;
}

/**
 * O vizinho DE CIMA depois de mover o funil uma casa (`null` = primeiro da lista).
 * Subir uma casa é passar a ficar depois de quem estava DUAS casas acima: daí o `i - 2`.
 */
export function vizinhoAoMover(
  funis: FunilDaLista[],
  i: number,
  direcao: "subir" | "descer",
): string | null {
  if (direcao === "subir") return funis[i - 2]?.id ?? null;
  return funis[i + 1]?.id ?? null;
}

type Janela = { qual: "novo" } | { qual: "renomear" | "arquivar" | "excluir"; funil: FunilDaLista };

export function FunisClient({
  funis: funisDoServidor,
  resumos,
  temArquivados: tinhaArquivados,
  podeGerenciar,
  guia,
}: {
  funis: FunilDaLista[];
  /** `null` quando a leitura não chegou ao fim: os cartões aparecem sem número. */
  resumos: Record<string, ResumoDoFunilNaLista> | null;
  temArquivados: boolean;
  /** Espelha o `requireRole("manager")` das rotas. */
  podeGerenciar: boolean;
  guia?: ReactNode;
}) {
  const t = useT();
  const clientesLigado = useClientesLigado();
  const editar = useEditarFunil();
  // A lista vem do servidor e é atualizada pelo CORPO da resposta das rotas, que releem
  // o banco: esperar só o `router.refresh()` perdia a corrida contra os prefetches.
  const [funis, setFunis] = useState(funisDoServidor);
  const [temArquivados, setTemArquivados] = useState(tinhaArquivados);
  const [ultimo, setUltimo] = useState(funisDoServidor);
  if (funisDoServidor !== ultimo) {
    setUltimo(funisDoServidor);
    setFunis(funisDoServidor);
    setTemArquivados(tinhaArquivados);
  }
  const [janela, setJanela] = useState<Janela | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function aplicarListas(l: ListasDeFunis) {
    setFunis(l.pipelines);
    setTemArquivados(l.arquivados.length > 0);
  }

  function aplicar(id: string, patch: PatchDeFunil) {
    if (editar.isPending) return;
    setErro(null);
    editar.mutate(
      { id, patch },
      { onSuccess: (r) => aplicarListas(r.data), onError: (e) => setErro(textoDoErroDoFunil(e, t)) },
    );
  }

  const fechar = () => setJanela(null);

  return (
    <>
      <TopoDaTela titulo={t("Funis")} frase={t("Cada tipo de venda com o seu próprio caminho.")}>
        {podeGerenciar && (
          <>
            {temArquivados && (
              <Button asChild variant="outline">
                <Link href="/app/kanban/arquivados" data-testid="arquivados-abrir">
                  {t("Arquivados")}
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/app/settings/tenant/pipelines" data-testid="editar-etapas">
                {t("Editar etapas")}
              </Link>
            </Button>
            <Button onClick={() => setJanela({ qual: "novo" })} data-testid="novo-funil">
              {t("Novo funil")}
            </Button>
          </>
        )}
      </TopoDaTela>

      <div className="mt-[22px] grid gap-5 max-md:mt-4">
        {guia}
        {erro && (
          <p role="alert" className="font-semibold text-error-fg" data-testid="erro-geral">
            {erro}
          </p>
        )}

        {funis.length === 0 ? (
          <EmptyPipeline
            primary={
              podeGerenciar
                ? { label: t("Criar meu primeiro funil"), onClick: () => setJanela({ qual: "novo" }) }
                : undefined
            }
          />
        ) : (
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" data-testid="lista-de-funis">
            {funis.map((funil, i) => (
              <CartaoDoFunil
                key={funil.id}
                funil={funil}
                resumo={resumos?.[funil.id]}
                clientes={clientesLigado && !!funil.is_client_pipeline}
                acoes={
                  podeGerenciar
                    ? [
                        ...(i > 0
                          ? [{ nome: t("Mover para antes"), aoEscolher: () => aplicar(funil.id, { depois_de: vizinhoAoMover(funis, i, "subir") }) }]
                          : []),
                        ...(i < funis.length - 1
                          ? [{ nome: t("Mover para depois"), aoEscolher: () => aplicar(funil.id, { depois_de: vizinhoAoMover(funis, i, "descer") }) }]
                          : []),
                        { nome: t("Renomear"), aoEscolher: () => setJanela({ qual: "renomear", funil }) },
                        ...(funil.is_default
                          ? []
                          : [{ nome: t("Usar como funil padrão"), aoEscolher: () => aplicar(funil.id, { is_default: true }) }]),
                        ...(clientesLigado
                          ? [
                              {
                                nome: funil.is_client_pipeline ? t("Deixar de ser funil de clientes") : t("Usar como funil de clientes"),
                                aoEscolher: () => aplicar(funil.id, { is_client_pipeline: !funil.is_client_pipeline }),
                              },
                            ]
                          : []),
                        { nome: t("Arquivar funil"), aoEscolher: () => setJanela({ qual: "arquivar", funil }) },
                        { nome: t("Excluir de vez"), perigo: true, aoEscolher: () => setJanela({ qual: "excluir", funil }) },
                      ]
                    : []
                }
              />
            ))}
          </ul>
        )}

        {/* Por que um negócio nasce num funil e não no outro não se vê no quadro: diz-se aqui. */}
        {podeGerenciar && funis.length > 1 && (
          <p className="max-w-[78ch] text-[15px] text-text-muted" data-testid="funis-rodape-clientes">
            {clientesLigado ? (
              t("Quem já tem atendimento marcado entra pelo funil de clientes. Sem um funil marcado, entra pelo padrão.")
            ) : (
              <>
                {t("Todo contato novo entra pelo funil padrão. Para separar quem já é cliente, ligue “Clientes pela agenda”.")}{" "}
                <Link
                  href="/app/settings/tenant/agenda"
                  className="font-semibold text-cta-forte underline underline-offset-4"
                  data-testid="funis-rodape-ligar"
                >
                  {t("Abrir os ajustes da agenda")}
                </Link>
              </>
            )}
          </p>
        )}
      </div>

      {janela?.qual === "novo" && <NovoFunil aoFechar={fechar} aoMudar={aplicarListas} />}
      {janela?.qual === "renomear" && <RenomearFunil funil={janela.funil} aoFechar={fechar} aoMudar={aplicarListas} />}
      {(janela?.qual === "arquivar" || janela?.qual === "excluir") && (
        <TirarFunil
          modo={janela.qual}
          funil={janela.funil}
          destinos={funis.filter((f) => f.id !== janela.funil.id)}
          aoFechar={fechar}
          aoMudar={aplicarListas}
        />
      )}
    </>
  );
}

function CartaoDoFunil({
  funil,
  resumo,
  clientes,
  acoes,
}: {
  funil: FunilDaLista;
  resumo?: ResumoDoFunilNaLista;
  clientes: boolean;
  acoes: { nome: string; perigo?: boolean; aoEscolher: () => void }[];
}) {
  const t = useT();
  const marcas = [
    resumo && (resumo.abertos === 1 ? t("1 aberto") : t("{n} abertos").replace("{n}", String(resumo.abertos))),
    funil.is_default && t("funil padrão"),
    clientes && t("funil de clientes"),
  ].filter(Boolean);
  const cheias = resumo?.etapas.filter((e) => e.quantos > 0) ?? [];
  return (
    <li
      data-testid={`funil-${funil.id}`}
      className="quina relative flex min-w-0 flex-col border border-border bg-surface px-4 py-[18px] shadow-sm transition-[translate,border-color] duration-150 hover:border-cta motion-safe:hover:-translate-y-0.5 md:px-6 md:py-[22px]"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[23px] leading-[1.15] font-semibold wrap-anywhere">
            {/* O link cobre o cartão inteiro; o menu fica por cima dele. */}
            <Link
              href={`/app/pipelines/${funil.id}`}
              data-testid={`abrir-${funil.id}`}
              className="after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {funil.name}
            </Link>
          </h2>
          {marcas.length > 0 && (
            <p className="mt-1 text-text-muted" data-testid={`abertos-${funil.id}`}>
              {marcas.join(", ")}
            </p>
          )}
          {funil.description && <p className="mt-1 text-[15px] text-text-muted">{funil.description}</p>}
        </div>
        {acoes.length > 0 && (
          <div className="relative z-[1] -mt-1" data-testid={`acoes-${funil.id}`}>
            <MaisDaLinha rotulo={t("Ações do funil {nome}").replace("{nome}", funil.name)} itens={acoes} />
          </div>
        )}
      </div>
      {resumo && (
        <div className="mt-auto">
          <p className="mt-2 mb-3 font-display text-[30px] leading-tight font-semibold tabular-nums">
            {formatSomaDeNegocios(resumo.somas)}
          </p>
          {resumo.etapas.length > 0 && (
            <Fita
              className="[--fita-h:22px]"
              descricao={resumo.etapas.map((e) => `${e.nome}: ${e.quantos}`).join(", ")}
              pedacos={
                cheias.length > 0
                  ? resumo.etapas.map((e, i) => ({
                      cor: i === 0 ? "ia" : i === resumo.etapas.length - 1 ? "fechado" : "equipe",
                      peso: e.quantos,
                    }))
                  : [{ cor: "vazio", peso: 1 }]
              }
            />
          )}
        </div>
      )}
    </li>
  );
}

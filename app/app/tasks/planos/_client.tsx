"use client";
/**
 * TAREFAS › PLANOS — onde o plano nasce, cresce, é aplicado e morre (#1752).
 *
 * A tela fala com a rota `settings/task-plans`, que valida com o mesmo
 * `planosSchema` do motor: o que aparece aqui é exatamente o que a ação de
 * regra e o botão "Aplicar" vão criar.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CAMPO, Campo, MaisOpcoes, Segmento } from "@/components/tela/Campo";
import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { usePipelines } from "@/hooks/webhooks/useWebhookSources";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { camposDeDataDoNegocio } from "@/lib/leads/campos-do-funil";
import { randomId } from "@/lib/random-id";
import { LIMITES_DO_PLANO } from "@/lib/tarefas/limites-do-plano";
import type { PassoDePlano, PlanoDeTarefas } from "@/lib/tarefas/plano";
import type { PrazoDoPasso } from "@/lib/tarefas/prazo-relativo";
import { explicarRecusaDoPlano, frasePrazoDoPasso } from "@/lib/tarefas/recusa-do-plano";
import type { PrioridadeDaTarefa } from "@/lib/tarefas/tipos";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

import { AplicarPlano, CHAVE_DOS_PLANOS, usePlanosDeTarefa } from "../_components/AplicarPlano";

const LISTA = "/app/tasks/planos";

/**
 * A chave gravada (pela API) que nenhum funil declara, para o seletor mostrá-la como é.
 * Fora do componente porque dentro do callback do `.some` o TypeScript perde o
 * estreitamento de `prazo.modo` (TS2339 em `prazo.campo`). Enquanto os funis carregam,
 * nada é órfão ainda: mostrar a chave crua ali estourava a largura do passo a 375px.
 */
function chaveOrfa(
  prazo: PrazoDoPasso,
  campos: ReadonlyArray<{ chave: string }>,
  carregando: boolean,
): string | null {
  if (carregando || prazo.modo !== "campo_de_data" || !prazo.campo) return null;
  const campo = prazo.campo;
  return campos.some((c) => c.chave === campo) ? null : campo;
}
function novoPlano(): PlanoDeTarefas {
  return { id: randomId(), nome: "", descricao: null, passos: [novoPasso()] };
}

function novoPasso(): PassoDePlano {
  return {
    ordem: 1,
    titulo: "",
    descricao: null,
    // O modo de sempre como padrão: quem não mexer no seletor continua com o
    // plano que o produto sempre soube aplicar.
    prazo: { modo: "dias_a_partir_de_hoje", dias: 1 },
    prioridade: "medium",
    atribuir_a: "dono_do_lead",
  };
}

/**
 * O passo como a TELA o entende, inclusive o plano gravado ANTES do modo novo.
 *
 * `settings` antigo tem `vence_em_dias` e nenhum `prazo`; normalizar na LEITURA
 * (em vez de confiar no formato) é o que deixa a tela abrir plano antigo sem
 * quebrar — e o passo legado continua sendo gravado igual, porque o schema do
 * servidor aceita as duas formas.
 */
function prazoNaTela(passo: PassoDePlano): PassoDePlano["prazo"] {
  return passo.prazo ?? { modo: "dias_a_partir_de_hoje", dias: passo.vence_em_dias ?? 0 };
}

/** O prazo do passo em poucas palavras, para o quadro do plano. */
function resumoDoPrazo(t: (s: string) => string, prazo: PrazoDoPasso): string {
  // O nome do campo mora no funil, que só a gerência lê: o quadro não mostra a chave interna.
  if (prazo.modo === "campo_de_data") return t("conta de uma data do negócio");
  if (prazo.dias === 0) return t("no mesmo dia");
  if (prazo.dias === 1) return t("em 1 dia");
  return t("em {n} dias").replace("{n}", String(prazo.dias));
}

/** O título guarda {{contact.name}} e {{lead.title}}; fora do campo, eles viram palavras. */
function tituloLegivel(t: (s: string) => string, titulo: string): string {
  return titulo
    .replaceAll("{{contact.name}}", () => t("(nome do cliente)"))
    .replaceAll("{{lead.title}}", () => t("(nome do negócio)"));
}

/**
 * Os campos de DATA do negócio de todos os funis, um por chave.
 *
 * O plano não é de um funil só, então a lista é a união. A mesma chave em dois
 * funis é o MESMO campo para o plano (o prazo lê `custom_fields[chave]` do card,
 * seja qual for o funil), e por isso vira uma opção só, com os funis no rótulo.
 */
export function camposDeDataDosFunis(
  funis: ReadonlyArray<{ name: string; settings?: Record<string, unknown> | null }>,
): Array<{ chave: string; rotulo: string }> {
  const porChave = new Map<string, { label: string; funis: string[] }>();
  for (const funil of funis) {
    for (const campo of camposDeDataDoNegocio(funil.settings ?? null)) {
      const visto = porChave.get(campo.key);
      if (visto) visto.funis.push(funil.name);
      else porChave.set(campo.key, { label: campo.label, funis: [funil.name] });
    }
  }
  return [...porChave].map(([chave, { label, funis: nomes }]) => ({
    chave,
    rotulo: `${label} — ${nomes.join(", ")}`,
  }));
}

export function PlanosDeTarefa({
  planoAberto,
  podeGerir = true,
  podeAplicar = true,
}: {
  /** O plano aberto para editar, ou "novo". Ausente = a lista. */
  planoAberto?: string;
  /** `manager`+: criar, editar e excluir. */
  podeGerir?: boolean;
  /** `agent`+: aplicar a um negócio. */
  podeAplicar?: boolean;
}) {
  const t = useT();
  const qc = useQueryClient();
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [aplicando, setAplicando] = useState<PlanoDeTarefas | null>(null);
  const [excluindo, setExcluindo] = useState<PlanoDeTarefas | null>(null);

  const q = usePlanosDeTarefa();
  const salvar = useMutation({
    mutationFn: async (planos: PlanoDeTarefas[]) =>
      (await apiClient.patch<{ data: { planos: PlanoDeTarefas[] } }>("/api/v1/settings/task-plans", { planos })).data,
    onSuccess: (saved) => {
      // Cada PATCH troca a lista inteira: a próxima edição parte da resposta
      // confirmada, mesmo que a releitura demore ou falhe.
      qc.setQueryData(CHAVE_DOS_PLANOS, saved);
      setErro(null);
      setExcluindo(null);
      void qc.invalidateQueries({ queryKey: CHAVE_DOS_PLANOS });
      if (planoAberto) router.push(LISTA);
    },
    // O 422 diz QUAL campo passou do teto; "Dados inválidos." sozinho não
    // deixava a pessoa saber o que corrigir.
    onError: (e: Error) => {
      setExcluindo(null);
      setErro((e instanceof ApiError ? explicarRecusaDoPlano(e.details, t) : null) ?? e.message);
    },
  });

  // O PATCH substitui a lista INTEIRA. Sem a lista lida (carregando ou com erro),
  // `[]` fingiria "não há planos" e salvar apagaria os que existem: tudo que
  // grava fica desativado até `q.data` chegar.
  const listaLida = q.data !== undefined;
  const planos = q.data?.planos ?? [];

  function guardar(rascunho: PlanoDeTarefas) {
    if (!listaLida || salvar.isPending) return;
    const nome = rascunho.nome.trim();
    if (!nome) {
      setErro(t("Dê um nome ao plano."));
      return;
    }
    if (rascunho.passos.length === 0) {
      setErro(t("O plano precisa de pelo menos um passo."));
      return;
    }
    if (rascunho.passos.some((p) => !p.titulo.trim())) {
      setErro(t("Escreva o título de todos os passos."));
      return;
    }
    const prazoTorto = rascunho.passos.findIndex((p) => {
      const prazo = prazoNaTela(p);
      return (
        !Number.isInteger(prazo.dias) ||
        Math.abs(prazo.dias) > LIMITES_DO_PLANO.venceEmDias ||
        (prazo.modo === "dias_a_partir_de_hoje" && prazo.dias < 0) ||
        (prazo.modo === "campo_de_data" && prazo.campo.trim() === "")
      );
    });
    if (prazoTorto >= 0) {
      const passo = rascunho.passos[prazoTorto];
      setErro(
        passo && prazoNaTela(passo).modo === "campo_de_data"
          ? t("Escolha o campo de data do passo {p}.").replace(
              "{p}",
              String(prazoTorto + 1),
            )
          : frasePrazoDoPasso(t, prazoTorto + 1),
      );
      return;
    }
    const pronto: PlanoDeTarefas = {
      ...rascunho,
      nome,
      descricao: rascunho.descricao?.trim() ? rascunho.descricao.trim() : null,
      // O GET devolve `vence_em_dias` junto do `prazo`, e editar só mexe no
      // `prazo`: regravar o número velho deixaria no settings dois prazos que
      // discordam. Ele sai do `prazo` — e some no modo de campo de data.
      passos: rascunho.passos.map((p, i) => {
        const prazo = prazoNaTela(p);
        return {
          ...p,
          ordem: i + 1,
          prazo,
          vence_em_dias: prazo.modo === "dias_a_partir_de_hoje" ? prazo.dias : undefined,
        };
      }),
    };
    const outraVez = planos.some((p) => p.id === pronto.id);
    salvar.mutate(outraVez ? planos.map((p) => (p.id === pronto.id ? pronto : p)) : [...planos, pronto]);
  }

  function excluir(plano: PlanoDeTarefas) {
    if (!listaLida || salvar.isPending) return;
    salvar.mutate(planos.filter((p) => p.id !== plano.id));
  }

  const aviso = erro ? (
    <p role="alert" className="quina-p bg-error-bg px-4 py-3 text-error-fg">
      {erro}
    </p>
  ) : null;
  const semLista = q.isError ? (
    <QuadroDaTela role="alert">
      <p className="mb-3">
        {t(
          "Não foi possível carregar os planos. Para não apagar os que já existem, criar e salvar ficam desativados até a lista carregar.",
        )}
      </p>
      <Button type="button" variant="outline" onClick={() => void q.refetch()}>
        {t("Tentar de novo")}
      </Button>
    </QuadroDaTela>
  ) : (
    <div role="status" aria-label={t("Carregando…")} className="grid gap-[18px] md:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <Skeleton key={i} className="quina h-56 w-full" />
      ))}
    </div>
  );

  if (planoAberto && podeGerir) {
    const achado = planos.find((p) => p.id === planoAberto);
    if (listaLida && (achado || planoAberto === "novo")) {
      return (
        <Editor key={planoAberto} inicial={achado} aviso={aviso} aoGuardar={guardar} ocupado={salvar.isPending} />
      );
    }
    return (
      <div className="grid gap-[18px]">
        <TopoDaTela titulo={t("Plano de tarefas")} voltar={{ href: LISTA, nome: t("Planos de tarefa") }} />
        {listaLida ? <QuadroDaTela titulo={t("Este plano não existe mais")} /> : semLista}
      </div>
    );
  }

  return (
    <div className="grid gap-[18px]">
      <TopoDaTela
        titulo={t("Planos de tarefa")}
        frase={t("Monte a sequência uma vez e aplique a cada negócio.")}
        voltar={{ href: "/app/tasks", nome: t("Tarefas") }}
      >
        {podeGerir ? (
          <Button
            type="button"
            disabled={!listaLida || salvar.isPending}
            onClick={() => {
              setErro(null);
              router.push(`${LISTA}?plano=novo`);
            }}
          >
            {t("Novo plano")}
          </Button>
        ) : null}
      </TopoDaTela>

      {aviso}

      {!listaLida ? (
        semLista
      ) : planos.length === 0 ? (
        <QuadroDaTela
          titulo={t("Nenhum plano ainda")}
          frase={t("Um plano junta as tarefas que se repetem em todo negócio, já com prazo e responsável.")}
        />
      ) : (
        <div className="grid items-start gap-[18px] md:grid-cols-2 lg:grid-cols-3">
          {planos.map((plano) => (
            <QuadroDaTela key={plano.id} titulo={plano.nome} data-testid={`plano-${plano.id}`}>
              {plano.descricao ? <p className="mb-2 text-text-muted wrap-anywhere">{plano.descricao}</p> : null}
              <ol className="mb-4 list-decimal space-y-1.5 pl-5">
                {plano.passos.map((passo, i) => (
                  <li key={i} className="wrap-anywhere">
                    {tituloLegivel(t, passo.titulo)}{" "}
                    <span className="text-sm text-text-muted">{resumoDoPrazo(t, prazoNaTela(passo))}</span>
                  </li>
                ))}
              </ol>
              <div className="flex items-center gap-2.5">
                {podeAplicar ? (
                  <Button size="sm" variant="outline" className="max-md:flex-1" onClick={() => setAplicando(plano)}>
                    {t("Aplicar")}
                  </Button>
                ) : null}
                {podeGerir ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="max-md:flex-1"
                      disabled={salvar.isPending}
                      onClick={() => {
                        setErro(null);
                        router.push(`${LISTA}?plano=${encodeURIComponent(plano.id)}`);
                      }}
                    >
                      {t("Editar")}
                    </Button>
                    <div className="ml-auto">
                      <MaisDaLinha
                        rotulo={t("Ações de {nome}").replace("{nome}", () => plano.nome)}
                        itens={[{ nome: t("Excluir plano"), perigo: true, aoEscolher: () => setExcluindo(plano) }]}
                      />
                    </div>
                  </>
                ) : null}
              </div>
            </QuadroDaTela>
          ))}
        </div>
      )}

      {aplicando ? <AplicarPlano plano={aplicando} aoFechar={() => setAplicando(null)} /> : null}

      <AlertDialog open={excluindo !== null} onOpenChange={(v) => !v && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Excluir este plano?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("“{nome}” sai da lista. As tarefas que ele já criou continuam nos negócios.").replace(
                "{nome}",
                () => excluindo?.nome ?? "",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={salvar.isPending}
              onClick={() => {
                if (excluindo) excluir(excluindo);
              }}
            >
              {salvar.isPending ? t("Excluindo…") : t("Excluir plano")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Editor({
  inicial,
  aviso,
  aoGuardar,
  ocupado,
}: {
  /** Ausente = plano novo. */
  inicial?: PlanoDeTarefas;
  aviso: React.ReactNode;
  aoGuardar: (plano: PlanoDeTarefas) => void;
  ocupado: boolean;
}) {
  const t = useT();
  const [plano, setPlano] = useState<PlanoDeTarefas>(() => inicial ?? novoPlano());
  const { data: members } = useAssignableMembers(true);
  const { data: funisRes, isLoading: carregandoFunis } = usePipelines();
  const camposDeData = camposDeDataDosFunis(funisRes?.data ?? []);

  // O editor nunca lê `passo.prazo` cru: o plano pode ter vindo do servidor no
  // formato antigo (`vence_em_dias`, sem `prazo`).
  const passos = plano.passos.map((p) => ({ ...p, prazo: prazoNaTela(p) }));

  function mudarPasso(indice: number, campo: Partial<PassoDePlano>) {
    setPlano((atual) => ({
      ...atual,
      passos: atual.passos.map((p, i) => (i === indice ? { ...p, ...campo } : p)),
    }));
  }

  return (
    <form
      className="grid gap-[18px]"
      onSubmit={(e) => {
        e.preventDefault();
        aoGuardar(plano);
      }}
    >
      <TopoDaTela
        titulo={inicial?.nome ?? t("Novo plano")}
        frase={t("A sequência de tarefas que você aplica a um negócio.")}
        voltar={{ href: LISTA, nome: t("Planos de tarefa") }}
      >
        <Button
          type="button"
          variant="outline"
          disabled={plano.passos.length >= LIMITES_DO_PLANO.passos}
          onClick={() => setPlano((p) => ({ ...p, passos: [...p.passos, novoPasso()] }))}
        >
          {t("Adicionar passo")}
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? t("Salvando…") : t("Salvar plano")}
        </Button>
      </TopoDaTela>

      {aviso}

      <SecaoDaTela titulo={t("Plano")} frase={t("Ele também pode ser aplicado sozinho, por uma automação.")}>
        <Campo nome={t("Nome")} para="plano-nome">
          <input
            id="plano-nome"
            className={CAMPO}
            value={plano.nome}
            onChange={(e) => setPlano((p) => ({ ...p, nome: e.target.value }))}
            placeholder={t("Ex.: primeira consulta")}
            maxLength={LIMITES_DO_PLANO.nome}
          />
        </Campo>
        <Campo
          nome={t("Para que serve")}
          para="plano-descricao"
          opcional
          ajuda={
            (plano.descricao ?? "").length > LIMITES_DO_PLANO.descricao - 60
              ? t("{n} de {max} letras")
                  .replace("{n}", String((plano.descricao ?? "").length))
                  .replace("{max}", String(LIMITES_DO_PLANO.descricao))
              : undefined
          }
        >
          <textarea
            id="plano-descricao"
            rows={1}
            className={`${CAMPO} field-sizing-content max-h-40 resize-none`}
            value={plano.descricao ?? ""}
            onChange={(e) => setPlano((p) => ({ ...p, descricao: e.target.value }))}
            maxLength={LIMITES_DO_PLANO.descricao}
          />
        </Campo>
      </SecaoDaTela>

      {passos.map((passo, indice) => {
        const { prazo } = passo;
        const doCampo = prazo.modo === "campo_de_data";
        const orfa = chaveOrfa(prazo, camposDeData, carregandoFunis);
        return (
          <SecaoDaTela
            key={indice}
            testId={`passo-${indice + 1}`}
            titulo={`${indice + 1}. ${tituloLegivel(t, passo.titulo).trim() || t("Novo passo")}`}
            frase={
              passos.length > 1 ? (
                <button
                  type="button"
                  className="min-h-9 rounded-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
                  aria-label={t("Remover o passo {n}").replace("{n}", String(indice + 1))}
                  onClick={() => setPlano((p) => ({ ...p, passos: p.passos.filter((_, i) => i !== indice) }))}
                >
                  {t("Remover passo")}
                </button>
              ) : undefined
            }
          >
            <Campo nome={t("O que precisa ser feito")} para={`passo-titulo-${indice}`}>
              <input
                id={`passo-titulo-${indice}`}
                className={CAMPO}
                value={passo.titulo}
                onChange={(e) => mudarPasso(indice, { titulo: e.target.value })}
                placeholder={t("Ex.: confirmar horário")}
                maxLength={LIMITES_DO_PLANO.tituloDoPasso}
              />
            </Campo>
            <div className="grid gap-4 md:grid-cols-2">
              <Campo
                nome={doCampo ? t("Quantos dias antes ou depois") : t("Vence em quantos dias")}
                para={`passo-prazo-${indice}`}
                ajuda={doCampo ? t("Use -7 para sete dias antes da data.") : undefined}
              >
                <input
                  id={`passo-prazo-${indice}`}
                  type="number"
                  className={CAMPO}
                  min={doCampo ? -LIMITES_DO_PLANO.venceEmDias : 0}
                  max={LIMITES_DO_PLANO.venceEmDias}
                  step={1}
                  value={prazo.dias}
                  onChange={(e) => mudarPasso(indice, { prazo: { ...prazo, dias: Number(e.target.value) } })}
                />
              </Campo>
              <Campo nome={t("Quem faz")} para={`passo-quem-${indice}`}>
                <select
                  id={`passo-quem-${indice}`}
                  className={CAMPO}
                  value={typeof passo.atribuir_a === "object" ? passo.atribuir_a.usuario_id : "dono_do_lead"}
                  onChange={(e) =>
                    mudarPasso(indice, {
                      atribuir_a:
                        e.target.value === "dono_do_lead" ? "dono_do_lead" : { usuario_id: e.target.value },
                    })
                  }
                >
                  <option value="dono_do_lead">{t("Responsável do negócio")}</option>
                  {(members ?? []).map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {rotuloDoMembro(m, t)}
                    </option>
                  ))}
                  {/* Quem saiu da equipe continua visível: sem isto o seletor mostraria outra pessoa. */}
                  {members &&
                  typeof passo.atribuir_a === "object" &&
                  !members.some((m) => m.user_id === (passo.atribuir_a as { usuario_id: string }).usuario_id) ? (
                    <option value={passo.atribuir_a.usuario_id}>{t("Fora da equipe")}</option>
                  ) : null}
                </select>
              </Campo>
            </div>
            <Segmento<PrioridadeDaTarefa>
              nome={t("Prioridade")}
              valor={passo.prioridade}
              aoMudar={(v) => mudarPasso(indice, { prioridade: v })}
              opcoes={[
                { valor: "medium", nome: t("Média") },
                { valor: "low", nome: t("Baixa") },
                { valor: "high", nome: t("Alta") },
                { valor: "urgent", nome: t("Urgente") },
              ]}
            />
            <MaisOpcoes aberto={doCampo || undefined}>
              {/* Trocar de régua ZERA o número: -7 e 7 são prazos opostos, e
                  herdar o antigo inverteria o prazo sem ninguém pedir. */}
              <Campo nome={t("O prazo conta de")} para={`passo-modo-${indice}`}>
                <select
                  id={`passo-modo-${indice}`}
                  className={CAMPO}
                  value={prazo.modo}
                  onChange={(e) =>
                    mudarPasso(indice, {
                      prazo:
                        e.target.value === "campo_de_data"
                          ? { modo: "campo_de_data", campo: "", dias: 0 }
                          : { modo: "dias_a_partir_de_hoje", dias: 0 },
                    })
                  }
                >
                  <option value="dias_a_partir_de_hoje">{t("Do dia em que o plano é aplicado")}</option>
                  <option value="campo_de_data">{t("De uma data do negócio")}</option>
                </select>
              </Campo>
              {prazo.modo === "campo_de_data" ? (
                <Campo
                  nome={t("Qual data")}
                  para={`passo-campo-${indice}`}
                  ajuda={
                    !carregandoFunis && camposDeData.length === 0 ? (
                      <span role="alert" className="text-error-fg">
                        {t("Nenhum funil tem campo de data do negócio. Crie um nas configurações do funil.")}
                      </span>
                    ) : undefined
                  }
                >
                  {/* Lista, não chave digitada: uma letra trocada virava tarefa sem prazo, em silêncio. */}
                  <select
                    id={`passo-campo-${indice}`}
                    className={CAMPO}
                    value={prazo.campo}
                    disabled={carregandoFunis}
                    onChange={(e) =>
                      mudarPasso(indice, { prazo: { modo: "campo_de_data", campo: e.target.value, dias: prazo.dias } })
                    }
                  >
                    <option value="">{t("Escolha o campo")}</option>
                    {camposDeData.map((campo) => (
                      <option key={campo.chave} value={campo.chave}>
                        {campo.rotulo}
                      </option>
                    ))}
                    {/* Chave gravada pela API que nenhum funil declara: aparece como é, para a pessoa trocar. */}
                    {orfa ? (
                      <option value={orfa}>{t("«{c}» (não está em nenhum funil)").replace("{c}", () => orfa)}</option>
                    ) : null}
                  </select>
                </Campo>
              ) : null}
              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => mudarPasso(indice, { titulo: `${passo.titulo.trimEnd()} {{contact.name}}`.trimStart() })}
                >
                  {t("Pôr o nome do cliente na tarefa")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => mudarPasso(indice, { titulo: `${passo.titulo.trimEnd()} {{lead.title}}`.trimStart() })}
                >
                  {t("Pôr o nome do negócio na tarefa")}
                </Button>
              </div>
            </MaisOpcoes>
          </SecaoDaTela>
        );
      })}
    </form>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { definirFiltroDasTarefas } from "@/app/actions/settings/definirFiltroDasTarefas";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useTasks } from "@/hooks/tasks/useTasks";
import { useSectors, type Sector } from "@/hooks/team/useSectors";
import { nomeDoContato } from "@/lib/contacts/rotulo-do-contato";
import { termoSemAcento } from "@/lib/inbox/termo-de-busca";
import type { EscopoDaTelaDeTarefas } from "@/lib/tarefas/escopo-do-atendente";
import { responsavelDoFiltro, type FiltroDeResponsavel } from "@/lib/tarefas/filtro-de-responsavel";
import { estaAtrasada, type Tarefa } from "@/lib/tarefas/tipos";
import { DotsThree } from "@/lib/ui/icons";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

import { AplicarPlano } from "./AplicarPlano";
import { CalendarioDeTarefas } from "./CalendarioDeTarefas";
import { ChecklistsPorCard } from "./ChecklistsPorCard";
import { ExcluirTarefa } from "./ExcluirTarefa";
import { FormularioDeTarefa } from "./FormularioDeTarefa";
import { MaisFiltrosDeTarefas, type FiltroDeSituacao } from "./MaisFiltrosDeTarefas";
import { QuadroDeTarefas } from "./QuadroDeTarefas";
import { TabelaDeTarefas } from "./TabelaDeTarefas";

/** Os jeitos de ver as tarefas, escolhidos pelo endereço (`?ver=`). Sem nada, é a lista. */
export type VisaoDasTarefas = "lista" | "negocio" | "calendario" | "quadro";

/** Um funil do seletor. A lista vem da página (servidor): `GET /api/v1/pipelines` exige manager. */
export interface FunilDoFiltro {
  id: string;
  name: string;
}

type FiltroPronto = "minhas" | "equipe" | "vencidas" | "feitas" | "outro";

/** O teto da rota: a partir daqui o número seria um palpite, então ele não aparece. */
const TETO_DA_LISTA = 500;

/** A busca olha o que a linha mostra: tarefa, detalhes, cliente e negócio. */
function casaComABusca(tarefa: Tarefa, busca: string): boolean {
  if (!busca) return true;
  const onde = [
    tarefa.title,
    tarefa.description,
    tarefa.lead?.title,
    nomeDoContato(tarefa.lead?.contact ?? tarefa.contact),
  ]
    .filter(Boolean)
    .join(" ");
  const texto = termoSemAcento(onde).toLowerCase();
  return termoSemAcento(busca)
    .toLowerCase()
    .split(/\s+/)
    .every((palavra) => texto.includes(palavra));
}

export function TarefasClient({
  podeEditar,
  ver = "lista",
  filtroInicial = "todos",
  escopoProprio = null,
  funis = [],
  setoresLigados = false,
}: {
  podeEditar: boolean;
  ver?: VisaoDasTarefas;
  /**
   * O filtro com que a tela ABRE (#4737), decidido no servidor: o
   * `?assigned_to=me` do endereço, ou o último que a pessoa escolheu, ou
   * "Minhas" quando o papel é de atendente.
   */
  filtroInicial?: FiltroDeResponsavel;
  /**
   * O recorte que a RLS aplica a esta pessoa (`escopoDaTelaDeTarefas`), ou
   * `null` quando ela vê a equipe. Com recorte, a tela diz o que a lista traz
   * e não oferece os colegas: o banco entregaria só as tarefas deles que esta
   * pessoa criou, e o filtro pareceria a lista inteira do colega.
   */
  escopoProprio?: EscopoDaTelaDeTarefas;
  funis?: FunilDoFiltro[];
  /** Módulo opcional de setores (doc 213), lido no servidor pela página. Ausente = desligado. */
  setoresLigados?: boolean;
}) {
  const t = useT();
  const usuario = useUser();
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<FiltroDeSituacao>("aberto");
  const [responsavel, setResponsavel] = useState<FiltroDeResponsavel>(filtroInicial);
  // A gravação da preferência vai numa transição: trocar o filtro não pode bloquear a lista.
  const [, iniciarGravacao] = useTransition();
  const [setor, setSetor] = useState<string>("todos");
  const [funil, setFunil] = useState<string>("todos");

  // Desligado, as rotas de setores respondem 404 e o pedido nem sai.
  const { data: setoresResp } = useSectors(setoresLigados);
  const setores = useMemo(() => setoresResp?.data ?? [], [setoresResp]);
  // Quem decide o setor é o servidor (#4883); a tela só dá NOME ao id que veio em `tarefa.setor`.
  const setoresPorId = useMemo(() => new Map<string, Sector>(setores.map((s) => [s.id, s])), [setores]);

  // `/team/assignable` exige agent: quem só lê tomaria 403 a cada visita.
  const { data: membros } = useAssignableMembers(podeEditar);
  const nomes = useMemo(() => new Map((membros ?? []).map((m) => [m.user_id, rotuloDoMembro(m, t)])), [membros, t]);

  const [emEdicao, setEmEdicao] = useState<Tarefa | null>(null);
  const [formAberto, setFormAberto] = useState(false);
  const [prazoSugerido, setPrazoSugerido] = useState<string | undefined>();
  // A chave de remontagem do formulário: ele lê o estado inicial das props, e
  // sem uma chave nova a segunda abertura traria o que ficou digitado na primeira.
  const [aberturas, setAberturas] = useState(0);
  const [excluindo, setExcluindo] = useState<Tarefa | null>(null);
  const [aplicando, setAplicando] = useState(false);

  const recorte = {
    assigned_to: responsavelDoFiltro(responsavel),
    pipeline_id: funil === "todos" ? undefined : funil,
    sector_id: setor === "todos" ? undefined : setor,
    com_setor: setoresLigados,
  };
  // O quadro e o "por negócio" fazem a própria leitura: ali nada disto sai.
  const comLista = ver === "lista" || ver === "calendario";
  const soAbertas = situacao === "aberto" || situacao === "vencida";
  const abertas = useTasks({ aberto: true, ...recorte }, { enabled: comLista });
  // Com "Minhas" ligado é a mesma busca de cima, e o cache responde às duas.
  const minhas = useTasks({ aberto: true, ...recorte, assigned_to: "me" }, { enabled: comLista });
  const porSituacao = useTasks(
    { ...(soAbertas ? { aberto: true } : { status: situacao }), ...recorte },
    { enabled: comLista },
  );
  const { carregando, falhou, recarregar, criarTarefa, editarTarefa, apagarTarefa, alternarConcluida } = porSituacao;

  const visiveis = porSituacao.tarefas.filter(
    (x) => (situacao !== "vencida" || estaAtrasada(x)) && casaComABusca(x, busca.trim()),
  );
  // As feitas chegam pela ordem do prazo; aqui interessa a mais recente primeiro.
  if (situacao === "done" || situacao === "cancelled") {
    visiveis.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  const quantos = (consulta: typeof abertas, conta: (x: Tarefa) => boolean = () => true) =>
    consulta.carregando || consulta.falhou || !comLista || consulta.tarefas.length >= TETO_DA_LISTA
      ? undefined
      : consulta.tarefas.filter(conta).length;
  const vencidas = quantos(abertas, (x) => estaAtrasada(x));

  function abrirNova(dia?: string) {
    setEmEdicao(null);
    setPrazoSugerido(dia);
    setAberturas((n) => n + 1);
    setFormAberto(true);
  }

  function abrirEdicao(tarefa: Tarefa) {
    setEmEdicao(tarefa);
    setPrazoSugerido(undefined);
    setAberturas((n) => n + 1);
    setFormAberto(true);
  }

  /**
   * A lista muda na hora e a escolha é gravada em segundo plano (#4737). Falha
   * ao gravar NÃO desfaz o filtro: voltar atrás seria mentir sobre o que está
   * na tela. O aviso existe para ninguém achar que a escolha ficou guardada.
   */
  function mudarResponsavel(novo: FiltroDeResponsavel) {
    if (novo === responsavel) return;
    setResponsavel(novo);
    iniciarGravacao(async () => {
      const aviso = () =>
        toast.error(t("A lista mudou, mas não consegui lembrar esta escolha para a próxima visita."));
      try {
        const resposta = await definirFiltroDasTarefas(novo);
        if (!resposta.ok) aviso();
      } catch {
        aviso();
      }
    });
  }

  function escolherPronto(id: FiltroPronto) {
    if (id === "vencidas") setSituacao("vencida");
    else if (id === "feitas") setSituacao("done");
    else {
      setSituacao("aberto");
      mudarResponsavel(id === "minhas" ? "eu" : "todos");
    }
  }

  const doResponsavel: FiltroPronto = responsavel === "eu" ? "minhas" : responsavel === "todos" ? "equipe" : "outro";
  const atual: FiltroPronto =
    ver === "quadro"
      ? doResponsavel
      : situacao === "vencida"
        ? "vencidas"
        : situacao === "done"
          ? "feitas"
          : situacao === "aberto"
            ? doResponsavel
            : "outro";

  function nomeDoResponsavel(tarefa: Tarefa): string | null {
    if (!tarefa.assigned_to) return t("Sem responsável");
    if (tarefa.assigned_to === usuario.id) return t("Você");
    return nomes.get(tarefa.assigned_to) ?? null;
  }

  const TOPO: Record<VisaoDasTarefas, { titulo: string; frase: string }> = {
    lista: { titulo: t("Tarefas"), frase: t("O que ficou combinado, com prazo.") },
    negocio: { titulo: t("Tarefas por negócio"), frase: t("O andamento de cada plano, negócio por negócio.") },
    calendario: { titulo: t("Calendário de tarefas"), frase: t("O que vence em cada dia do mês.") },
    quadro: { titulo: t("Quadro de tarefas"), frase: t("Arraste uma tarefa para mudar a situação dela.") },
  };

  const filtros = (
    <FiltrosDaTela
      busca={busca}
      aoBuscar={setBusca}
      rotuloDaBusca={t("Buscar por tarefa ou cliente")}
      rotuloDosFiltros={t("Filtrar tarefas")}
      atual={atual}
      aoEscolher={escolherPronto}
      filtros={[
        { id: "minhas", nome: t("Minhas"), quantos: quantos(minhas) },
        // Com o recorte do banco não é a equipe: é o que esta pessoa pode ver.
        { id: "equipe", nome: escopoProprio ? t("Todas") : t("Da equipe") },
        ...(ver === "quadro"
          ? []
          : [
              { id: "vencidas" as const, nome: t("Vencidas"), quantos: vencidas },
              { id: "feitas" as const, nome: t("Feitas") },
            ]),
      ]}
    >
      <MaisFiltrosDeTarefas
        responsavel={responsavel}
        aoMudarResponsavel={mudarResponsavel}
        pessoas={
          escopoProprio
            ? []
            : (membros ?? [])
                .filter((m) => m.user_id !== usuario.id)
                .map((m) => ({ valor: m.user_id, nome: rotuloDoMembro(m, t) }))
        }
        situacao={situacao}
        aoMudarSituacao={ver === "quadro" ? undefined : setSituacao}
        setor={setor}
        aoMudarSetor={setSetor}
        setores={setores.map((s) => ({ valor: s.id, nome: s.name }))}
        funil={funil}
        aoMudarFunil={setFunil}
        funis={funis.map((f) => ({ valor: f.id, nome: f.name }))}
      />
    </FiltrosDaTela>
  );

  const vazio = busca.trim()
    ? { titulo: t("Nada encontrado"), frase: t("Nenhuma tarefa com esse texto neste filtro.") }
    : situacao === "vencida"
      ? { titulo: t("Nada vencido"), frase: t("Tudo o que foi combinado está dentro do prazo.") }
      : situacao === "done"
        ? { titulo: t("Nenhuma tarefa feita ainda"), frase: t("O que for concluído aparece aqui.") }
        : { titulo: t("Nenhuma tarefa por aqui"), frase: t("Anote o que foi combinado, com prazo e responsável.") };

  return (
    <div className="grid gap-[18px]">
      <TopoDaTela
        titulo={TOPO[ver].titulo}
        frase={TOPO[ver].frase}
        voltar={ver === "lista" ? undefined : { href: "/app/tasks", nome: t("Tarefas") }}
      >
        {ver === "lista" ? (
          <>
            <Button asChild variant="outline">
              <Link href="/app/tasks?ver=negocio" data-testid="tarefas-por-negocio">
                {t("Por negócio")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/tasks/planos">{t("Planos prontos")}</Link>
            </Button>
          </>
        ) : null}
        {ver === "negocio" && podeEditar ? (
          <Button variant="outline" onClick={() => setAplicando(true)}>
            {t("Aplicar plano")}
          </Button>
        ) : null}
        {podeEditar ? <Button onClick={() => abrirNova()}>{t("Nova tarefa")}</Button> : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-so-icone=""
              data-testid="tarefas-mais-acoes"
              aria-label={t("Outros jeitos de ver as tarefas")}
              className={BOTAO_MAIS}
            >
              <DotsThree size={22} weight="bold" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {ver === "lista" ? null : (
              <DropdownMenuItem asChild className="min-h-11">
                <Link href="/app/tasks">{t("Ver em lista")}</Link>
              </DropdownMenuItem>
            )}
            {ver === "calendario" ? null : (
              <DropdownMenuItem asChild className="min-h-11">
                <Link href="/app/tasks?ver=calendario">{t("Ver no calendário")}</Link>
              </DropdownMenuItem>
            )}
            {ver === "quadro" ? null : (
              <DropdownMenuItem asChild className="min-h-11">
                <Link href="/app/tasks?ver=quadro">{t("Ver em quadro")}</Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem className="min-h-11" onSelect={() => void recarregar()}>
              {t("Atualizar")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TopoDaTela>

      {ver === "negocio" ? (
        <ChecklistsPorCard podeEditar={podeEditar} aoAplicar={podeEditar ? () => setAplicando(true) : undefined} />
      ) : (
        <>
          {filtros}

          {escopoProprio && (
            <p className="-mt-1 text-sm text-text-muted" data-testid="tarefas-escopo-proprio">
              {escopoProprio === "own"
                ? t("Sua empresa mostra aqui as suas tarefas e as que você criou.")
                : t("Sua empresa mostra aqui as suas tarefas, as que você criou e as que ainda não têm responsável.")}
            </p>
          )}

          {ver === "quadro" ? (
            <QuadroDeTarefas
              podeEditar={podeEditar}
              // A situação NÃO vai: no quadro as colunas são as situações.
              filtros={recorte}
              mostrar={(x) => casaComABusca(x, busca.trim())}
              aoEditar={abrirEdicao}
              setores={setoresPorId}
            />
          ) : falhou ? (
            <QuadroDaTela>
              <p role="alert" className="mb-3 text-error-fg">
                {t("Não foi possível carregar as tarefas.")}
              </p>
              <Button variant="outline" size="sm" onClick={() => void recarregar()}>
                {t("Tentar de novo")}
              </Button>
            </QuadroDaTela>
          ) : carregando ? (
            <div role="status" aria-label={t("Carregando…")}>
              <Skeleton className="quina h-64 w-full" />
            </div>
          ) : ver === "calendario" ? (
            <div data-testid="tarefas-calendario">
              <CalendarioDeTarefas
                tarefas={visiveis}
                podeEditar={podeEditar}
                aoAbrirTarefa={abrirEdicao}
                aoClicarNoDia={abrirNova}
              />
            </div>
          ) : (
            <div data-testid="tarefas-lista" className="grid gap-4">
              {visiveis.length === 0 ? (
                <QuadroDaTela {...vazio}>
                  {podeEditar && !busca.trim() && situacao === "aberto" ? (
                    <Button className="mt-3" variant="outline" onClick={() => abrirNova()}>
                      {t("Criar uma tarefa")}
                    </Button>
                  ) : null}
                </QuadroDaTela>
              ) : (
                <TabelaDeTarefas
                  key={`${atual}:${responsavel}:${situacao}:${setor}:${funil}:${busca}`}
                  tarefas={visiveis}
                  podeEditar={podeEditar}
                  nomeDoResponsavel={nomeDoResponsavel}
                  setores={setoresPorId}
                  aoAbrir={abrirEdicao}
                  aoAlternarConcluida={alternarConcluida}
                  aoExcluir={setExcluindo}
                />
              )}
              {porSituacao.tarefas.length >= TETO_DA_LISTA ? (
                <p role="status" className="text-sm text-text-muted">
                  {t("Aqui estão as primeiras {n} tarefas. Use os filtros para ver as demais.").replace(
                    "{n}",
                    String(TETO_DA_LISTA),
                  )}
                </p>
              ) : null}
            </div>
          )}
        </>
      )}

      <FormularioDeTarefa
        key={aberturas}
        aberto={formAberto}
        aoMudarAbertura={setFormAberto}
        tarefa={emEdicao}
        prazoSugerido={prazoSugerido}
        escolherNegocio
        // Filtrando por alguém, a tarefa nova nasce DESSA pessoa: a lista que
        // está na tela filtra por ela, e uma tarefa sem responsável sumiria logo
        // depois de salva. Com "Da equipe" ou "Sem responsável", nasce sem dono.
        responsavelPadrao={
          responsavel === "eu"
            ? usuario.id
            : responsavel === "todos" || responsavel === "ninguem"
              ? undefined
              : responsavel
        }
        aoSalvar={criarTarefa}
        aoEditar={editarTarefa}
        aoExcluir={(tarefa) => {
          setFormAberto(false);
          setExcluindo(tarefa);
        }}
      />
      <ExcluirTarefa tarefa={excluindo} aoFechar={() => setExcluindo(null)} aoExcluir={(x) => apagarTarefa(x.id)} />
      {aplicando ? <AplicarPlano aoFechar={() => setAplicando(false)} /> : null}
    </div>
  );
}

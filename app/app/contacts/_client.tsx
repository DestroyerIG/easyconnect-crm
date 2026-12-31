"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { BarraDeContatosEmLote } from "@/components/contacts/BarraDeContatosEmLote";
import { ContactsTable } from "@/components/contacts/ContactsTable";
import { ContatosParaEscolher } from "@/components/contacts/ContatosParaEscolher";
import {
  FILTROS_EXTRAS_VAZIOS,
  MaisFiltrosDeContatos,
  type FiltrosExtras,
} from "@/components/contacts/MaisFiltrosDeContatos";
import { NewContactDialog } from "@/components/contacts/NewContactDialog";
import { EmptyContacts, EmptyFilterResults } from "@/components/empty";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { BOTAO_MAIS, TITULO_DA_TELA, TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PaginacaoPorCursor } from "@/components/ui/paginacao-por-cursor";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrg, usePermission } from "@/hooks/auth/AuthProvider";
import { useBulkContacts, type AcaoEmLoteDeContatos } from "@/hooks/contacts/useBulkContacts";
import { useContactDuplicates } from "@/hooks/contacts/useContactDuplicates";
import { useContactList } from "@/hooks/contacts/useContactList";
import { useResumoDosContatos } from "@/hooks/contacts/useResumoDosContatos";
import { useSelecaoEmLote } from "@/hooks/contacts/useSelecaoEmLote";
import { useT } from "@/hooks/i18n/useT";
import { roleAtLeast } from "@/lib/auth/types";
import { TAG_DE_CLIENTE } from "@/lib/contacts/cliente";
import { queryDaExportacao, type FormatoDeExport } from "@/lib/contacts/exportar";
import { CaretLeft, DotsThree } from "@/lib/ui/icons";

type Grupo = "todos" | "clientes" | "novos" | "parados";

const DIAS_PARADO = 60;
const LINK =
  "min-h-11 rounded-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden md:min-h-8";

/** O recorte de cada filtro pronto, no relógio de quem olha. */
function recorteDoGrupo(grupo: Grupo, hoje: Date) {
  if (grupo === "clientes") return { clientes: true };
  if (grupo === "novos") return { criado_desde: new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString() };
  if (grupo === "parados") {
    const corte = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - DIAS_PARADO);
    return { sem_atividade_desde: corte.toISOString() };
  }
  return {};
}

export function ContactsListClient() {
  const t = useT();
  const orgAtiva = useActiveOrg();
  const clientesLigado = orgAtiva?.cliente_pela_agenda === true;
  const repetidos = useContactDuplicates(true).data?.data.length ?? 0;
  const resumo = useResumoDosContatos().data;

  const [busca, setBusca] = useState("");
  const [search, setSearch] = useState("");
  const [grupo, setGrupo] = useState<Grupo>("todos");
  const [bloqueados, setBloqueados] = useState(false);
  const [extras, setExtras] = useState<FiltrosExtras>(FILTROS_EXTRAS_VAZIOS);
  // Com uma etiqueta ligada a página só traz quem a tem; as outras opções ficam guardadas aqui.
  const [opcoesDaSelecao, setOpcoesDaSelecao] = useState<string[]>([]);
  const [novoAberto, setNovoAberto] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(busca), 250);
    return () => clearTimeout(timer);
  }, [busca]);

  const recorte = useMemo(
    () => ({
      search,
      source: extras.source,
      pessoais: extras.pessoais || undefined,
      bloqueados: bloqueados || undefined,
      order_by: extras.orderBy,
      order_dir: extras.orderDir,
      ...recorteDoGrupo(grupo, new Date()),
    }),
    [search, extras, bloqueados, grupo],
  );
  const filters = useMemo(
    () => ({
      ...recorte,
      tag: extras.tags.length > 0 ? extras.tags : undefined,
      tagMode: extras.tagMode,
      limit: extras.limit,
      resumo: true,
    }),
    [recorte, extras],
  );
  const chaveDoFiltro = JSON.stringify(filters);
  const [chaveDaPagina, setChaveDaPagina] = useState(chaveDoFiltro);
  const [pagina, setPagina] = useState(1);
  const chaveAtual = useRef(chaveDoFiltro);
  useEffect(() => {
    chaveAtual.current = chaveDoFiltro;
  }, [chaveDoFiltro]);
  if (chaveDaPagina !== chaveDoFiltro) {
    setChaveDaPagina(chaveDoFiltro);
    setPagina(1);
  }
  const q = useContactList(filters);

  const carregados = useMemo(() => q.data?.pages.flatMap((p) => p.data) ?? [], [q.data]);
  const visiveis = q.data?.pages[pagina - 1]?.data ?? [];
  const paginasCarregadas = q.data?.pages.length ?? 0;
  const temProxima = pagina < paginasCarregadas || Boolean(q.hasNextPage);
  const irParaProxima = async () => {
    if (pagina < paginasCarregadas) {
      setPagina(pagina + 1);
      return;
    }
    const chaveAntes = chaveDoFiltro;
    const resultado = await q.fetchNextPage();
    if (chaveAtual.current === chaveAntes && (resultado.data?.pages.length ?? 0) > pagina) {
      setPagina(pagina + 1);
    }
  };

  const etiquetasDosContatos = useMemo(() => {
    const todas = new Set(opcoesDaSelecao);
    for (const c of carregados) for (const tag of c.tags) todas.add(tag);
    return [...todas];
  }, [carregados, opcoesDaSelecao]);
  const etiquetas = useMemo(() => {
    const todas = new Set([...etiquetasDosContatos, ...extras.tags]);
    // A etiqueta que o sistema escreve sozinho aparece mesmo sem ninguém dela na
    // página, mas só com a regra ligada: desligada, filtraria por nada.
    if (clientesLigado) todas.add(TAG_DE_CLIENTE);
    return [...todas].sort();
  }, [etiquetasDosContatos, extras.tags, clientesLigado]);

  // LOTE (#2484): o mesmo piso da edição individual. A rota valida por conta própria.
  const podeEscolher = usePermission("contact.update");
  const podeTrocarResponsavel = usePermission("contact.carteira");
  // O mesmo piso da rota de exportação: botão que só devolve 403 não aparece.
  const podeExportar = roleAtLeast(orgAtiva?.role, "manager");
  const selecao = useSelecaoEmLote();
  const lote = useBulkContacts();
  const rodarLote = (args: AcaoEmLoteDeContatos) => {
    const ids = [...selecao.selecionados];
    if (ids.length === 0) return;
    // A seleção sai depois do lote, mesmo com recusa: o relatório já disse quem ficou de fora.
    lote.mutate({ ids, ...args }, { onSuccess: () => selecao.limpar() });
  };
  const pararDeEscolher = () => {
    selecao.limpar();
    setEscolhendo(false);
  };

  /** Exporta o que a lista está mostrando, inteiro: os mesmos filtros, sem página. */
  const exportar = (formato: FormatoDeExport) => {
    const qs = queryDaExportacao(formato, { ...recorte, tags: extras.tags, tagMode: extras.tagMode });
    window.location.href = `/api/v1/contacts/export?${qs}`;
  };

  /**
   * O arquivo com os contatos marcados, para salvar na agenda do celular (#5011).
   * `POST` com os ids no corpo: a seleção não cabe numa URL.
   */
  const salvarNaAgendaDoCelular = useCallback(async () => {
    const ids = [...selecao.selecionados];
    if (ids.length === 0) return;
    const falhou = t("Não foi possível preparar os contatos para a agenda do celular.");
    try {
      const resposta = await fetch("/api/v1/contacts/para-a-agenda-do-celular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!resposta.ok) {
        const corpo = (await resposta.json().catch(() => null)) as { error?: { message?: string } } | null;
        toast.error(corpo?.error?.message ?? falhou);
        return;
      }
      const arquivo = await resposta.blob();
      const disposicao = resposta.headers.get("Content-Disposition") ?? "";
      const url = URL.createObjectURL(arquivo);
      const link = document.createElement("a");
      link.href = url;
      link.download = /filename="([^"]+)"/.exec(disposicao)?.[1] ?? "contatos.vcf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(falhou);
    }
  }, [selecao.selecionados, t]);

  const mudarExtras = (proximos: FiltrosExtras) => {
    setExtras(proximos);
    setOpcoesDaSelecao(proximos.tags.length > 0 ? etiquetasDosContatos : []);
  };

  const comFiltro =
    Boolean(search) || grupo !== "todos" || bloqueados || extras.tags.length > 0 || Boolean(extras.source) || extras.pessoais;

  const lista = q.isLoading ? (
    <div className="grid gap-2" aria-label={t("Carregando contatos")}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  ) : q.isError ? (
    <div role="alert" className="quina grid justify-items-start gap-3 border border-border bg-surface p-6">
      <p className="text-error-fg">{t("Erro ao carregar contatos.")}</p>
      <Button variant="outline" onClick={() => void q.refetch()}>
        {t("Tentar novamente")}
      </Button>
    </div>
  ) : carregados.length === 0 ? (
    <div className="quina border border-border bg-surface p-2">
      {comFiltro ? <EmptyFilterResults /> : <EmptyContacts />}
    </div>
  ) : (
    <>
      {escolhendo ? (
        <ContatosParaEscolher contacts={visiveis} selecionados={selecao.selecionados} aoAlternar={selecao.alternar} />
      ) : (
        <ContactsTable contacts={visiveis} />
      )}
      {(pagina > 1 || temProxima) && (
        <PaginacaoPorCursor
          pagina={pagina}
          temProxima={temProxima}
          carregando={q.isFetchingNextPage}
          onPagina={setPagina}
          onProxima={() => void irParaProxima()}
        />
      )}
    </>
  );

  const filtros = (
    <FiltrosDaTela
      busca={busca}
      aoBuscar={setBusca}
      rotuloDaBusca={t("Buscar por nome, e-mail ou telefone")}
      rotuloDosFiltros={t("Filtrar contatos")}
      atual={grupo}
      aoEscolher={setGrupo}
      filtros={[
        { id: "todos", nome: t("Todos"), quantos: resumo?.total },
        { id: "clientes", nome: t("Clientes") },
        { id: "novos", nome: t("Novos no mês") },
        { id: "parados", nome: t("Sem conversa há 60 dias") },
      ]}
    >
      <MaisFiltrosDeContatos valor={extras} aoMudar={mudarExtras} etiquetas={etiquetas} />
    </FiltrosDaTela>
  );

  if (escolhendo && podeEscolher) {
    const ids = visiveis.map((c) => c.id);
    const todosMarcados = ids.length > 0 && ids.every((id) => selecao.selecionados.has(id));
    return (
      <div className="grid gap-4" data-testid="contatos-em-lote">
        <header>
          <button type="button" onClick={pararDeEscolher} className={`${LINK} mb-1 -ml-1 inline-flex items-center gap-1.5`}>
            <CaretLeft size={16} weight="bold" aria-hidden />
            {t("Contatos")}
          </button>
          <h1 className={TITULO_DA_TELA}>{t("Vários contatos de uma vez")}</h1>
          <p className="mt-1 text-text-muted">{t("Marque quem vai mudar e escolha o que fazer.")}</p>
        </header>
        <BarraDeContatosEmLote
          quantidade={selecao.quantidade}
          pendente={lote.isPending}
          onAdicionarEtiqueta={(tag) => rodarLote({ action: "tag", op: "add", tag })}
          onRemoverEtiqueta={(tag) => rodarLote({ action: "tag", op: "remove", tag })}
          onMudarResponsavel={
            podeTrocarResponsavel
              ? (dono) => rodarLote({ action: "carteira", dono_user_id: dono, origem: "manual" })
              : undefined
          }
          onPreencherCampo={(chave, valor) => rodarLote({ action: "custom-field", chave, valor })}
          onSalvarNaAgenda={podeExportar ? () => void salvarNaAgendaDoCelular() : undefined}
          onLimpar={selecao.limpar}
        />
        {filtros}
        {ids.length > 0 && !todosMarcados && (
          <button
            type="button"
            className={`${LINK} justify-self-start`}
            data-testid="selecionar-todos-contatos"
            onClick={() => selecao.selecionarTodos(ids)}
          >
            {t("Marcar todos desta página")}
          </button>
        )}
        {lista}
      </div>
    );
  }

  return (
    <div className="grid gap-[18px]">
      <TopoDaTela
        titulo={t("Contatos")}
        frase={t("As pessoas do outro lado da conversa e tudo o que já aconteceu com elas.")}
      >
        <Button asChild variant="outline">
          <Link href="/app/contacts/trazer">{t("Trazer contatos")}</Link>
        </Button>
        <Button onClick={() => setNovoAberto(true)}>{t("Novo contato")}</Button>
        {podeExportar && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-so-icone=""
                data-testid="contatos-mais-acoes"
                aria-label={t("Mais ações de contatos")}
                className={BOTAO_MAIS}
              >
                <DotsThree size={22} weight="bold" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => exportar("csv")}>{t("Exportar para planilha")}</DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportar("vcf")}>{t("Exportar para a agenda do celular")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </TopoDaTela>

      {filtros}
      {lista}

      <p className="flex flex-wrap items-center gap-x-[22px]">
        {repetidos > 0 && (
          <Link href="/app/contacts/duplicados" className={`${LINK} inline-flex items-center`} data-testid="duplicados-abrir">
            {repetidos === 1
              ? t("Há 1 contato repetido. Revisar")
              : t("Há {n} contatos repetidos. Revisar").replace("{n}", String(repetidos))}
          </Link>
        )}
        {podeEscolher && carregados.length > 0 && (
          <button type="button" className={LINK} data-testid="selecionar-varios" onClick={() => setEscolhendo(true)}>
            {t("Selecionar vários")}
          </button>
        )}
        {bloqueados ? (
          <button type="button" className={LINK} onClick={() => setBloqueados(false)}>
            {t("Ver todos os contatos")}
          </button>
        ) : (
          (resumo?.bloqueados ?? 0) > 0 && (
            <button type="button" className={LINK} data-testid="ver-bloqueados" onClick={() => setBloqueados(true)}>
              {resumo!.bloqueados === 1
                ? t("Ver 1 bloqueado")
                : t("Ver {n} bloqueados").replace("{n}", String(resumo!.bloqueados))}
            </button>
          )
        )}
      </p>

      <NewContactDialog open={novoAberto} onOpenChange={setNovoAberto} />
    </div>
  );
}

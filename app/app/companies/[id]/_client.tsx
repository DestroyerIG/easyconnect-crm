"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { AdicionarPessoaComContato } from "@/components/crm-b2b/AdicionarPessoaComContato";
import { BuscarEEscolher, mensagemDeErro, type Opcao } from "@/components/crm-b2b/BuscarEEscolher";
import { CamposDaEmpresa, corpoDaEmpresa, formDaEmpresa } from "@/components/crm-b2b/CamposDaEmpresa";
import { CamposDoVinculo, corpoDoVinculo, VINCULO_VAZIO, type Vinculo } from "@/components/crm-b2b/CamposDoVinculo";
import { EditarVinculo, type VinculoEmEdicao } from "@/components/crm-b2b/EditarVinculo";
import { SeloDoPapel } from "@/components/crm-b2b/SeloDoPapel";
import { NewLeadDialog } from "@/components/kanban/NewLeadDialog";
import { MaisOpcoes } from "@/components/tela/Campo";
import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { DadosEmPares, QuadroDaTela } from "@/components/tela/QuadroDaTela";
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
import { useTemPapel } from "@/hooks/auth/useTemPapel";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useDefaultPipeline } from "@/hooks/pipelines/useDefaultPipeline";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import { papelNaCompra } from "@/lib/crm-b2b/resumo-das-listas";
import { nomeDaEmpresa } from "@/lib/kanban/empresa-no-card";
import { formatSomaDeNegocios } from "@/lib/money";
import { DotsThree } from "@/lib/ui/icons";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";
import { cn } from "@/lib/utils";

const LINK =
  "rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden";
const SECAO = "font-display text-[23px] leading-[1.15] font-semibold";

interface Empresa extends Record<string, unknown> {
  id: string;
  trade_name: string | null;
  legal_name: string | null;
  cnpj: string | null;
  city: string | null;
  state: string | null;
  industry?: string | null;
  employees?: number | null;
  owner_user_id?: string | null;
  registration_status: string | null;
  enrichment_status: string;
  enrichment_error?: string | null;
}
interface VinculoDaEmpresa {
  id: string;
  job_title: string | null;
  is_decision_maker: boolean | null;
  buying_role?: string | null;
  people: { id: string; full_name: string; email?: string | null } | null;
}
interface ContatoDaEmpresa {
  id: string;
  person_id: string | null;
  phone_number: string | null;
  email: string | null;
}
interface Negocio {
  id: string;
  title: string;
  status: string;
  value_cents: number | null;
  currency: string | null;
  etapa: string | null;
  quando: string;
}

const opcaoDePessoa = (linha: Record<string, unknown>): Opcao => ({
  id: linha.id as string,
  titulo: linha.full_name as string,
  detalhe: (Array.isArray(linha.emails) ? (linha.emails as string[]).join(", ") : null) || (linha.email as string) || null,
});

export function CompanyDetailClient({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const escrever = useDataEscrita();
  const temPapel = useTemPapel();
  // Os pisos das rotas: `agent` cria, edita e desfaz vínculo; excluir a empresa é `manager`.
  const podeAtender = temPapel("agent");
  const podeExcluir = temPapel("manager");
  const equipe = useAssignableMembers(podeAtender);
  const funil = useDefaultPipeline(podeAtender).data ?? null;

  const [data, setData] = useState<{ company: Empresa; people: VinculoDaEmpresa[]; contacts: ContatoDaEmpresa[] } | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [negocios, setNegocios] = useState<Negocio[] | "falhou" | null>(null);
  const [janela, setJanela] = useState<"editar" | "excluir" | "pessoa" | "pessoa-nova" | "negocio" | null>(null);
  const [vinculo, setVinculo] = useState<Vinculo>(VINCULO_VAZIO);
  const [emEdicao, setEmEdicao] = useState<VinculoEmEdicao | null>(null);
  const [consultando, setConsultando] = useState(false);

  const load = useCallback(async () => {
    const [ficha, lista] = await Promise.all([
      fetch(`/api/v1/companies/${id}`).catch(() => null),
      fetch(`/api/v1/companies/${id}/negocios`).catch(() => null),
    ]);
    const json = await ficha?.json().catch(() => null);
    if (ficha?.ok && json?.data) {
      setData(json.data);
      setFalha(null);
    } else {
      setFalha(json?.error?.message ?? t("Não consegui abrir esta empresa."));
    }
    const dosNegocios = lista?.ok ? await lista.json().catch(() => null) : null;
    setNegocios(Array.isArray(dosNegocios?.data) ? dosNegocios.data : "falhou");
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const fechar = () => {
    setJanela(null);
    setVinculo(VINCULO_VAZIO);
  };

  async function consultarCnpj() {
    setConsultando(true);
    const res = await fetch(`/api/v1/companies/${id}/enrich`, { method: "POST" }).catch(() => null);
    const erro = res ? await mensagemDeErro(res, t("Não consegui consultar o CNPJ.")) : t("Não consegui consultar o CNPJ.");
    setConsultando(false);
    if (erro) toast.error(erro);
    else toast.success(t("Consulta feita."));
    void load();
  }

  async function ligar(url: string, corpo: Record<string, unknown>) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...corpo, company_id: id, ...corpoDoVinculo(vinculo) }),
    });
    const erro = await mensagemDeErro(res, t("Não foi possível salvar."));
    if (!erro) void load();
    return erro;
  }

  async function desligarPessoa(vinculoId: string) {
    const res = await fetch(`/api/v1/company-people/${vinculoId}`, { method: "DELETE" }).catch(() => null);
    const erro = res ? await mensagemDeErro(res, t("Não foi possível salvar.")) : t("Não foi possível salvar.");
    if (erro) toast.error(erro);
    void load();
  }

  if (!data) {
    return falha ? (
      <div className="grid gap-5">
        <TopoDaTela titulo={t("Empresa")} voltar={{ href: "/app/companies", nome: t("Empresas") }} />
        <QuadroDaTela>
          <p role="alert" className="mb-3 text-error-fg">
            {falha}
          </p>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            {t("Tentar de novo")}
          </Button>
        </QuadroDaTela>
      </div>
    ) : (
      <div className="grid gap-5" role="status" aria-label={t("Carregando…")}>
        <Skeleton className="h-20 w-full max-w-md" />
        <Skeleton className="quina h-72 w-full" />
      </div>
    );
  }

  const c = data.company;
  const nome = nomeDaEmpresa(c) ?? c.cnpj ?? t("Empresa sem nome");
  const texto = (campo: string) => (c[campo] as string | null) || null;
  const abertos = Array.isArray(negocios) ? negocios.filter((n) => n.status === "open").length : 0;
  const fechou = Array.isArray(negocios) && negocios.some((n) => n.status === "won");

  const frase = [
    fechou ? t("Já é cliente.") : null,
    abertos === 1 ? t("1 negócio em aberto.") : abertos > 1 ? t("{n} negócios em aberto.").replace("{n}", String(abertos)) : null,
  ]
    .filter(Boolean)
    .join(" ");

  const responsavel = equipe.data?.find((m) => m.user_id === c.owner_user_id);
  const pessoas = c.employees
    ? c.employees === 1
      ? t("1 pessoa")
      : t("{n} pessoas").replace("{n}", c.employees.toLocaleString("pt-BR"))
    : null;
  const receita = c.registration_status?.trim().toLowerCase();
  const endereco = [
    [texto("street"), texto("number")].filter(Boolean).join(", "),
    texto("complement"),
    texto("district"),
    texto("zip_code") ? `CEP ${texto("zip_code")}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  const capital = Number(c.share_capital);

  /** O contato de quem decide, ou o de quem houver: o negócio novo já nasce com ele. */
  const quemFala =
    [...data.people]
      .sort((a, b) => Number(Boolean(b.is_decision_maker)) - Number(Boolean(a.is_decision_maker)))
      .map((p) => data.contacts.find((ct) => ct.person_id === p.people?.id))
      .find(Boolean) ?? data.contacts[0];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <TopoDaTela titulo={nome} frase={frase || undefined} voltar={{ href: "/app/companies", nome: t("Empresas") }}>
        {podeAtender ? (
          <>
            <Button variant="outline" onClick={() => setJanela("pessoa")}>
              {t("Adicionar pessoa")}
            </Button>
            <Button variant="outline" onClick={() => setJanela("editar")}>
              {t("Editar")}
            </Button>
            {funil ? <Button onClick={() => setJanela("negocio")}>{t("Novo negócio")}</Button> : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" data-so-icone className={BOTAO_MAIS} aria-label={t("Mais ações da empresa")}>
                  <DotsThree size={22} weight="bold" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[250px]">
                <DropdownMenuItem className="min-h-11" onSelect={() => setJanela("pessoa-nova")}>
                  {t("Cadastrar pessoa com telefone")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-11"
                  disabled={consultando || !c.cnpj}
                  onSelect={() => void consultarCnpj()}
                >
                  {t("Consultar CNPJ de novo")}
                </DropdownMenuItem>
                {podeExcluir ? (
                  <DropdownMenuItem className="min-h-11 text-error-fg" onSelect={() => setJanela("excluir")}>
                    {t("Excluir empresa")}
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : null}
      </TopoDaTela>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 md:gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <QuadroDaTela>
          <h2 className={SECAO}>{t("Pessoas")}</h2>
          {data.people.length === 0 ? (
            <p className="py-2 text-text-muted">{t("Ninguém ligado a esta empresa ainda.")}</p>
          ) : (
            <ul className="m-0 list-none p-0" data-testid="pessoas-da-empresa">
              {data.people.map((p) => {
                const pessoa = p.people;
                if (!pessoa) return null;
                const dela = data.contacts.filter((ct) => ct.person_id === pessoa.id);
                const telefones = dela.flatMap((ct) => (ct.phone_number ? [telefoneCurto(ct.phone_number)] : []));
                const emails = [...new Set([pessoa.email, ...dela.map((ct) => ct.email)].filter(Boolean))];
                const papel = papelNaCompra(p);
                return (
                  <li key={p.id} className="flex min-h-[60px] items-center gap-3 border-b border-border py-2.5 last:border-b-0">
                    <FotoDoContato contato={{ id: pessoa.id, avatar_updated_at: null }} nome={pessoa.full_name} />
                    <span className="min-w-0 flex-1">
                      <Link href={`/app/people/${pessoa.id}`} className={`${LINK} font-semibold wrap-anywhere`}>
                        {pessoa.full_name}
                      </Link>
                      <span className="block text-sm text-text-muted wrap-anywhere">
                        {[p.job_title, ...(telefones.length > 0 ? telefones : emails.slice(0, 1))]
                          .filter(Boolean)
                          .map((parte, i) => (
                            <Fragment key={i}>
                              {i > 0 ? ", " : null}
                              {/* O número não quebra no meio. */}
                              <span className={cn(telefones.includes(parte!) && "whitespace-nowrap")}>{parte}</span>
                            </Fragment>
                          ))}
                      </span>
                    </span>
                    <SeloDoPapel papel={papel} />
                    <MaisDaLinha
                      rotulo={t("Ações de {nome}").replace("{nome}", pessoa.full_name)}
                      itens={
                        podeAtender
                          ? [
                              {
                                nome: t("Editar vínculo"),
                                aoEscolher: () => setEmEdicao({ id: p.id, nome: pessoa.full_name, job_title: p.job_title, papel }),
                              },
                              { nome: t("Remover"), perigo: true, aoEscolher: () => void desligarPessoa(p.id) },
                            ]
                          : []
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}

          <h2 className={`${SECAO} mt-6`}>{t("Negócios")}</h2>
          {negocios === null ? (
            <Skeleton className="mt-2 h-14 w-full" />
          ) : negocios === "falhou" ? (
            <p role="alert" className="py-2 text-error-fg">
              {t("Não consegui ler os negócios.")}
            </p>
          ) : negocios.length === 0 ? (
            <p className="py-2 text-text-muted">{t("Nenhum negócio com quem trabalha aqui.")}</p>
          ) : (
            <ul className="m-0 list-none p-0" data-testid="negocios-da-empresa">
              {negocios.map((n) => {
                const dia = escrever(n.quando);
                const detalhe =
                  n.status === "won"
                    ? t("Ganho em {dia}")
                    : n.status === "lost"
                      ? t("Perdido em {dia}")
                      : t("{etapa}, desde {dia}").replace("{etapa}", n.etapa ?? t("Em aberto"));
                return (
                  <li key={n.id} className="flex min-h-[60px] items-center gap-3 border-b border-border py-2.5 last:border-b-0">
                    <span className="min-w-0 flex-1">
                      <Link href={`/app/leads/${n.id}`} className={`${LINK} font-semibold wrap-anywhere`}>
                        {n.title}
                      </Link>
                      <span className="block text-sm text-text-muted">{detalhe.replace("{dia}", dia)}</span>
                    </span>
                    {n.value_cents ? (
                      <span className="flex-none tabular-nums">
                        {formatSomaDeNegocios([{ cents: n.value_cents, currency: n.currency ?? "BRL" }])}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </QuadroDaTela>

        <QuadroDaTela calmo titulo={t("Dados da empresa")}>
          <DadosEmPares
            pares={[
              [t("Cidade"), [c.city, c.state].filter(Boolean).join(", ")],
              [t("Setor"), c.industry],
              [t("Porte"), pessoas],
              [
                t("Responsável"),
                responsavel ? rotuloDoMembro(responsavel, t) : c.owner_user_id && equipe.isSuccess ? t("Saiu da equipe ou só lê") : null,
              ],
              ["CNPJ", c.cnpj],
              [t("Telefone"), texto("phone")],
              [t("E-mail"), texto("email")],
            ]}
          />
          {!c.cnpj ? null : consultando || c.enrichment_status === "pending" || c.enrichment_status === "processing" ? (
            <p className="mt-3 text-sm text-text-muted" role="status">
              {t("Consultando o CNPJ…")}
            </p>
          ) : c.enrichment_status === "failed" ? (
            <p className="mt-3 text-sm text-error-fg" role="status">
              {t("A consulta do CNPJ falhou.")} {c.enrichment_error}
            </p>
          ) : null}
          <div className="mt-3">
            <MaisOpcoes nome={t("O que está na Receita")} testId="dados-da-receita">
              <DadosEmPares
                pares={[
                  [t("Razão social"), c.legal_name],
                  [t("Situação"), receita ? receita.charAt(0).toUpperCase() + receita.slice(1) : null],
                  [t("Atividade"), texto("main_cnae_description") ?? texto("main_cnae_code")],
                  [t("Porte na Receita"), texto("company_size")],
                  [t("Abertura"), texto("opened_at") ? escrever(diaSemHora(texto("opened_at")!)) : null],
                  [t("Capital social"), capital > 0 ? formatSomaDeNegocios([{ cents: Math.round(capital * 100), currency: "BRL" }]) : null],
                  [t("Endereço"), endereco],
                ]}
              />
            </MaisOpcoes>
          </div>
        </QuadroDaTela>
      </div>

      <BuscarEEscolher
        aberto={janela === "pessoa"}
        onAbertoChange={(a) => !a && fechar()}
        titulo={t("Adicionar pessoa à empresa")}
        frase={t("Escolha uma pessoa ou crie uma nova.")}
        endpoint="/api/v1/people"
        mapear={opcaoDePessoa}
        ocultar={data.people.flatMap((p) => p.people?.id ?? [])}
        placeholder={t("Buscar pessoa por nome ou e-mail")}
        rotuloConfirmar={t("Adicionar")}
        onConfirmar={(p) => ligar("/api/v1/company-people", { person_id: p.id })}
        criarNovo={{ rotulo: t("Criar nova pessoa"), acao: (novo) => ligar("/api/v1/people", { full_name: novo }) }}
      >
        <CamposDoVinculo valor={vinculo} onChange={setVinculo} />
      </BuscarEEscolher>

      <AdicionarPessoaComContato
        empresaId={id}
        aberto={janela === "pessoa-nova"}
        onAbertoChange={(a) => !a && fechar()}
        onSalvo={() => void load()}
      />

      <EditarVinculo
        key={emEdicao?.id ?? "fechado"}
        vinculo={emEdicao}
        onFechar={() => setEmEdicao(null)}
        onSalvo={() => void load()}
      />

      {janela === "editar" ? <EditarEmpresa empresa={c} id={id} aoFechar={fechar} aoSalvar={() => void load()} /> : null}
      {janela === "excluir" ? (
        <ExcluirEmpresa id={id} nome={nome} cnpj={c.cnpj} aoFechar={fechar} aoExcluir={() => router.push("/app/companies")} />
      ) : null}
      {funil ? (
        <NewLeadDialog
          open={janela === "negocio"}
          onOpenChange={(a) => !a && fechar()}
          pipelineId={funil.pipeline.id}
          stages={funil.stages}
          settings={funil.pipeline.settings}
          contactId={quemFala?.id}
          onCreated={() => {
            void qc.invalidateQueries({ queryKey: ["contact", quemFala?.id] });
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function EditarEmpresa({
  id,
  empresa,
  aoFechar,
  aoSalvar,
}: {
  id: string;
  empresa: Empresa;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const t = useT();
  const [form, setForm] = useState(() => formDaEmpresa(empresa));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar() {
    setSalvando(true);
    setErro(null);
    const res = await fetch(`/api/v1/companies/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpoDaEmpresa(form)),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    setSalvando(false);
    if (!res?.ok) {
      setErro([json?.error?.message, json?.error?.details?.dica].filter(Boolean).join(" ") || t("Não foi possível salvar."));
      return;
    }
    aoFechar();
    aoSalvar();
  }

  return (
    <Dialog open onOpenChange={(a) => !a && !salvando && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Editar empresa")}</DialogTitle>
        </DialogHeader>
        <CamposDaEmpresa prefixo="editar-empresa" valor={form} onChange={setForm} />
        {erro ? (
          <p className="text-error-fg" role="alert">
            {erro}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
          <Button onClick={() => void salvar()} disabled={salvando}>
            {salvando ? t("Salvando…") : t("Salvar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExcluirEmpresa({
  id,
  nome,
  cnpj,
  aoFechar,
  aoExcluir,
}: {
  id: string;
  nome: string;
  cnpj: string | null;
  aoFechar: () => void;
  aoExcluir: () => void;
}) {
  const t = useT();
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function excluir() {
    setExcluindo(true);
    setErro(null);
    // O motivo vem do servidor: 409 é vínculo que impede, 403 é papel insuficiente.
    const res = await fetch(`/api/v1/companies/${id}`, { method: "DELETE" }).catch(() => null);
    const falha = res ? await mensagemDeErro(res, t("Não foi possível excluir.")) : t("Não foi possível excluir.");
    setExcluindo(false);
    if (falha) {
      setErro(falha);
      return;
    }
    aoFechar();
    aoExcluir();
  }

  return (
    <Dialog open onOpenChange={(a) => !a && !excluindo && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Excluir {nome}?").replace("{nome}", nome)}</DialogTitle>
          <DialogDescription>
            {t("O cadastro da empresa sai e não dá para desfazer. Se houver pessoas ligadas a ela, nada é apagado.")}
          </DialogDescription>
        </DialogHeader>
        {cnpj ? <p>CNPJ {cnpj}</p> : null}
        {erro ? (
          <p
            className="quina-p bg-[#ffe3dc] px-4 py-3 font-semibold text-[#a3240d] dark:bg-[#4d202c] dark:text-[#ffb09e]"
            role="alert"
          >
            {erro}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
          <Button variant="destructive" onClick={() => void excluir()} disabled={excluindo}>
            {excluindo ? t("Excluindo…") : t("Excluir empresa")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

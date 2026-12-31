"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { CAMPO, Campo, MaisOpcoes } from "@/components/tela/Campo";
import { EscolherArquivo } from "@/components/tela/EscolherArquivo";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useTemPapel } from "@/hooks/auth/useTemPapel";
import { useT } from "@/hooks/i18n/useT";
import type { TotaisDaPrevia } from "@/lib/crm-b2b/import-previa";
import type { MappingField } from "@/lib/crm-b2b/spreadsheet";
import { baixarCsv, montarCsv } from "@/lib/csv/baixar";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

/** O que a rota devolve com `previa=true`: nada foi gravado (A23, #4888). */
export interface Previa {
  previa: TotaisDaPrevia;
  headers: string[];
  suggested_mapping: Colunas;
  linhas_fora: Array<{
    linha: number;
    status: string;
    motivo: string | null;
    existente_nome: string | null;
    de_quem: string | null;
    valores: string[];
  }>;
}

/** Cada campo do CRM e a coluna da planilha que o preenche. */
type Colunas = Partial<Record<MappingField, string>>;

interface Membro {
  user_id: string;
  role: string;
  full_name: string | null;
}

/** As linhas que ficariam de fora, com o motivo e de quem é o que já existe. */
export function csvDasLinhasDeFora(p: Previa, t: (s: string) => string): string {
  return montarCsv([
    [t("Linha"), t("Situação"), t("Motivo"), t("Já cadastrado como"), t("De quem é"), ...p.headers],
    ...p.linhas_fora.map((l) => [
      String(l.linha),
      l.status,
      l.motivo ?? "",
      l.existente_nome ?? "",
      l.de_quem ?? "",
      ...l.valores,
    ]),
  ]);
}

const EXEMPLO =
  "\uFEFFNome;Celular;E-mail;Cargo;Empresa;CNPJ\r\nAna Exemplo;(83) 90000-0301;ana@exemplo.com.br;Compras;Loja Exemplo;\r\n";

export function ImportarPlanilha() {
  const t = useT();
  const router = useRouter();
  const { user } = useAuth();
  const temPapel = useTemPapel();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [colunas, setColunas] = useState<Colunas>({});
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [etiqueta, setEtiqueta] = useState("");
  // Quem importa cuida dos contatos novos, a não ser que um gerente escolha outra pessoa.
  const [donoId, setDonoId] = useState(user.id);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [ocupado, setOcupado] = useState<"lendo" | "importando" | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const sequencia = useRef(0);
  const podeEscolherODono = temPapel("manager");

  useEffect(() => {
    if (!podeEscolherODono) return;
    void fetch("/api/v1/team/assignable")
      .then((r) => r.json())
      .then((j) => setMembros(Array.isArray(j.data) ? (j.data as Membro[]) : []))
      .catch(() => setMembros([]));
  }, [podeEscolherODono]);

  async function enviar(extra: Record<string, string>, alvo: File, mapa: Colunas | null) {
    const corpo = new FormData();
    corpo.set("file", alvo);
    if (mapa && Object.keys(mapa).length > 0) corpo.set("mapping", JSON.stringify(mapa));
    for (const [k, v] of Object.entries(extra)) if (v) corpo.set(k, v);
    const res = await fetch("/api/v1/imports", { method: "POST", body: corpo }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (!res?.ok) throw new Error(json?.error?.message ?? t("Não consegui ler a planilha."));
    return json.data;
  }

  /** Confere o arquivo sem gravar nada. Sem `mapa`, o servidor sugere as colunas. */
  async function conferir(alvo: File, mapa: Colunas | null) {
    const id = ++sequencia.current;
    setOcupado("lendo");
    setErro(null);
    try {
      const lida = (await enviar({ previa: "true" }, alvo, mapa)) as Previa;
      if (id !== sequencia.current) return;
      setPrevia(lida);
      if (!mapa) setColunas(lida.suggested_mapping ?? {});
    } catch (e) {
      if (id === sequencia.current) setErro((e as Error).message);
    } finally {
      if (id === sequencia.current) setOcupado(null);
    }
  }

  function escolher(novo: File) {
    setArquivo(novo);
    setPrevia(null);
    setColunas({});
    void conferir(novo, null);
  }

  function ligarColuna(coluna: string, campo: MappingField | "") {
    // Uma coluna preenche um campo só, e um campo vem de uma coluna só.
    const novo = Object.fromEntries(Object.entries(colunas).filter(([, c]) => c !== coluna)) as Colunas;
    if (campo) novo[campo] = coluna;
    setColunas(novo);
    if (arquivo && Object.keys(novo).length > 0) void conferir(arquivo, novo);
  }

  async function importar() {
    if (!arquivo) return;
    setOcupado("importando");
    setErro(null);
    try {
      const feito = await enviar({ dono_user_id: donoId, etiqueta: etiqueta.trim() }, arquivo, colunas);
      toast.success(t("{n} linhas entraram.").replace("{n}", String(feito.successful_rows)));
      // A carteira pode falhar depois de o lote gravar: quem importou precisa saber.
      const falhas = (feito.carteira as { falhas: number } | undefined)?.falhas ?? 0;
      if (falhas !== 0)
        toast.warning(
          falhas < 0
            ? t("Não consegui conferir quem cuida dos contatos novos. Confira nas fichas.")
            : t("{n} contatos ficaram sem responsável.").replace("{n}", String(falhas)),
        );
      router.push(`/app/imports/${feito.batch_id}`);
    } catch (e) {
      setErro((e as Error).message);
      setOcupado(null);
    }
  }

  const totais = previa?.previa;
  const nenhumaColuna = Object.keys(colunas).length === 0;
  const entram = totais && !nenhumaColuna ? totais.novas + totais.anexadas : 0;
  const cabecalhos = [...new Set((previa?.headers ?? []).filter((h) => h.trim() !== ""))];
  const sugeridas = new Set(Object.values(previa?.suggested_mapping ?? {}));
  const reconhecidas = cabecalhos.filter((h) => sugeridas.has(h));
  const outras = cabecalhos.filter((h) => !sugeridas.has(h));

  const campos: { valor: MappingField; nome: string }[] = [
    { valor: "person_name", nome: t("Nome") },
    { valor: "phone", nome: t("Telefone") },
    { valor: "email", nome: t("E-mail") },
    { valor: "job_title", nome: t("Cargo") },
    { valor: "company_name", nome: t("Empresa") },
    { valor: "trade_name", nome: t("Nome fantasia") },
    { valor: "legal_name", nome: t("Razão social") },
    { valor: "cnpj", nome: t("CNPJ") },
  ];

  const deFora = totais
    ? [
        { n: totais.ja_existem, texto: t("Já estão no CRM") },
        { n: totais.repetidas, texto: t("Repetidas na planilha") },
        { n: totais.conflitos, texto: t("Com o telefone ou o e-mail de outra linha") },
        { n: totais.sem_telefone, texto: t("Sem telefone") },
        { n: totais.invalidas_por_causa.telefone, texto: t("Com telefone inválido") },
        { n: totais.invalidas_por_causa.cnpj, texto: t("Com CNPJ inválido") },
        { n: totais.invalidas_por_causa.vazia, texto: t("Em branco") },
      ].filter((l) => l.n > 0)
    : [];

  const coluna = (h: string) => {
    const id = `coluna-${cabecalhos.indexOf(h)}`;
    return (
      <Campo key={h} nome={h} para={id}>
        <select
          id={id}
          className={CAMPO}
          value={campos.find((c) => colunas[c.valor] === h)?.valor ?? ""}
          onChange={(e) => ligarColuna(h, e.target.value as MappingField | "")}
        >
          {campos.map((c) => (
            <option key={c.valor} value={c.valor}>
              {c.nome}
            </option>
          ))}
          <option value="">{t("Não importar")}</option>
        </select>
      </Campo>
    );
  };

  return (
    <div className="grid gap-5">
      <TopoDaTela
        titulo={t("Importar planilha")}
        frase={t("Arquivo CSV ou Excel, com uma linha por pessoa ou empresa.")}
        voltar={{ href: "/app/imports", nome: t("Importações") }}
      >
        <Button disabled={ocupado !== null || entram === 0} onClick={() => void importar()} data-testid="importar-so-as-novas">
          {ocupado === "importando"
            ? t("Importando…")
            : entram === 1
              ? t("Importar 1 linha")
              : entram > 1
                ? t("Importar {n} linhas").replace("{n}", String(entram))
                : t("Importar")}
        </Button>
      </TopoDaTela>

      {erro ? (
        <p role="alert" className="text-error-fg">
          {erro}
        </p>
      ) : null}

      <div className="grid gap-3.5">
        <SecaoDaTela titulo={t("Arquivo")}>
          <EscolherArquivo
            id="arquivo-da-importacao"
            nome={t("Arquivo")}
            aceita=".csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            arquivo={arquivo}
            desligado={ocupado === "importando"}
            detalhe={
              ocupado === "lendo"
                ? t("Lendo a planilha…")
                : totais
                  ? t("{total} linhas, {n} entram").replace("{total}", String(totais.total)).replace("{n}", String(entram))
                  : undefined
            }
            aoEscolher={escolher}
          />
          <button
            type="button"
            className="w-fit rounded-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
            onClick={() => baixarCsv("planilha-de-exemplo.csv", EXEMPLO)}
          >
            {t("Baixar planilha de exemplo")}
          </button>
        </SecaoDaTela>

        {previa ? (
          <SecaoDaTela titulo={t("Suas colunas")} frase={t("Confira para onde vai cada uma.")} testId="colunas-da-planilha">
            {reconhecidas.map(coluna)}
            {outras.length > 0 ? (
              <MaisOpcoes
                nome={t("Colunas que não reconheci ({n})").replace("{n}", String(outras.length))}
                aberto={reconhecidas.length === 0}
              >
                {outras.map(coluna)}
              </MaisOpcoes>
            ) : null}
          </SecaoDaTela>
        ) : null}

        {previa && deFora.length > 0 ? (
          <SecaoDaTela
            titulo={t("O que fica de fora")}
            frase={t("Baixe a lista, corrija e traga de novo.")}
            testId="previa-da-importacao"
          >
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {deFora.map((l) => (
                <li key={l.texto} className="flex justify-between gap-4 md:max-w-[420px]">
                  <span>{l.texto}</span>
                  <b className="font-display text-[17px] font-semibold tabular-nums">{l.n}</b>
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              className="w-fit"
              data-testid="baixar-csv-de-fora"
              onClick={() =>
                baixarCsv(
                  `${(arquivo?.name ?? "importacao").replace(/\.[^.]+$/, "")}-ficaram-de-fora.csv`,
                  csvDasLinhasDeFora(previa, t),
                )
              }
            >
              {t("Baixar estas linhas")}
            </Button>
          </SecaoDaTela>
        ) : null}

        <SecaoDaTela titulo={t("Quem já está no CRM")} frase={t("A importação nunca apaga nem altera quem já existe.")}>
          <Campo
            nome={t("Etiqueta para todos desta planilha")}
            para="etiqueta-da-importacao"
            opcional
            ajuda={t("Entra nos contatos novos e ajuda a encontrar este grupo depois.")}
          >
            <input
              id="etiqueta-da-importacao"
              className={CAMPO}
              maxLength={40}
              value={etiqueta}
              onChange={(e) => setEtiqueta(e.target.value)}
              placeholder={t("Ex.: feira de saúde")}
            />
          </Campo>
          {podeEscolherODono ? (
            <Campo nome={t("Quem cuida dos contatos novos")} para="dono-da-carteira">
              <select
                id="dono-da-carteira"
                data-testid="dono-da-carteira"
                className={CAMPO}
                value={donoId}
                onChange={(e) => setDonoId(e.target.value)}
              >
                <option value={user.id}>{t("Eu")}</option>
                {membros
                  .filter((m) => m.user_id !== user.id)
                  .map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {rotuloDoMembro(m, t)}
                    </option>
                  ))}
              </select>
            </Campo>
          ) : (
            <p className="text-text-muted" data-testid="dono-da-carteira">
              {t("Os contatos novos ficam com você.")}
            </p>
          )}
        </SecaoDaTela>
      </div>
    </div>
  );
}

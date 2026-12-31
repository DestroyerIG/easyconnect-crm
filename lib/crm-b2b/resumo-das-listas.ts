/**
 * O que as listas de Empresas e de Pessoas contam além do cadastro: quem decide,
 * quanto há em aberto, em que situação está. Só fatos gravados: negócio aberto ou
 * ganho de quem trabalha na empresa (ou do contato ligado direto a ela).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { STATUS_ENCERRADOS } from "@/lib/inbox/comando-da-conversa";
import { nomeDaEmpresa, porPrincipalDepoisAntigo, type EmpresaDoQuadro } from "@/lib/kanban/empresa-no-card";

export type PapelNaCompra = "decide" | "influencia" | "usa";
export type SituacaoDaEmpresa = "cliente" | "ia" | "negociando" | "sem_negocio";

export interface ResumoDaEmpresa {
  situacao: SituacaoDaEmpresa;
  decide: string[];
  /** Uma soma por moeda. Vazio = nada em aberto. */
  em_aberto: { cents: number; currency: string }[];
}

export interface ResumoDaPessoa {
  papel: PapelNaCompra | null;
  cargo: string | null;
  empresa: { id: string; nome: string | null } | null;
  /** Quantas outras empresas além da principal. */
  outras_empresas: number;
  telefones: number;
}

/** Quem decide é `is_decision_maker`; `buying_role` só fala de quem não decide. */
export function papelNaCompra(v: { is_decision_maker?: unknown; buying_role?: unknown }): PapelNaCompra | null {
  if (v.is_decision_maker) return "decide";
  return v.buying_role === "influencia" || v.buying_role === "usa" ? v.buying_role : null;
}

/** O PostgREST corta a resposta em 1000 linhas; os ids vão em lotes para caber no endereço. */
const PAGINA = 1000;
const LOTE = 100;

type Pagina = PromiseLike<{ data: unknown; error: { message: string } | null }>;

async function lerTudo<L>(ids: readonly string[], consulta: (lote: string[], de: number, ate: number) => Pagina): Promise<L[]> {
  const linhas: L[] = [];
  for (let i = 0; i < ids.length; i += LOTE) {
    for (let de = 0; ; de += PAGINA) {
      const { data, error } = await consulta(ids.slice(i, i + LOTE), de, de + PAGINA - 1);
      if (error) throw new Error(error.message);
      const lidas = (data ?? []) as L[];
      linhas.push(...lidas);
      if (lidas.length < PAGINA) break;
    }
  }
  return linhas;
}

interface Vinculo {
  id: string;
  company_id: string;
  person_id: string;
  job_title: string | null;
  is_decision_maker: boolean | null;
  buying_role: string | null;
  is_primary: boolean | null;
  created_at: string;
}
const COLUNAS_DO_VINCULO =
  "id, company_id, person_id, job_title, is_decision_maker, buying_role, is_primary, created_at";

interface LinhaDoContato { id: string; company_id: string | null; person_id: string | null }
interface LinhaDoNegocio { contact_id: string; status: string; value_cents: number | null; currency: string | null }
interface LinhaDaConversa { contact_id: string; status: string; comando_da_conversa: string | null }

export function situacaoDaEmpresa(f: { ganhou: boolean; aberto: boolean; comIa: boolean }): SituacaoDaEmpresa {
  if (f.ganhou) return "cliente";
  if (f.aberto) return f.comIa ? "ia" : "negociando";
  return "sem_negocio";
}

/** Os contatos de cada empresa: os ligados direto a ela e os de quem trabalha nela. */
export function contatosPorEmpresa(
  empresas: readonly string[],
  vinculos: readonly Pick<Vinculo, "company_id" | "person_id">[],
  contatos: readonly LinhaDoContato[],
): Map<string, Set<string>> {
  const mapa = new Map(empresas.map((id) => [id, new Set<string>()]));
  const empresasDaPessoa = new Map<string, string[]>();
  for (const v of vinculos) empresasDaPessoa.set(v.person_id, [...(empresasDaPessoa.get(v.person_id) ?? []), v.company_id]);
  for (const c of contatos) {
    if (c.company_id) mapa.get(c.company_id)?.add(c.id);
    if (c.person_id) for (const e of empresasDaPessoa.get(c.person_id) ?? []) mapa.get(e)?.add(c.id);
  }
  return mapa;
}

export async function lerContatosDasEmpresas(supabase: SupabaseClient, org: string, empresas: string[]) {
  const vinculos = await lerTudo<Vinculo>(empresas, (lote, de, ate) =>
    supabase.from("company_people").select(COLUNAS_DO_VINCULO).eq("organization_id", org).in("company_id", lote).order("id").range(de, ate),
  );
  const contatosDe = (coluna: "company_id" | "person_id", ids: string[]) =>
    lerTudo<LinhaDoContato>(ids, (lote, de, ate) =>
      supabase
        .from("contacts")
        .select("id, company_id, person_id")
        .eq("organization_id", org)
        .in(coluna, lote)
        .is("is_merged_into", null)
        .order("id")
        .range(de, ate),
    );
  const [diretos, dasPessoas] = await Promise.all([
    contatosDe("company_id", empresas),
    contatosDe("person_id", [...new Set(vinculos.map((v) => v.person_id))]),
  ]);
  return { vinculos, porEmpresa: contatosPorEmpresa(empresas, vinculos, [...diretos, ...dasPessoas]) };
}

export async function resumirEmpresas(
  supabase: SupabaseClient,
  org: string,
  empresas: string[],
): Promise<Map<string, ResumoDaEmpresa>> {
  const { vinculos, porEmpresa } = await lerContatosDasEmpresas(supabase, org, empresas);
  const idsDeContato = [...new Set([...porEmpresa.values()].flatMap((s) => [...s]))];
  const decisores = vinculos.filter((v) => v.is_decision_maker);
  const [pessoas, negocios, conversas] = await Promise.all([
    lerTudo<{ id: string; full_name: string }>([...new Set(decisores.map((v) => v.person_id))], (lote, de, ate) =>
      supabase.from("people").select("id, full_name").eq("organization_id", org).in("id", lote).order("id").range(de, ate),
    ),
    lerTudo<LinhaDoNegocio>(idsDeContato, (lote, de, ate) =>
      supabase
        .from("crm_leads")
        .select("contact_id, status, value_cents, currency")
        .eq("organization_id", org)
        .in("contact_id", lote)
        .in("status", ["open", "won"])
        .order("id")
        .range(de, ate),
    ),
    lerTudo<LinhaDaConversa>(idsDeContato, (lote, de, ate) =>
      supabase
        .from("conversations")
        .select("contact_id, status, comando_da_conversa")
        .eq("organization_id", org)
        .in("contact_id", lote)
        .order("id")
        .range(de, ate),
    ),
  ]);

  const nomes = new Map(pessoas.map((p) => [p.id, p.full_name]));
  return new Map(
    empresas.map((id) => {
      const contatos = porEmpresa.get(id) ?? new Set<string>();
      const dela = negocios.filter((n) => contatos.has(n.contact_id));
      const abertos = dela.filter((n) => n.status === "open");
      const em_aberto: ResumoDaEmpresa["em_aberto"] = [];
      for (const n of abertos) {
        if (!n.value_cents) continue;
        const moeda = n.currency ?? "BRL";
        const daMoeda = em_aberto.find((x) => x.currency === moeda);
        if (daMoeda) daMoeda.cents += n.value_cents;
        else em_aberto.push({ cents: n.value_cents, currency: moeda });
      }
      return [
        id,
        {
          situacao: situacaoDaEmpresa({
            ganhou: dela.some((n) => n.status === "won"),
            aberto: abertos.length > 0,
            comIa: conversas.some(
              (c) => contatos.has(c.contact_id) && !STATUS_ENCERRADOS.has(c.status) && c.comando_da_conversa === "automatico",
            ),
          }),
          decide: decisores
            .filter((v) => v.company_id === id)
            .sort(porPrincipalDepoisAntigo)
            .flatMap((v) => nomes.get(v.person_id) ?? []),
          em_aberto,
        },
      ];
    }),
  );
}

export async function resumirPessoas(
  supabase: SupabaseClient,
  org: string,
  pessoas: string[],
): Promise<Map<string, ResumoDaPessoa>> {
  const [vinculos, contatos] = await Promise.all([
    lerTudo<Vinculo>(pessoas, (lote, de, ate) =>
      supabase.from("company_people").select(COLUNAS_DO_VINCULO).eq("organization_id", org).in("person_id", lote).order("id").range(de, ate),
    ),
    lerTudo<{ id: string; person_id: string; phone_number: string | null }>(pessoas, (lote, de, ate) =>
      supabase
        .from("contacts")
        .select("id, person_id, phone_number")
        .eq("organization_id", org)
        .in("person_id", lote)
        .is("is_merged_into", null)
        .order("id")
        .range(de, ate),
    ),
  ]);
  const [empresas, extras] = await Promise.all([
    lerTudo<EmpresaDoQuadro>([...new Set(vinculos.map((v) => v.company_id))], (lote, de, ate) =>
      supabase.from("companies").select("id, trade_name, legal_name").eq("organization_id", org).in("id", lote).order("id").range(de, ate),
    ),
    lerTudo<{ contact_id: string; phone_number: string }>(contatos.map((c) => c.id), (lote, de, ate) =>
      supabase.from("contact_phones").select("contact_id, phone_number").eq("organization_id", org).in("contact_id", lote).order("id").range(de, ate),
    ),
  ]);

  const empresaPorId = new Map(empresas.map((e) => [e.id, e]));
  return new Map(
    pessoas.map((id) => {
      const meus = vinculos.filter((v) => v.person_id === id).sort(porPrincipalDepoisAntigo);
      const principal = meus[0];
      const numeros = new Set<string>();
      for (const c of contatos) {
        if (c.person_id !== id) continue;
        if (c.phone_number) numeros.add(c.phone_number);
        for (const e of extras) if (e.contact_id === c.id) numeros.add(e.phone_number);
      }
      return [
        id,
        {
          papel: principal ? papelNaCompra(principal) : null,
          cargo: principal?.job_title ?? null,
          empresa: principal
            ? { id: principal.company_id, nome: nomeDaEmpresa(empresaPorId.get(principal.company_id)) }
            : null,
          outras_empresas: Math.max(0, meus.length - 1),
          telefones: numeros.size,
        },
      ];
    }),
  );
}

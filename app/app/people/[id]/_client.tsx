"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { ConversarDaFicha } from "@/components/contacts/ConversarDaFicha";
import { textoDoTipoDoTelefone, textoDoWhatsappDoTelefone } from "@/components/contacts/TelefonesDaFicha";
import { TimelineView } from "@/components/contacts/TimelineView";
import { BuscarEEscolher, mensagemDeErro, type Opcao } from "@/components/crm-b2b/BuscarEEscolher";
import { CamposDoVinculo, corpoDoVinculo, VINCULO_VAZIO, type Vinculo } from "@/components/crm-b2b/CamposDoVinculo";
import { EditarPessoa } from "@/components/crm-b2b/EditarPessoa";
import { EditarVinculo, type VinculoEmEdicao } from "@/components/crm-b2b/EditarVinculo";
import { JuntarEmailAoContato } from "@/components/crm-b2b/JuntarEmailAoContato";
import { NovoContato, type ContatoInicial } from "@/components/crm-b2b/NovoContato";
import { SeloDoPapel } from "@/components/crm-b2b/SeloDoPapel";
import { telefoneOuEmail } from "@/components/crm-b2b/telefone-ou-email";
import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { LinhaDaLista, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTemPapel } from "@/hooks/auth/useTemPapel";
import { useContact } from "@/hooks/contacts/useContact";
import { useT } from "@/hooks/i18n/useT";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import { papelNaCompra } from "@/lib/crm-b2b/resumo-das-listas";
import { nomeDaEmpresa, porPrincipalDepoisAntigo } from "@/lib/kanban/empresa-no-card";

const LINK =
  "rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden";

interface EmpresaDaPessoa {
  id: string;
  job_title: string | null;
  is_decision_maker: boolean | null;
  buying_role?: string | null;
  is_primary?: boolean | null;
  companies: { id: string; trade_name: string | null; legal_name: string | null } | null;
}
interface ContatoDaPessoa {
  id: string;
  phone_number: string | null;
  phone_type?: string | null;
  phone_whatsapp?: string | null;
  phone_label?: string | null;
  email: string | null;
  additional_phones?: { id: string; phone_number: string; tipo: string | null; whatsapp: string | null; rotulo: string | null }[];
}
interface Ficha {
  person: { id: string; full_name: string; email: string | null };
  companies: EmpresaDaPessoa[];
  contacts: ContatoDaPessoa[];
}

const opcaoDeEmpresa = (linha: Record<string, unknown>): Opcao => ({
  id: linha.id as string,
  titulo: (linha.trade_name as string) || (linha.legal_name as string) || (linha.id as string),
  detalhe: (linha.cnpj as string) || null,
});

function opcaoDeContato(linha: Record<string, unknown>): Opcao {
  const telefone = linha.phone_number ? telefoneCurto(linha.phone_number as string) : null;
  const email = (linha.email as string) || null;
  return {
    id: linha.id as string,
    titulo: (linha.display_name as string) || (linha.name as string) || telefone || email || (linha.id as string),
    detalhe: [telefone, email].filter(Boolean).join(", ") || null,
  };
}

const minusculo = (v: unknown) => String(v ?? "").toLowerCase();
const inicialMinuscula = (s: string | null) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : null);

export function PersonDetailClient({ id }: { id: string }) {
  const t = useT();
  // Os pisos das rotas: ligar e desligar telefone ou empresa é `agent` (migrations 9370 e 9740).
  const podeAtender = useTemPapel()("agent");
  const [data, setData] = useState<Ficha | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [janela, setJanela] = useState<"empresa" | "contato" | "editar" | null>(null);
  const [vinculo, setVinculo] = useState<Vinculo>(VINCULO_VAZIO);
  const [emEdicao, setEmEdicao] = useState<VinculoEmEdicao | null>(null);
  const [novoContato, setNovoContato] = useState<ContatoInicial | null>(null);
  const principal = data?.contacts.find((c) => c.phone_number) ?? data?.contacts[0] ?? null;
  const conversa = useContact(principal?.id ?? "").data?.data?.conversa ?? null;

  const load = useCallback(async () => {
    const res = await fetch(`/api/v1/people/${id}`).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (res?.ok && json?.data) {
      setData(json.data);
      setFalha(null);
    } else {
      setFalha(json?.error?.message ?? t("Não consegui abrir esta pessoa."));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const fechar = () => {
    setJanela(null);
    setVinculo(VINCULO_VAZIO);
  };

  async function mandar(url: string, method: string, corpo?: unknown) {
    const generica = t("Não foi possível salvar.");
    const res = await fetch(url, {
      method,
      ...(corpo ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : {}),
    }).catch(() => null);
    const erro = res ? await mensagemDeErro(res, generica) : generica;
    void load();
    return erro;
  }
  const mandarEAvisar = async (...args: Parameters<typeof mandar>) => {
    const erro = await mandar(...args);
    if (erro) toast.error(erro);
  };

  if (!data) {
    return falha ? (
      <div className="grid gap-5">
        <TopoDaTela titulo={t("Pessoa")} voltar={{ href: "/app/people", nome: t("Pessoas") }} />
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

  const { person, contacts } = data;
  const vinculos = [...data.companies].sort((a, b) =>
    porPrincipalDepoisAntigo({ created_at: "", ...a, is_primary: a.is_primary ?? null }, { created_at: "", ...b, is_primary: b.is_primary ?? null }),
  );
  const primeiro = vinculos[0];
  const empresaPrincipal = nomeDaEmpresa(primeiro?.companies ?? undefined);

  // O e-mail que está só na ficha da pessoa: ainda não é um contato, então não recebe mensagem.
  const emailDaFicha =
    person.email && !contacts.some((c) => minusculo(c.email) === minusculo(person.email)) ? person.email : null;
  const semEmail = contacts
    .filter((c) => !c.email && c.phone_number)
    .map((c) => ({ id: c.id, rotulo: telefoneCurto(c.phone_number!) }));

  const naEmpresa = !empresaPrincipal
    ? null
    : primeiro?.job_title
      ? t("{cargo} em {empresa}.").replace("{cargo}", primeiro.job_title).replace("{empresa}", empresaPrincipal)
      : t("Trabalha em {empresa}.").replace("{empresa}", empresaPrincipal);
  const frase = [naEmpresa, primeiro && papelNaCompra(primeiro) === "decide" ? t("É quem decide.") : null]
    .filter(Boolean)
    .join(" ");

  /** Telefone ou e-mail que ainda não existe: "Novo contato" já abre com o que foi digitado. */
  function abrirNovoContato(texto: string) {
    const dado = telefoneOuEmail(texto);
    setNovoContato({
      telefone: dado && "phone_number" in dado ? texto.trim() : "",
      email: dado && "email" in dado ? dado.email : (emailDaFicha ?? ""),
    });
    return Promise.resolve(null);
  }

  const comoFalar = contacts.flatMap((c) => {
    const acoes = podeAtender ? (
      <MaisDaLinha
        rotulo={t("Ações de {nome}").replace("{nome}", c.phone_number ? telefoneCurto(c.phone_number) : (c.email ?? ""))}
        itens={[
          {
            nome: t("Desvincular"),
            perigo: true,
            aoEscolher: () => void mandarEAvisar(`/api/v1/contacts/${c.id}/person`, "PATCH", { person_id: null }),
          },
        ]}
      />
    ) : null;
    const telefone = (chave: string, numero: string, tipo: string | null | undefined, whatsapp: string | null | undefined, rotulo: string | null | undefined, doContato: boolean) => (
      <LinhaDaLista
        key={chave}
        titulo={
          <Link href={`/app/contacts/${c.id}`} className={LINK}>
            {rotulo || textoDoTipoDoTelefone(tipo, t) || t("Telefone")}
          </Link>
        }
        detalhe={[
          telefoneCurto(numero),
          whatsapp === "nao_sei" ? null : inicialMinuscula(textoDoWhatsappDoTelefone(whatsapp, t)),
        ]
          .filter(Boolean)
          .join(", ")}
      >
        {doContato && c.id === principal?.id ? <Selo tom="ok">{t("Principal")}</Selo> : null}
        {doContato ? acoes : null}
      </LinhaDaLista>
    );
    return [
      c.phone_number ? telefone(c.id, c.phone_number, c.phone_type, c.phone_whatsapp, c.phone_label, true) : null,
      ...(c.additional_phones ?? []).map((f) => telefone(f.id, f.phone_number, f.tipo, f.whatsapp, f.rotulo, false)),
      c.email ? (
        <LinhaDaLista
          key={`${c.id}-email`}
          titulo={
            <Link href={`/app/contacts/${c.id}`} className={LINK}>
              {t("E-mail")}
            </Link>
          }
          detalhe={c.email}
        >
          {c.phone_number ? null : acoes}
        </LinhaDaLista>
      ) : null,
    ].filter(Boolean);
  });

  return (
    <div className="grid gap-5">
      <TopoDaTela titulo={person.full_name} frase={frase || undefined} voltar={{ href: "/app/people", nome: t("Pessoas") }}>
        {podeAtender ? (
          <Button variant="outline" onClick={() => setJanela("editar")}>
            {t("Editar")}
          </Button>
        ) : null}
        {principal ? (
          <ConversarDaFicha
            contactId={principal.id}
            telefone={podeAtender ? principal.phone_number : null}
            conversaId={conversa?.id ?? null}
            naoLidas={conversa?.unread ?? 0}
            previa={conversa?.preview ?? null}
          />
        ) : null}
      </TopoDaTela>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 md:gap-5 lg:grid-cols-2">
        <div className="grid min-w-0 gap-3.5 md:gap-5">
          <QuadroDaTela titulo={t("Como falar")} data-testid="como-falar">
            {comoFalar.length === 0 && !emailDaFicha ? (
              <p className="text-text-muted">{t("Nenhum telefone nem e-mail ainda.")}</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {comoFalar}
                {emailDaFicha ? (
                  <LinhaDaLista titulo={t("E-mail")} detalhe={t("{email}, só nesta ficha").replace("{email}", emailDaFicha)}>
                    {podeAtender ? (
                      <JuntarEmailAoContato
                        email={emailDaFicha}
                        candidatos={semEmail}
                        variante="outline"
                        onFeito={() => void load()}
                        onErro={(m) => m && toast.error(m)}
                        onCriarContato={() => setNovoContato({ telefone: "", email: emailDaFicha })}
                      />
                    ) : null}
                  </LinhaDaLista>
                ) : null}
              </ul>
            )}
            {podeAtender ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setNovoContato({ telefone: "", email: emailDaFicha ?? "" })}>
                  {t("Adicionar telefone ou e-mail")}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setJanela("contato")}>
                  {t("Vincular contato")}
                </Button>
              </div>
            ) : null}
          </QuadroDaTela>

          <QuadroDaTela titulo={t("Onde trabalha")} data-testid="empresas-da-pessoa">
            {vinculos.length === 0 ? (
              <p className="text-text-muted">{t("Sem empresa ainda.")}</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {vinculos.map((l) => {
                  const nome = nomeDaEmpresa(l.companies ?? undefined) ?? t("Empresa sem nome");
                  const papel = papelNaCompra(l);
                  return (
                    <LinhaDaLista
                      key={l.id}
                      titulo={
                        l.companies ? (
                          <Link href={`/app/companies/${l.companies.id}`} className={LINK}>
                            {nome}
                          </Link>
                        ) : (
                          nome
                        )
                      }
                      detalhe={l.job_title}
                    >
                      <SeloDoPapel papel={papel} />
                      <MaisDaLinha
                        rotulo={t("Ações de {nome}").replace("{nome}", nome)}
                        itens={
                          podeAtender
                            ? [
                                {
                                  nome: t("Editar vínculo"),
                                  aoEscolher: () => setEmEdicao({ id: l.id, nome, job_title: l.job_title, papel }),
                                },
                                {
                                  nome: t("Remover"),
                                  perigo: true,
                                  aoEscolher: () => void mandarEAvisar(`/api/v1/company-people/${l.id}`, "DELETE"),
                                },
                              ]
                            : []
                        }
                      />
                    </LinhaDaLista>
                  );
                })}
              </ul>
            )}
            {podeAtender ? (
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setJanela("empresa")}>
                {t("Adicionar a uma empresa")}
              </Button>
            ) : null}
          </QuadroDaTela>
        </div>

        <QuadroDaTela titulo={t("Últimos contatos")}>
          {principal ? (
            <TimelineView contactId={principal.id} />
          ) : (
            <p className="text-text-muted">{t("Aparecem aqui quando a pessoa tiver um telefone ou e-mail.")}</p>
          )}
        </QuadroDaTela>
      </div>

      <BuscarEEscolher
        aberto={janela === "empresa"}
        onAbertoChange={(a) => !a && fechar()}
        titulo={t("Adicionar a uma empresa")}
        endpoint="/api/v1/companies"
        mapear={opcaoDeEmpresa}
        ocultar={data.companies.flatMap((l) => l.companies?.id ?? [])}
        placeholder={t("Buscar empresa por nome ou CNPJ")}
        rotuloConfirmar={t("Adicionar")}
        onConfirmar={(e) =>
          mandar("/api/v1/company-people", "POST", { company_id: e.id, person_id: id, ...corpoDoVinculo(vinculo) })
        }
      >
        <CamposDoVinculo valor={vinculo} onChange={setVinculo} />
      </BuscarEEscolher>

      <BuscarEEscolher
        aberto={janela === "contato"}
        onAbertoChange={(a) => !a && fechar()}
        titulo={t("Vincular contato")}
        endpoint="/api/v1/contacts"
        mapear={opcaoDeContato}
        ocultar={contacts.map((c) => c.id)}
        placeholder={t("Buscar contato por nome ou telefone")}
        rotuloConfirmar={t("Vincular")}
        onConfirmar={(c) => mandar(`/api/v1/contacts/${c.id}/person`, "PATCH", { person_id: id })}
        criarNovo={{
          rotulo: t("Criar contato"),
          acao: abrirNovoContato,
          aceita: (texto) => telefoneOuEmail(texto) !== null,
        }}
      />

      <NovoContato
        key={novoContato ? `novo|${novoContato.telefone}|${novoContato.email}` : "fechado"}
        inicial={novoContato}
        personId={id}
        nome={person.full_name}
        onFechar={() => setNovoContato(null)}
        onCriado={() => void load()}
      />

      <EditarVinculo
        key={emEdicao?.id ?? "vinculo-fechado"}
        vinculo={emEdicao}
        onFechar={() => setEmEdicao(null)}
        onSalvo={() => void load()}
      />

      {janela === "editar" ? (
        <EditarPessoa
          pessoa={person}
          principal={
            primeiro
              ? {
                  id: primeiro.id,
                  empresa: empresaPrincipal ?? t("Empresa sem nome"),
                  vinculo: { job_title: primeiro.job_title ?? "", papel: papelNaCompra(primeiro) },
                }
              : null
          }
          aoFechar={fechar}
          aoSalvar={() => void load()}
        />
      ) : null}
    </div>
  );
}

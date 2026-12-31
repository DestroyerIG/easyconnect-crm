"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { AcessosMcpDoContato } from "@/components/contacts/AcessosMcpDoContato";
import { AnonymizeDialog } from "@/components/contacts/AnonymizeDialog";
import { BotaoMarcarSemInteresse } from "@/components/contacts/BotaoMarcarSemInteresse";
import { CartaoDaCarteira } from "@/components/contacts/CartaoDaCarteira";
import { ConversarDaFicha } from "@/components/contacts/ConversarDaFicha";
import { DiagnosticoDoContato } from "@/components/contacts/DiagnosticoDoContato";
import { EditContactDialog } from "@/components/contacts/EditContactDialog";
import { ExcluirContato } from "@/components/contacts/ExcluirContato";
import { JuntarComOutraFicha } from "@/components/contacts/JuntarComOutraFicha";
import { PropostasDeDado } from "@/components/contacts/PropostasDeDado";
import { RoteirosDoContato } from "@/components/contacts/RoteirosDoContato";
import { EmpresaDaProspeccao } from "@/components/crm-b2b/EmpresaDaProspeccao";
import { PessoaDoContato } from "@/components/crm-b2b/PessoaDoContato";
import { FinanceiroDoVinculo } from "@/components/financeiro/FinanceiroDoVinculo";
import { FichasDoModulo } from "@/components/modulos/FichasDoModulo";
import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { DialButton } from "@/components/voice/DialButton";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useMarkAlwaysHumanContact, useUnmarkAlwaysHumanContact } from "@/hooks/contacts/useAlwaysHumanContact";
import { useContact } from "@/hooks/contacts/useContact";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { useHierarquiaDoAnuncio } from "@/hooks/contacts/useHierarquiaDoAnuncio";
import { useMarkPersonalContact, useUnmarkPersonalContact } from "@/hooks/contacts/usePersonalContact";
import { useDesfazerSemInteresse } from "@/hooks/contacts/useSemInteresse";
import { useUnblockContact } from "@/hooks/contacts/useUnblockContact";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { useDefaultPipeline } from "@/hooks/pipelines/useDefaultPipeline";
import { roleAtLeast } from "@/lib/auth/types";
import { podeEditarDiagnostico } from "@/lib/contacts/diagnostico-do-contato";
import { canonicalTagsDoFunil } from "@/lib/contacts/etiquetas";
import { nomeDoContato, rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { camposDoFunil, camposPorEscopo } from "@/lib/leads/campos-do-funil";
import { origemDoContato } from "@/lib/leads/origem-do-contato";
import { perfilDoPais } from "@/lib/legal/perfil-do-pais";
import { recusaRegistrada } from "@/lib/lgpd/recusa-registrada";
import { lerRecusaSemInteresse } from "@/lib/lgpd/sem-interesse";
import { MOEDA_PADRAO } from "@/lib/money";
import type { Contact } from "@/lib/types/contacts";
import { DotsThree } from "@/lib/ui/icons";

import { type AbaDaFicha } from "./abas";
import { DadosDaFicha } from "./DadosDaFicha";
import { EtiquetasDaFicha } from "./EtiquetasDaFicha";
import { LinksDaFicha } from "./LinksDaFicha";
import { NegociosDaFicha } from "./NegociosDaFicha";
import { ResumoDaFicha } from "./ResumoDaFicha";

interface Props {
  contactId: string;
  abaInicial?: AbaDaFicha;
  /** Painéis de módulo de dados que declaram referência a contato. Resolvido no servidor. */
  paineisDeModulo?: { modulo: string; objeto: string }[];
  /** Módulo opcional `mcp_por_agente` ligado. Ausente = desligado. */
  acessosMcp?: boolean;
  /** Módulo opcional `crm_b2b` ligado. Ausente = desligado. */
  b2b?: boolean;
}

type Janela =
  | "editar"
  | "juntar"
  | "excluir"
  | "apagar-dados"
  | "desbloquear"
  | "pessoal"
  | "so-pessoas"
  | "sem-interesse"
  | "desfazer-recusa";

export function ContactDetailClient(props: Props) {
  const t = useT();
  const q = useContact(props.contactId);
  if (q.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-16 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <QuadroDaTela>
        <p className="mb-3 text-error-fg">{t("Não consegui abrir este contato.")}</p>
        <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
          {t("Tentar de novo")}
        </Button>
      </QuadroDaTela>
    );
  }
  return <Ficha {...props} contact={q.data.data} reler={() => void q.refetch()} />;
}

function Ficha({
  contact,
  reler,
  abaInicial = "resumo",
  paineisDeModulo = [],
  acessosMcp = false,
  b2b = false,
}: Props & { contact: Contact; reler: () => void }) {
  const t = useT();
  const escrever = useDataEscrita();
  const router = useRouter();
  const { user, activeOrg } = useAuth();
  const contactId = contact.id;
  const [aba, setAba] = useState<AbaDaFicha>(abaInicial);
  const [janela, setJanela] = useState<Janela | null>(null);
  const fechar = () => setJanela(null);

  // As definições dos campos ficam no funil; só o valor mora no contato.
  const funil = useDefaultPipeline(Boolean(activeOrg));
  const settings = funil.data?.pipeline.settings ?? null;
  const camposDoContato = camposPorEscopo(camposDoFunil(settings), "contato");
  const canonicalTags = canonicalTagsDoFunil(settings);
  const vocabulario = useContactTagVocabulary(activeOrg?.orgId ?? null);

  const desbloquear = useUnblockContact(contactId);
  const marcarPessoal = useMarkPersonalContact(contactId);
  const desmarcarPessoal = useUnmarkPersonalContact(contactId);
  const marcarSoPessoas = useMarkAlwaysHumanContact(contactId);
  const desmarcarSoPessoas = useUnmarkAlwaysHumanContact(contactId);
  const desfazerSemInteresse = useDesfazerSemInteresse(contactId);

  // O nome da campanha só é pedido quando há anúncio e ainda não há nome: perguntar
  // à plataforma o que já está gravado gastaria cota à toa.
  const metadata = (contact.source_metadata ?? {}) as Record<string, unknown>;
  const origemGoogle = (metadata.ad_platform ?? contact.source) === "google_ads";
  const temAnuncio = typeof metadata.ad_id === "string" && metadata.ad_id.trim() !== "";
  const hierarquia = useHierarquiaDoAnuncio(
    contactId,
    !origemGoogle && temAnuncio && typeof metadata.campaign_name !== "string",
  );
  const origem = origemDoContato(
    !origemGoogle && hierarquia.data ? { ...metadata, ...hierarquia.data } : contact.source_metadata,
    contact.source,
  );

  // Quem pode o quê. O servidor confere tudo de novo; aqui a tela só não oferece o
  // que ele recusaria.
  const soLeitura = user.support?.access_mode === "support_readonly";
  const daPlataforma = user.is_platform_admin && !user.support;
  const papel = (minimo: "agent" | "manager" | "admin") => roleAtLeast(activeOrg?.role, minimo);
  const alteravel = !contact.is_anonymized && !soLeitura;
  const ehAdmin = daPlataforma || papel("admin");
  const podeAtender = alteravel && papel("agent");
  // Marcar como pessoal é decisão da operação (gestor); desbloquear reabre um canal
  // que a pessoa fechou, então é só de administrador.
  const podeDecidir = alteravel && (daPlataforma || papel("manager"));

  const nome = rotuloParaAEquipe(contact, t);
  const recusa = lerRecusaSemInteresse(contact.consent);
  const recusouOfertas = recusaRegistrada(contact.consent, "marketing");
  // Com "Clientes pela agenda" desligada a data está congelada: não se mostra.
  const clienteDesde = activeOrg?.cliente_pela_agenda === true ? contact.first_service_at : null;

  const lugar = [contact.district, contact.city].filter(Boolean).join(", ");
  const frase = contact.is_anonymized
    ? contact.anonymized_at
      ? t("Os dados pessoais foram apagados em {data}.").replace("{data}", escrever(contact.anonymized_at))
      : t("Os dados pessoais foram apagados.")
    : contact.is_blocked
      ? contact.blocked_at
        ? t("Pediu para não receber mais mensagens em {data}.").replace("{data}", escrever(contact.blocked_at))
        : t("Pediu para não receber mais mensagens.")
      : [
          clienteDesde
            ? t("Cliente desde {data}").replace("{data}", escrever(clienteDesde))
            : t("Contato desde {data}").replace("{data}", escrever(contact.created_at)),
          lugar,
        ]
          .filter(Boolean)
          .join(", ");

  const selos = [
    contact.is_personal && t("Pessoal"),
    contact.contact_type === "fornecedor" && t("Fornecedor"),
    contact.ai_opt_out && t("Só pessoas atendem"),
    recusa && t("Sem interesse em ofertas"),
    contact.is_anonymized && t("Dados apagados"),
  ].filter((s): s is string => Boolean(s));

  function trocarDeAba(nova: AbaDaFicha) {
    setAba(nova);
    const url = new URL(window.location.href);
    if (nova === "resumo") url.searchParams.delete("aba");
    else url.searchParams.set("aba", nova);
    window.history.replaceState(null, "", url);
  }

  const grupo = "px-3 pt-2.5 pb-1 font-display text-sm font-semibold text-text-muted";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
      <TopoDaTela
        titulo={nome}
        voltar={{ href: "/app/contacts", nome: t("Contatos") }}
        frase={
          <>
            <span data-testid="ficha-subtitulo">{frase}</span>
            {selos.length > 0 && (
              <span className="mt-2 flex flex-wrap gap-1.5">
                {selos.map((s) => (
                  <Selo key={s}>{s}</Selo>
                ))}
              </span>
            )}
          </>
        }
      >
        {alteravel && (
          <>
            {podeAtender && (
              <Button variant="outline" onClick={() => setJanela("editar")}>
                {t("Editar")}
              </Button>
            )}
            <ConversarDaFicha
              contactId={contactId}
              telefone={contact.phone_number ?? null}
              conversaId={contact.conversa?.id ?? null}
              naoLidas={contact.conversa?.unread ?? 0}
              previa={contact.conversa?.preview ?? null}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  data-so-icone
                  className={BOTAO_MAIS}
                  aria-label={t("Mais ações do contato")}
                  data-testid="ficha-mais-acoes"
                >
                  <DotsThree size={22} weight="bold" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[250px]">
                <DropdownMenuLabel className={grupo}>{t("Contato")}</DropdownMenuLabel>
                <DialButton contactId={contactId} hasPhone={!!contact.phone_number} comoItemDeMenu />
                {papel("manager") && (
                  <DropdownMenuItem data-testid="juntar-com-outra-ficha" onSelect={() => setJanela("juntar")}>
                    {t("Juntar com outra ficha")}
                  </DropdownMenuItem>
                )}
                {podeAtender && (
                  <DropdownMenuItem
                    data-testid="salvar-na-agenda-do-celular"
                    onSelect={() => {
                      window.location.href = `/api/v1/contacts/${contactId}/para-a-agenda-do-celular`;
                    }}
                  >
                    {t("Salvar na agenda do celular")}
                  </DropdownMenuItem>
                )}
                {(podeDecidir || (podeAtender && !recusouOfertas)) && (
                  <DropdownMenuLabel className={grupo}>{t("Como atender")}</DropdownMenuLabel>
                )}
                {podeDecidir &&
                  (contact.ai_opt_out ? (
                    <DropdownMenuItem
                      data-testid="desmarcar-sempre-humano"
                      disabled={desmarcarSoPessoas.isPending}
                      onSelect={() => desmarcarSoPessoas.mutate()}
                    >
                      {t("Deixar a IA atender")}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem data-testid="marcar-sempre-humano" onSelect={() => setJanela("so-pessoas")}>
                      {t("Só pessoas atendem")}
                    </DropdownMenuItem>
                  ))}
                {podeAtender && !recusouOfertas && (
                  <DropdownMenuItem data-testid="marcar-sem-interesse" onSelect={() => setJanela("sem-interesse")}>
                    {t("Sem interesse em ofertas")}
                  </DropdownMenuItem>
                )}
                {podeDecidir &&
                  (contact.is_personal ? (
                    <DropdownMenuItem
                      data-testid="desmarcar-pessoal"
                      disabled={desmarcarPessoal.isPending}
                      onSelect={() => desmarcarPessoal.mutate()}
                    >
                      {t("Não é mais pessoal")}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem data-testid="marcar-pessoal" onSelect={() => setJanela("pessoal")}>
                      {t("Marcar como pessoal")}
                    </DropdownMenuItem>
                  ))}
                {contact.is_blocked && ehAdmin && (
                  <DropdownMenuItem onSelect={() => setJanela("desbloquear")}>{t("Desbloquear")}</DropdownMenuItem>
                )}
                {(ehAdmin || podeAtender) && (
                  <DropdownMenuLabel className={grupo}>{t("Cuidado")}</DropdownMenuLabel>
                )}
                {ehAdmin && (
                  <DropdownMenuItem
                    className="text-error-fg focus:text-error-fg"
                    onSelect={() => setJanela("apagar-dados")}
                  >
                    {t("Apagar dados pessoais")}
                  </DropdownMenuItem>
                )}
                {podeAtender && (
                  <DropdownMenuItem
                    className="text-error-fg focus:text-error-fg"
                    data-testid="ficha-excluir"
                    onSelect={() => setJanela("excluir")}
                  >
                    {t("Excluir contato")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </TopoDaTela>

      {contact.is_blocked && !contact.is_anonymized && (
        <div className="grid justify-items-start gap-3.5" data-testid="ficha-bloqueada">
          <div className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-[2px_14px_2px_14px] border-l-[5px] border-espera bg-[#fff2ee] px-4 py-3 shadow-sm dark:bg-[#3a1c2c]">
            <strong className="font-display text-lg font-semibold">{t("Mensagens bloqueadas")}</strong>
            <span className="text-[#a3240d] dark:text-[#ffb09e]">
              {t("Nenhuma campanha, retomada ou resposta da IA sai para este contato.")}
            </span>
          </div>
          {ehAdmin && !soLeitura && (
            <Button variant="outline" disabled={desbloquear.isPending} onClick={() => setJanela("desbloquear")}>
              {t("Desbloquear")}
            </Button>
          )}
        </div>
      )}

      <AbasDaTela
        rotulo={t("Partes da ficha")}
        atual={aba}
        aoMudar={trocarDeAba}
        abas={[
          { id: "resumo", nome: t("Resumo") },
          { id: "dados", nome: t("Dados") },
          { id: "negocios", nome: t("Negócios e compras") },
          { id: "empresa", nome: t("Sobre a empresa") },
        ]}
      />

      {aba === "resumo" && (
        <ResumoDaFicha
          contato={contact}
          ehCliente={Boolean(clienteDesde)}
          ehAdmin={ehAdmin}
          aoApagarDados={ehAdmin && alteravel ? () => setJanela("apagar-dados") : undefined}
          acimaDoHistorico={
            alteravel ? <PropostasDeDado contactId={contactId} podeDecidir={papel("agent")} aoDecidir={reler} /> : null
          }
          recusa={
            ehAdmin && recusa ? (
              <div data-testid="recusa-de-ofertas" className="grid justify-items-start gap-1">
                <p className="text-text-muted">
                  {(recusa.declinedAt
                    ? recusa.origem === "conversa_de_prospeccao"
                      ? t("Disse na conversa da prospecção, em {data}, que não tem interesse em ofertas.")
                      : t("A equipe marcou em {data} que não tem interesse em ofertas.")
                    : recusa.origem === "conversa_de_prospeccao"
                      ? t("Disse na conversa da prospecção que não tem interesse em ofertas.")
                      : t("A equipe marcou que não tem interesse em ofertas.")
                  ).replace("{data}", recusa.declinedAt ? escrever(recusa.declinedAt) : "")}
                </p>
                {alteravel && (
                  <button
                    type="button"
                    data-testid="desfazer-sem-interesse"
                    disabled={desfazerSemInteresse.isPending}
                    className="min-h-9 rounded-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
                    onClick={() => setJanela("desfazer-recusa")}
                  >
                    {t("Voltar a aceitar ofertas")}
                  </button>
                )}
              </div>
            ) : null
          }
          aoLado={
            <>
              {papel("agent") && <CartaoDaCarteira contactId={contactId} doKit />}
              {paineisDeModulo.map((painel) => (
                <FichasDoModulo
                  key={`${painel.modulo}:${painel.objeto}`}
                  modulo={painel.modulo}
                  objeto={painel.objeto}
                  contatoId={contactId}
                />
              ))}
              {ehAdmin && acessosMcp && <AcessosMcpDoContato contactId={contactId} />}
            </>
          }
        />
      )}

      {aba === "dados" && (
        <DadosDaFicha
          contato={contact}
          campos={camposDoContato}
          moeda={activeOrg?.currency ?? MOEDA_PADRAO}
          perfil={perfilDoPais(activeOrg?.country)}
          origem={origem}
          podeEditar={podeAtender}
          podeVerDocumento={papel("manager")}
          aoMudarFoto={reler}
          links={<LinksDaFicha contato={contact} podeEditar={podeEditarDiagnostico(contact, user, activeOrg?.role)} />}
          etiquetas={
            <EtiquetasDaFicha
              contactId={contactId}
              tags={contact.tags}
              podeEditar={podeAtender}
              vocabulario={vocabulario.data}
              canonicalTags={canonicalTags}
            />
          }
        >
          <RoteirosDoContato contactId={contactId} />
        </DadosDaFicha>
      )}

      {aba === "negocios" && (
        <NegociosDaFicha contactId={contactId} funil={funil.data} podeCriar={podeAtender}>
          <FinanceiroDoVinculo
            org={activeOrg}
            vinculo={{ contact_id: contactId }}
            ocultarVazio
            moldura={(conteudo) => (
              <QuadroDaTela titulo={t("Financeiro")} data-testid="financeiro-da-ficha">
                {conteudo}
              </QuadroDaTela>
            )}
          />
        </NegociosDaFicha>
      )}

      {aba === "empresa" && (
        <div className="grid gap-4 md:gap-5">
          <DiagnosticoDoContato
            key={contact.updated_at}
            contato={contact}
            usuarioId={user.id}
            podeEditar={podeEditarDiagnostico(contact, user, activeOrg?.role)}
          />
          {b2b && !contact.is_anonymized && (
            <div className="grid items-start gap-3.5 md:gap-5 lg:grid-cols-2">
              <EmpresaDaProspeccao contactId={contactId} podeCriar={daPlataforma || papel("agent")} />
              <PessoaDoContato
                contactId={contactId}
                podeEditar={daPlataforma || papel("agent")}
                podeCriarPessoa={daPlataforma || papel("agent")}
                nomeSugerido={nomeDoContato(contact) ?? ""}
              />
            </div>
          )}
        </div>
      )}

      <EditContactDialog
        contact={contact}
        open={janela === "editar"}
        onOpenChange={(v) => setJanela(v ? "editar" : null)}
        customFieldDefs={camposDoContato}
        funilDosCampos={funil.data?.pipeline ?? null}
        vocabulario={vocabulario.data}
        canonicalTags={canonicalTags}
      />
      <AnonymizeDialog
        contactId={contactId}
        nome={nome}
        open={janela === "apagar-dados"}
        onOpenChange={(v) => setJanela(v ? "apagar-dados" : null)}
      />
      {papel("manager") && (
        <JuntarComOutraFicha
          contatoAtual={contact}
          open={janela === "juntar"}
          onOpenChange={(v) => setJanela(v ? "juntar" : null)}
        />
      )}
      <ExcluirContato
        contato={janela === "excluir" ? contact : null}
        aoFechar={fechar}
        aoExcluir={() => router.push("/app/contacts")}
      />
      <BotaoMarcarSemInteresse
        contactId={contactId}
        aberto={janela === "sem-interesse"}
        onAbertoChange={(v) => !v && fechar()}
      />
      <Confirmar
        aberto={janela === "desbloquear"}
        aoFechar={fechar}
        titulo={t("Desbloquear {nome}?").replace("{nome}", nome)}
        frase={t("A pessoa pediu para não receber mais mensagens.")}
        acao={t("Desbloquear")}
        aoConfirmar={() => desbloquear.mutate()}
      >
        {t(
          "Desbloqueie só se ela mudou de ideia. Campanhas, retomadas e a IA voltam a falar com ela, e a mudança fica registrada em seu nome.",
        )}
      </Confirmar>
      <Confirmar
        aberto={janela === "pessoal"}
        aoFechar={fechar}
        titulo={t("Marcar como pessoal?")}
        frase={t("O contato sai do atendimento.")}
        acao={t("Marcar como pessoal")}
        aoConfirmar={() => marcarPessoal.mutate()}
      >
        <span className="block">
          {t("As conversas são fechadas, e a IA, as campanhas e as retomadas param.")}
        </span>
        <span className="mt-2 block">
          {t("O histórico volta se você desmarcar. O que foi cancelado não volta.")}
        </span>
      </Confirmar>
      <Confirmar
        aberto={janela === "so-pessoas"}
        aoFechar={fechar}
        titulo={t("Só pessoas atendem {nome}?").replace("{nome}", nome)}
        frase={t("A IA nunca mais responde a este contato, em nenhum número.")}
        acao={t("Só pessoas atendem")}
        aoConfirmar={() => marcarSoPessoas.mutate()}
      >
        {t("A conversa atual continua com a equipe. Para mudar depois, volte aqui na ficha.")}
      </Confirmar>
      <Confirmar
        aberto={janela === "desfazer-recusa"}
        aoFechar={fechar}
        titulo={t("Voltar a aceitar ofertas?")}
        frase={t("O contato pode entrar de novo em campanhas e na prospecção.")}
        acao={t("Voltar a aceitar")}
        aoConfirmar={() => desfazerSemInteresse.mutate()}
      >
        {t(
          "O que a recusa encerrou não volta: os negócios continuam em Perdido e a retomada não recomeça. A mudança fica registrada em seu nome.",
        )}
      </Confirmar>
    </div>
  );
}

function Confirmar({
  aberto,
  aoFechar,
  titulo,
  frase,
  acao,
  aoConfirmar,
  children,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  frase: string;
  acao: string;
  aoConfirmar: () => void;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <AlertDialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{frase}</AlertDialogDescription>
        </AlertDialogHeader>
        <div>{children}</div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
          <AlertDialogAction onClick={aoConfirmar}>{acao}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

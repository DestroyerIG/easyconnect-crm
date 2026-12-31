"use client";

/**
 * Com quem o negócio é feito: o contato principal, os links dele e as outras pessoas.
 * Telefone e e-mail são leitura (a regra deles mora na ficha do contato); os links e as
 * pessoas relacionadas se editam aqui. O vínculo é do NEGÓCIO: um contato que não carrega
 * é justamente quando ele precisa poder ser desfeito.
 */
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import type { ContatoRelacionado } from "@/app/api/v1/leads/[id]/contatos-relacionados/route";
import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { FormularioDeLinks } from "@/components/contacts/FormularioDeLinks";
import { NewContactDialog } from "@/components/contacts/NewContactDialog";
import { Campo, CAMPO, MaisOpcoes } from "@/components/tela/Campo";
import { MaisDaLinha } from "@/components/tela/MaisDaLinha";
import { LinhaDaLista } from "@/components/tela/QuadroDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useContact } from "@/hooks/contacts/useContact";
import { useT } from "@/hooks/i18n/useT";
import { chaveDoQuadro } from "@/hooks/kanban/useBoard";
import { useEditLead } from "@/hooks/kanban/useUpdateLead";
import { chaveDosContatosRelacionados, useContatosRelacionados } from "@/hooks/leads/useContatosRelacionados";
import {
  useAdicionarParticipante,
  useAdicionarPeloTelefone,
  useRemoverParticipante,
} from "@/hooks/leads/useParticipantesDoNegocio";
import { useTiposDeLink } from "@/hooks/leads/useTiposDeLink";
import { ApiError } from "@/lib/api/types";
import { nomeDoContato } from "@/lib/contacts/rotulo-do-contato";
import { dadosDoCardParaContato } from "@/lib/leads/dados-do-card-para-contato";
import type { Lead } from "@/lib/types/leads";

import { BuscaDeContatos } from "./SeletorDeContato";
import { TrocarContatoDoNegocio } from "./TrocarContatoDoNegocio";

interface Props {
  contactId: string | null;
  pipelineId: string;
  /** Sem ele não há onde gravar: fica só a leitura. */
  leadId?: string | null;
  lead?: Lead;
  podeCriarContato?: boolean;
}

export function ContatoDoNegocio({ contactId, pipelineId, leadId, lead, podeCriarContato = false }: Props) {
  const t = useT();
  const qc = useQueryClient();
  const [janela, setJanela] = useState<"criar" | "trocar" | null>(null);
  // Mostra a troca na hora; quando a página relê o negócio, volta a valer o que ela trouxe.
  const [escolha, setEscolha] = useState<{ sobre: string | null; id: string | null } | null>(null);
  const efetivo = escolha && escolha.sobre === contactId ? escolha.id : contactId;

  function vincular(id: string | null) {
    setEscolha({ sobre: contactId, id });
    if (leadId) void qc.invalidateQueries({ queryKey: chaveDosContatosRelacionados(leadId) });
  }

  return (
    <div className="grid gap-5">
      {efetivo ? (
        <ContatoVinculado
          contactId={efetivo}
          pipelineId={pipelineId}
          leadId={leadId ?? null}
          aoTrocar={() => setJanela("trocar")}
          aoTirar={() => vincular(null)}
        />
      ) : (
        <div data-testid="negocio-sem-contato">
          <p className="text-text-muted">{t("Este negócio ainda não tem contato.")}</p>
          {leadId && (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <Button type="button" size="sm" data-testid="vincular-contato" onClick={() => setJanela("trocar")}>
                {t("Escolher contato")}
              </Button>
              {lead && leadId === lead.id && podeCriarContato && (
                <Button type="button" size="sm" variant="outline" onClick={() => setJanela("criar")}>
                  {t("Criar contato")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <PessoasRelacionadas leadId={leadId ?? null} />

      {janela === "trocar" && leadId && (
        <TrocarContatoDoNegocio
          aberto
          aoFechar={() => setJanela(null)}
          leadId={leadId}
          contactId={efetivo}
          pipelineId={pipelineId}
          aoTrocar={vincular}
        />
      )}
      {janela === "criar" && lead && (
        <NewContactDialog
          open
          onOpenChange={() => setJanela(null)}
          leadId={lead.id}
          nomeInicial={lead.title}
          dadosIniciais={dadosDoCardParaContato(lead)}
          referenciaDoCard={lead.description}
          permitirIniciarConversa={false}
          onCriado={(c) => {
            vincular(c.id);
            void qc.invalidateQueries({ queryKey: chaveDoQuadro(pipelineId) });
          }}
        />
      )}
    </div>
  );
}

function ContatoVinculado({
  contactId,
  pipelineId,
  leadId,
  aoTrocar,
  aoTirar,
}: {
  contactId: string;
  pipelineId: string;
  leadId: string | null;
  aoTrocar: () => void;
  aoTirar: () => void;
}) {
  const t = useT();
  const { data, isLoading, isError } = useContact(contactId);
  const tiposDeLink = useTiposDeLink();
  const editar = useEditLead(pipelineId);
  const [erro, setErro] = useState<string | null>(null);
  const contato = data?.data;
  const nome = contato ? (nomeDoContato(contato) ?? t("Sem nome")) : "";
  const digitos = (contato?.phone_number ?? "").replace(/\D/g, "");
  const cidade = contato ? [contato.city, contato.district].filter(Boolean).join(", ") : "";
  const link =
    "inline-flex min-h-9 items-center font-semibold text-cta-forte underline-offset-4 hover:underline max-md:min-h-11";

  async function tirar() {
    if (!leadId) return;
    setErro(null);
    try {
      await editar.mutateAsync({ leadId, patch: { contact_id: null } });
      toast.success(t("Contato tirado do negócio."));
      aoTirar();
    } catch (err) {
      setErro(err instanceof ApiError ? t(err.message) : t("Não consegui tirar o contato. Tente de novo."));
    }
  }

  return (
    <div data-testid="contato-do-negocio">
      <div className="flex min-h-[60px] items-center gap-3">
        {contato && <FotoDoContato contato={contato} nome={nome} />}
        <div className="min-w-0 flex-1">
          <b className="block font-semibold wrap-anywhere">
            {isLoading ? t("Carregando…") : isError || !contato ? t("Não consegui carregar o contato.") : nome}
          </b>
          {contato && (
            <span className="block text-sm text-text-muted wrap-anywhere">
              {[contato.phone_number, contato.email, cidade].filter(Boolean).join(", ")}
            </span>
          )}
        </div>
        {leadId && (
          <>
            <Button type="button" size="sm" variant="outline" data-testid="trocar-contato" onClick={aoTrocar}>
              {t("Trocar")}
            </Button>
            <MaisDaLinha
              rotulo={t("Mais ações do contato")}
              itens={[{ nome: t("Tirar do negócio"), perigo: true, aoEscolher: () => void tirar() }]}
            />
          </>
        )}
      </div>
      {erro && (
        <p role="alert" data-testid="erro-ao-vincular" className="text-sm text-error-fg">
          {erro}
        </p>
      )}
      {contato && (
        <>
          <div className="flex flex-wrap gap-x-5">
            <Link href={`/app/contacts/${contato.id}`} className={link}>
              {t("Ver a ficha completa")}
            </Link>
            {digitos && (
              <a href={`https://wa.me/${digitos}`} target="_blank" rel="noopener noreferrer" className={link}>
                {t("Abrir no WhatsApp")}
              </a>
            )}
          </div>
          <MaisOpcoes nome={t("Site e redes sociais")}>
            {/* `key`: relido depois de salvar, o formulário recomeça com o valor do servidor. */}
            <FormularioDeLinks
              key={contato.updated_at}
              contato={contato}
              pipelineId={pipelineId}
              tiposPermitidos={tiposDeLink}
            />
          </MaisOpcoes>
        </>
      )}
    </div>
  );
}

/** As outras pessoas do negócio: quem paga, quem viaja, o comprador, o fixo da loja. */
function PessoasRelacionadas({ leadId }: { leadId: string | null }) {
  const t = useT();
  const { data, isLoading, isError } = useContatosRelacionados(leadId);
  const [janela, setJanela] = useState<"telefone" | "contato" | null>(null);
  if (!leadId || isLoading) return null;
  if (isError) return <p className="text-error-fg">{t("Não consegui carregar as pessoas relacionadas.")}</p>;
  const pessoas = data?.data ?? [];
  return (
    <div className="border-t border-border pt-4" data-testid="pessoas-relacionadas">
      <h3 className="font-semibold">{t("Pessoas relacionadas")}</h3>
      {pessoas.length === 0 ? (
        <p className="text-sm text-text-muted">{t("Quem mais participa deste negócio, como quem paga ou quem decide.")}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {pessoas.map((p) => (
            <PessoaDoNegocio key={p.contact_id} leadId={leadId} pessoa={p} />
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2.5">
        <Button type="button" size="sm" variant="outline" data-testid="adicionar-participante" onClick={() => setJanela("contato")}>
          {t("Adicionar pessoa")}
        </Button>
        <Button type="button" size="sm" variant="outline" data-testid="adicionar-pelo-telefone" onClick={() => setJanela("telefone")}>
          {t("Adicionar pelo telefone")}
        </Button>
      </div>
      {janela === "telefone" && <PeloTelefone leadId={leadId} aoFechar={() => setJanela(null)} />}
      {janela === "contato" && <PelaBusca leadId={leadId} aoFechar={() => setJanela(null)} />}
    </div>
  );
}

function PessoaDoNegocio({ leadId, pessoa }: { leadId: string; pessoa: ContatoRelacionado }) {
  const t = useT();
  // Um por linha: remover uma pessoa não trava as outras.
  const remover = useRemoverParticipante(leadId);
  const nome = pessoa.nome ?? pessoa.telefone ?? t("Sem nome");
  return (
    <LinhaDaLista
      titulo={nome}
      detalhe={[pessoa.papel, pessoa.anonimizado ? t("Dados apagados") : pessoa.nome ? pessoa.telefone : null]
        .filter(Boolean)
        .join(", ")}
    >
      {pessoa.conversa_id && (
        <Link
          href={`/app/inbox?id=${pessoa.conversa_id}`}
          aria-label={t("Abrir conversa com {nome}").replace("{nome}", () => nome)}
          className="inline-flex min-h-9 items-center font-semibold text-cta-forte underline-offset-4 hover:underline max-md:min-h-11"
        >
          {t("Conversa")}
        </Link>
      )}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={remover.isPending}
        aria-label={t("Remover {nome}").replace("{nome}", () => nome)}
        onClick={() => remover.mutate(pessoa.contact_id, { onSuccess: () => toast.success(t("Pessoa removida do negócio.")) })}
      >
        {t("Remover")}
      </Button>
    </LinhaDaLista>
  );
}

function CampoDoPapel({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  const t = useT();
  return (
    <Campo nome={t("Papel no negócio")} para="papel-no-negocio" opcional>
      <input
        id="papel-no-negocio"
        value={valor}
        maxLength={40}
        placeholder={t("Ex.: quem paga, quem decide")}
        onChange={(e) => aoMudar(e.target.value)}
        className={CAMPO}
      />
    </Campo>
  );
}

/** Cada número é um contato com a própria conversa: ligado, a mensagem dele cai neste negócio. */
function PeloTelefone({ leadId, aoFechar }: { leadId: string; aoFechar: () => void }) {
  const t = useT();
  const [telefone, setTelefone] = useState("");
  const [nome, setNome] = useState("");
  const [papel, setPapel] = useState("");
  const ligar = useAdicionarPeloTelefone(leadId);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!telefone.trim()) return;
    try {
      const r = await ligar.mutateAsync({ telefone: telefone.trim(), nome: nome.trim() || null, papel: papel.trim() || null });
      toast.success(r.jaExistia ? t("Este número já era de um contato, e ele entrou no negócio.") : t("Pessoa adicionada ao negócio."));
      aoFechar();
    } catch {
      // o hook já mostra o motivo que a rota deu.
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Adicionar pelo telefone")}</DialogTitle>
          <DialogDescription>{t("As mensagens e ligações deste número passam a aparecer neste negócio.")}</DialogDescription>
        </DialogHeader>
        <form id="pessoa-pelo-telefone" onSubmit={salvar} className="grid gap-4" data-testid="formulario-do-telefone">
          <Campo nome={t("Telefone")} para="telefone-da-pessoa">
            <input
              id="telefone-da-pessoa"
              type="tel"
              inputMode="tel"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
              className={CAMPO}
            />
          </Campo>
          <Campo nome={t("Nome")} para="nome-da-pessoa" opcional>
            <input id="nome-da-pessoa" value={nome} onChange={(e) => setNome(e.target.value)} className={CAMPO} />
          </Campo>
          <CampoDoPapel valor={papel} aoMudar={setPapel} />
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
          <Button type="submit" form="pessoa-pelo-telefone" disabled={ligar.isPending || !telefone.trim()}>
            {ligar.isPending ? t("Salvando…") : t("Adicionar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** O papel vem antes da pessoa: tocar no nome já adiciona. */
function PelaBusca({ leadId, aoFechar }: { leadId: string; aoFechar: () => void }) {
  const t = useT();
  const [papel, setPapel] = useState("");
  const adicionar = useAdicionarParticipante(leadId);
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent data-testid="formulario-de-participante">
        <DialogHeader>
          <DialogTitle>{t("Adicionar pessoa")}</DialogTitle>
          <DialogDescription>{t("Toque no contato para ele entrar no negócio.")}</DialogDescription>
        </DialogHeader>
        <CampoDoPapel valor={papel} aoMudar={setPapel} />
        <BuscaDeContatos
          id="busca-de-participante"
          rotulo={t("Buscar contato")}
          sempreAberta
          ocupado={adicionar.isPending}
          onEscolher={(contato) =>
            adicionar.mutate(
              { contact_id: contato.id, papel: papel.trim() || null },
              {
                onSuccess: () => {
                  toast.success(t("Pessoa adicionada ao negócio."));
                  aoFechar();
                },
              },
            )
          }
        />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

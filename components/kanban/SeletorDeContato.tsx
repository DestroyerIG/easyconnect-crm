"use client";

import { useEffect, useState } from "react";

import { NewContactDialog } from "@/components/contacts/NewContactDialog";
import { CAMPO, Campo, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { Selo } from "@/components/tela/Selo";
import { Button } from "@/components/ui/button";
import { useContactList } from "@/hooks/contacts/useContactList";
import { useT } from "@/hooks/i18n/useT";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import type { Contact } from "@/lib/types/contacts";

import { FotoDoContato } from "./FotoDoContato";

/**
 * Escolher a PESSOA antes de abrir o negócio.
 *
 * Nada aqui é novo: a busca é o `GET /api/v1/contacts?search=`, que já casa
 * variações de telefone (`phoneLookupVariants`), e criar um contato é o
 * `NewContactDialog`, que já nasceu para ser aberto no meio de outro fluxo
 * (props `nomeInicial` e `onCriado`). O que faltava era o lugar de usar os dois.
 */

/** Quantos resultados cabem sem a lista virar rolagem dentro do diálogo. */
const RESULTADOS_NA_TELA = 8;

/** A busca e a lista de pessoas; tocar em alguém já escolhe. */
export function BuscaDeContatos({
  id,
  rotulo,
  semId,
  sempreAberta = false,
  permiteCriar = false,
  ocupado,
  testId,
  onEscolher,
}: {
  id: string;
  rotulo: string;
  /** Quem não precisa aparecer: o contato que já está no negócio. */
  semId?: string | null;
  /** A lista à vista desde o começo. Sem isto, ela abre quando a pessoa usa a caixa. */
  sempreAberta?: boolean;
  permiteCriar?: boolean;
  ocupado?: boolean;
  testId?: string;
  onEscolher: (contato: Contact) => void;
}) {
  const t = useT();
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [usada, setUsada] = useState(false);
  const [criando, setCriando] = useState(false);

  // Sem a espera, cada tecla vira uma consulta à API.
  useEffect(() => {
    const espera = setTimeout(() => setBusca(termo.trim()), 250);
    return () => clearTimeout(espera);
  }, [termo]);

  const lista = useContactList(busca ? { search: busca } : { limit: RESULTADOS_NA_TELA });
  const achados = (lista.data?.pages.flatMap((p) => p.data) ?? [])
    .filter((c) => !c.is_anonymized && c.id !== semId)
    .slice(0, RESULTADOS_NA_TELA);
  const aberta = sempreAberta || usada;

  function escolher(contato: Contact) {
    setTermo("");
    setUsada(false);
    setCriando(false);
    onEscolher(contato);
  }

  return (
    <div className="grid gap-2" data-testid={testId}>
      <Campo nome={rotulo} para={id}>
        <input
          id={id}
          type="text"
          autoComplete="off"
          className={CAMPO}
          placeholder={t("Nome ou telefone")}
          value={termo}
          onClick={() => setUsada(true)}
          onChange={(e) => {
            setUsada(true);
            setTermo(e.target.value);
          }}
        />
      </Campo>
      {aberta && achados.length > 0 && (
        <ul className="max-h-[264px] overflow-y-auto">
          {achados.map((c) => (
            <li key={c.id} className="border-b border-border last:border-b-0">
              <button
                type="button"
                disabled={ocupado}
                onClick={() => escolher(c)}
                className="flex min-h-[60px] w-full items-center gap-3 rounded-sm px-1 py-2 text-left hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset disabled:opacity-60"
              >
                <FotoDoContato contactId={c.id} temFoto={false} nome={rotuloDoContato(c, t)} tamanho="medio" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold wrap-anywhere">{rotuloDoContato(c, t)}</span>
                  {c.phone_number && (
                    <span className="block text-sm text-text-muted">{phoneForDisplay(c.phone_number)}</span>
                  )}
                </span>
                <Selo tom="equipe">{t("Usar")}</Selo>
              </button>
            </li>
          ))}
        </ul>
      )}
      {aberta && lista.isLoading && <p className="text-sm text-text-muted">{t("Carregando…")}</p>}
      {aberta && busca !== "" && achados.length === 0 && !lista.isLoading && (
        <p className="text-sm text-text-muted">{t("Nenhum contato com esse nome ou telefone.")}</p>
      )}
      {permiteCriar && aberta && (
        <Button type="button" variant="outline" className="w-fit" onClick={() => setCriando(true)}>
          {t("Criar contato")}
        </Button>
      )}
      {criando && (
        <NewContactDialog
          // `nomeInicial` é defaultValue, então só vale na montagem: a chave
          // remonta o diálogo quando o termo muda.
          key={termo}
          open
          onOpenChange={setCriando}
          nomeInicial={termo}
          onCriado={escolher}
          permitirIniciarConversa={false}
        />
      )}
    </div>
  );
}

interface Props {
  escolhido: Contact | null;
  onEscolher: (contato: Contact | null) => void;
}

export function SeletorDeContato({ escolhido, onEscolher }: Props) {
  const t = useT();

  if (!escolhido) {
    return <BuscaDeContatos id="contato-do-lead" rotulo={t("Contato")} permiteCriar onEscolher={onEscolher} />;
  }
  return (
    <div>
      <p className={NOME_DO_CAMPO}>{t("Contato")}</p>
      <div className="quina-p flex items-center gap-3 bg-accent-50 px-3 py-2 dark:bg-accent-soft">
        <FotoDoContato contactId={escolhido.id} temFoto={false} nome={rotuloDoContato(escolhido, t)} tamanho="medio" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold wrap-anywhere">{rotuloDoContato(escolhido, t)}</p>
          {escolhido.phone_number && (
            <p className="text-sm text-text-muted">{phoneForDisplay(escolhido.phone_number)}</p>
          )}
        </div>
        <Button type="button" variant="ghost" aria-label={t("Trocar contato")} onClick={() => onEscolher(null)}>
          {t("Trocar")}
        </Button>
      </div>
    </div>
  );
}

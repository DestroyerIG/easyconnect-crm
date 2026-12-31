"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useConversaNovaComEscolhaDeCanal } from "@/components/channels/SeletorDeCanalParaConversa";
import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { ExcluirContato } from "@/components/contacts/ExcluirContato";
import { EditContactDialog } from "@/components/contacts/EditContactDialog";
import { Fita } from "@/components/marca/Fita";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useActiveOrg, useUser } from "@/hooks/auth/AuthProvider";
import { useCamposDeContatoDaOrg } from "@/hooks/contacts/useCamposDeContatoDaOrg";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { useT } from "@/hooks/i18n/useT";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { quemCuidou, situacaoDoContato } from "@/lib/contacts/situacao-do-contato";
import { formatSomaDeNegocios } from "@/lib/money";
import type { Contact } from "@/lib/types/contacts";
import { DotsThree } from "@/lib/ui/icons";

const displayName = (c: Contact, t: (texto: string) => string) => rotuloParaAEquipe(c, t);

/**
 * A lista de Contatos: quem é, com quem está, quem cuidou e quanto já comprou.
 * A linha abre a ficha; conversar, editar e excluir ficam no "…", que no celular
 * dá lugar à própria ficha.
 */
export function ContactsTable({ contacts }: { contacts: Contact[] }) {
  const t = useT();
  const eu = useUser()?.id;
  const orgAtiva = useActiveOrg();
  const clientePelaAgenda = orgAtiva?.cliente_pela_agenda === true;
  const vocabularioDeEtiquetas = useContactTagVocabulary(orgAtiva?.orgId ?? null);
  const [alvo, setAlvo] = useState<Contact | null>(null);
  // Issue #2715 — editar pela linha, sem abrir a ficha.
  // Issue #4929 — e com os MESMOS campos personalizados da ficha: a lista não
  // tem funil único, então o conjunto é a união dos campos de CONTATO de todos
  // os funis, que é exatamente o que o PATCH valida. Uma chamada só, pelo mesmo
  // leitor do servidor (`defsDeContatoDaOrg`).
  const [contatoEmEdicao, setContatoEmEdicao] = useState<Contact | null>(null);
  const camposDeContato = useCamposDeContatoDaOrg(Boolean(orgAtiva?.orgId));
  const router = useRouter();
  const qc = useQueryClient();
  // Issue #2382 — seletor de canal ao INICIAR a conversa. O diálogo é o retorno
  // do hook (nulo quando não há o que escolher), e o que acontece depois de
  // abrir é daqui: invalidar a lista e navegar para o inbox.
  const {
    iniciarConversa: abrirConversa,
    abrindo,
    seletor: seletorDeCanal,
  } = useConversaNovaComEscolhaDeCanal({
    aoAbrir: async (conversationId) => {
      await qc.invalidateQueries({ queryKey: ["contacts"] });
      router.push(`/app/inbox?id=${conversationId}`);
    },
  });

  async function iniciarConversa(c: Contact) {
    if (!c.phone_number || abrindo) return;
    // O hook decide se há escolha (issue #2382) e faz o POST; quem decide o
    // destino depois é `aoAbrir`, declarado acima.
    await abrirConversa({ contact_id: c.id, phone_number: c.phone_number });
  }

  const colunas = [
    {
      nome: t("Nome"),
      celula: (c: Contact) => {
        const nome = displayName(c, t);
        return (
          <span className="flex min-w-0 items-center gap-3">
            <FotoDoContato contato={c} nome={nome} />
            <Link
              href={`/app/contacts/${c.id}`}
              className="min-w-0 rounded-sm font-semibold wrap-anywhere text-text underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              {nome}
            </Link>
          </span>
        );
      },
    },
    {
      nome: t("Situação"),
      celula: (c: Contact) => {
        const s = situacaoDoContato(c, { eu, clientePelaAgenda, t });
        return <Selo tom={s.tom}>{s.texto}</Selo>;
      },
    },
    {
      nome: t("Telefone"),
      celula: (c: Contact) =>
        c.phone_number ? (
          <span className="whitespace-nowrap tabular-nums">{telefoneCurto(c.phone_number)}</span>
        ) : (
          (c.email ?? null)
        ),
    },
    {
      nome: t("Quem cuidou"),
      faixa: true,
      celula: (c: Contact) => {
        const fita = c.resumo?.atendimento?.fita ?? [];
        if (fita.length === 0) return null;
        const quem = quemCuidou(c, t);
        return (
          <span title={quem} className="block md:w-[190px]">
            <Fita className="[--fita-h:8px]" descricao={quem} pedacos={fita} />
          </span>
        );
      },
    },
    {
      nome: t("Já comprou"),
      numero: true,
      celula: (c: Contact) => {
        const compras = c.resumo?.compras ?? [];
        if (compras.length > 0) return formatSomaDeNegocios(compras);
        return (
          <>
            <span aria-hidden>—</span>
            <span className="sr-only">{t("Nenhuma compra ainda.")}</span>
          </>
        );
      },
    },
    {
      nome: t("Ações"),
      soLeitor: true,
      soNoComputador: true,
      celula: (c: Contact) => {
        const nome = displayName(c, t);
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`${t("Ações de")} ${nome}`}
                data-testid={`acoes-do-contato-${c.id}`}
                className="grid size-9 place-items-center rounded-[3px_10px_3px_10px] text-text-muted hover:bg-accent-soft hover:text-text focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
              >
                <DotsThree size={20} weight="bold" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {c.conversa ? (
                <DropdownMenuItem asChild>
                  <Link href={`/app/inbox?id=${c.conversa.id}`} aria-label={`${t("Abrir conversa com")} ${nome}`}>
                    {t("Abrir conversa")}
                  </Link>
                </DropdownMenuItem>
              ) : c.phone_number ? (
                <DropdownMenuItem
                  aria-label={`${t("Iniciar conversa com")} ${nome}`}
                  disabled={abrindo}
                  onClick={() => void iniciarConversa(c)}
                >
                  {t("Iniciar conversa")}
                </DropdownMenuItem>
              ) : null}
              {/* Anonimizado não ganha "Editar": o servidor recusa. */}
              {!c.is_anonymized && (
                <DropdownMenuItem
                  aria-label={`${t("Editar contato")} ${nome}`}
                  onClick={() => setContatoEmEdicao(c)}
                >
                  {t("Editar contato")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                aria-label={`${t("Excluir contato")} ${nome}`}
                className="text-error-fg focus:text-error-fg"
                onClick={() => setAlvo(c)}
              >
                {t("Excluir contato")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  return (
    <>
      <TabelaDaTela
        rotulo={t("Contatos")}
        testId="tabela-de-contatos"
        linhas={contacts}
        chave={(c) => c.id}
        colunas={colunas}
        aoAbrir={(c) => router.push(`/app/contacts/${c.id}`)}
      />

      <ExcluirContato contato={alvo} aoFechar={() => setAlvo(null)} />
    {/* Issue #2715 — edição pela linha. Montado só com alvo escolhido, no
        mesmo molde do AlertDialog de exclusão: fechar zera o state.
        Issue #4929 — com os campos personalizados do contato, que a ficha já
        mostrava. */}
    {contatoEmEdicao && (
      <EditContactDialog
        contact={contatoEmEdicao}
        open
        onOpenChange={(v) => { if (!v) setContatoEmEdicao(null); }}
        customFieldDefs={camposDeContato.data ?? []}
        vocabulario={vocabularioDeEtiquetas.data}
      />
    )}
    {/* Issue #2382 — o seletor de canal, quando há mais de um elegível. */}
    {seletorDeCanal}
    </>
  );
}

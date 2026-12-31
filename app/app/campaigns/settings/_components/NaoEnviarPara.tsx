"use client";

import Link from "next/link";
import { useState } from "react";

import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { BuscaDeContatos } from "@/components/kanban/SeletorDeContato";
import { CAMPO, Campo, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useTemPapel } from "@/hooks/auth/useTemPapel";
import { useExclusoes, useExcluirNumero, useTirarDaExclusao, type Exclusao } from "@/hooks/campanhas/useConfiguracao";
import { useContactList } from "@/hooks/contacts/useContactList";
import { useTelefoneExemplo } from "@/hooks/contacts/useTelefoneExemplo";
import { useUnblockContact } from "@/hooks/contacts/useUnblockContact";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import type { Contact } from "@/lib/types/contacts";

/** Os dois motivos de alguém não receber: a pessoa pediu, ou você decidiu. Só o primeiro cala também o atendimento. */
type DeFora =
  | { tipo: "pediu"; id: string; nome: string; desde: string | null; contato: Contact }
  | { tipo: "incluido"; id: string; nome: string; desde: string; exclusao: Exclusao };

export function NaoEnviarPara({ incluindo, aoIncluir }: { incluindo: boolean; aoIncluir: (v: boolean) => void }) {
  const t = useT();
  const quando = useDataEscrita();
  const exclusoes = useExclusoes();
  const pediram = useContactList({ bloqueados: true, limit: 50 });
  const [aberto, setAberto] = useState<DeFora | null>(null);

  const linhas: DeFora[] = [
    ...(pediram.data?.pages.flatMap((p) => p.data) ?? []).map(
      (c): DeFora => ({ tipo: "pediu", id: c.id, nome: rotuloDoContato(c, t), desde: c.blocked_at ?? null, contato: c }),
    ),
    ...(exclusoes.data ?? []).map(
      (e): DeFora => ({
        tipo: "incluido",
        id: e.id,
        nome:
          e.contato?.display_name ||
          e.contato?.name ||
          t("Número com final {final}").replace("{final}", () => e.address_tail ?? "?"),
        desde: e.created_at,
        exclusao: e,
      }),
    ),
  ].sort((a, b) => (b.desde ?? "").localeCompare(a.desde ?? ""));

  const falhou = exclusoes.isError || pediram.isError;

  return (
    <div className="grid gap-3.5">
      {falhou && (
        <p role="alert" className="text-error-fg">
          {t("Não consegui abrir a lista inteira.")}{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              void exclusoes.refetch();
              void pediram.refetch();
            }}
          >
            {t("Tentar de novo")}
          </button>
        </p>
      )}
      {exclusoes.isLoading || pediram.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : linhas.length > 0 ? (
        <TabelaDaTela
          rotulo={t("Não enviar para")}
          linhas={linhas}
          chave={(l) => `${l.tipo}-${l.id}`}
          aoAbrir={setAberto}
          colunas={[
            {
              nome: t("Contato"),
              celula: (l) => (
                <span className="flex items-center gap-2.5">
                  <Foto linha={l} />
                  <button
                    type="button"
                    onClick={() => setAberto(l)}
                    className="rounded-sm text-left font-semibold wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
                  >
                    {l.nome}
                  </button>
                </span>
              ),
            },
            {
              nome: t("Motivo"),
              celula: (l) => (l.tipo === "pediu" ? t("Pediu para parar") : (l.exclusao.reason ?? t("Incluído pela equipe"))),
            },
            { nome: t("Desde"), celula: (l) => (l.desde ? quando(l.desde) : null) },
          ]}
        />
      ) : (
        !falhou && <p className="text-text-muted">{t("Ninguém está fora das campanhas.")}</p>
      )}
      {pediram.hasNextPage && (
        <Button
          variant="outline"
          className="w-fit"
          disabled={pediram.isFetchingNextPage}
          onClick={() => void pediram.fetchNextPage()}
        >
          {pediram.isFetchingNextPage ? t("Carregando…") : t("Mostrar mais")}
        </Button>
      )}
      <p className="quina border border-border bg-surface px-4 py-3 text-text-muted">
        {t("Quem pede para parar entra aqui sozinho.")}
      </p>

      {incluindo && <IncluirContato aoFechar={() => aoIncluir(false)} />}
      {aberto?.tipo === "pediu" && <PediuParaParar linha={aberto} aoFechar={() => setAberto(null)} />}
      {aberto?.tipo === "incluido" && <IncluidoPelaEquipe linha={aberto} aoFechar={() => setAberto(null)} />}
    </div>
  );
}

function Foto({ linha }: { linha: DeFora }) {
  const contato = linha.tipo === "pediu" ? linha.contato : linha.exclusao.contato;
  return contato ? <FotoDoContato contato={contato} nome={linha.nome} /> : null;
}

function IncluirContato({ aoFechar }: { aoFechar: () => void }) {
  const t = useT();
  const telefoneExemplo = useTelefoneExemplo();
  const incluir = useExcluirNumero();
  const [contato, setContato] = useState<Contact | null>(null);
  const [digitando, setDigitando] = useState(false);
  const [telefone, setTelefone] = useState("");
  const [motivo, setMotivo] = useState("");
  const endereco = digitando ? telefone.trim() : (contato?.phone_number ?? "");

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Não enviar para")}</DialogTitle>
          <DialogDescription>
            {t("Vale só para campanhas. Se a pessoa escrever, o atendimento continua normal.")}
          </DialogDescription>
        </DialogHeader>
        <form
          id="incluir-na-lista"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            incluir.mutate(
              { address: endereco, reason: motivo.trim() || null, contact_id: digitando ? null : contato?.id },
              { onSuccess: aoFechar },
            );
          }}
        >
          {digitando ? (
            <Campo nome={t("Telefone com DDI e DDD")} para="x-tel">
              <input
                id="x-tel"
                type="tel"
                className={CAMPO}
                value={telefone}
                placeholder={telefoneExemplo}
                onChange={(e) => setTelefone(e.target.value)}
              />
            </Campo>
          ) : contato ? (
            <div>
              <span className={NOME_DO_CAMPO}>{t("Contato")}</span>
              <div className="flex items-center gap-2.5">
                <FotoDoContato contato={contato} nome={rotuloDoContato(contato, t)} />
                <span className="min-w-0 flex-1">
                  <b className="block font-semibold wrap-anywhere">{rotuloDoContato(contato, t)}</b>
                  <span className={contato.phone_number ? "text-sm text-text-muted" : "text-sm text-error-fg"}>
                    {contato.phone_number ? phoneForDisplay(contato.phone_number) : t("Este contato não tem telefone.")}
                  </span>
                </span>
                <Button type="button" variant="outline" onClick={() => setContato(null)}>
                  {t("Trocar")}
                </Button>
              </div>
            </div>
          ) : (
            <BuscaDeContatos id="x-contato" rotulo={t("Contato")} onEscolher={setContato} />
          )}
          <button
            type="button"
            className="min-h-9 w-fit rounded-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
            onClick={() => setDigitando(!digitando)}
          >
            {digitando ? t("Escolher um contato") : t("Digitar um telefone")}
          </button>
          <Campo nome={t("Motivo")} para="x-motivo" opcional>
            <input id="x-motivo" className={CAMPO} maxLength={240} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </Campo>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
          <Button type="submit" form="incluir-na-lista" disabled={endereco === "" || incluir.isPending}>
            {incluir.isPending ? t("Salvando…") : t("Incluir")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Voltar a escrever para quem pediu para parar é decisão registrada, e só de administrador. */
function PediuParaParar({ linha, aoFechar }: { linha: Extract<DeFora, { tipo: "pediu" }>; aoFechar: () => void }) {
  const t = useT();
  const desbloquear = useUnblockContact(linha.id);
  const podeAutorizar = useTemPapel()("admin");
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("{nome} pediu para parar").replace("{nome}", () => linha.nome)}</DialogTitle>
          <DialogDescription>{t("Só volte a enviar se a pessoa pedir.")}</DialogDescription>
        </DialogHeader>
        <p>
          {podeAutorizar
            ? t("A autorização fica registrada com o seu nome.")
            : t("Só quem administra a empresa pode autorizar de novo.")}{" "}
          <Link href={`/app/contacts/${linha.id}`} className="font-semibold text-cta-forte underline underline-offset-4">
            {t("Abrir a ficha")}
          </Link>
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Deixar como está")}
          </Button>
          {podeAutorizar && (
            <Button
              disabled={desbloquear.isPending}
              onClick={() => desbloquear.mutate(undefined, { onSuccess: aoFechar })}
            >
              {desbloquear.isPending ? t("Salvando…") : t("A pessoa autorizou de novo")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IncluidoPelaEquipe({
  linha,
  aoFechar,
}: {
  linha: Extract<DeFora, { tipo: "incluido" }>;
  aoFechar: () => void;
}) {
  const t = useT();
  const tirar = useTirarDaExclusao();
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("{nome} está fora das campanhas").replace("{nome}", () => linha.nome)}</DialogTitle>
          <DialogDescription>
            {t("Foi sua equipe que incluiu. Se a pessoa escrever, o atendimento continua normal.")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Deixar como está")}
          </Button>
          <Button disabled={tirar.isPending} onClick={() => tirar.mutate(linha.id, { onSuccess: aoFechar })}>
            {tirar.isPending ? t("Salvando…") : t("Tirar da lista")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

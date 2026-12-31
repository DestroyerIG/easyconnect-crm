"use client";

import { useState } from "react";

import { Campo, CAMPO, Segmento } from "@/components/tela/Campo";
import { LinhaDaLista, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Liga } from "@/components/tela/SecaoDaTela";
import { Selo } from "@/components/tela/Selo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAdicionarTelefone } from "@/hooks/contacts/useAdicionarTelefone";
import { useEditarTelefone } from "@/hooks/contacts/useEditarTelefone";
import { useEditarTelefonePrincipal } from "@/hooks/contacts/useEditarTelefonePrincipal";
import { useRemoverTelefone } from "@/hooks/contacts/useRemoverTelefone";
import { useTornarTelefonePrincipal } from "@/hooks/contacts/useTornarTelefonePrincipal";
import { useT } from "@/hooks/i18n/useT";
import { ApiError } from "@/lib/api/types";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import type {
  Contact,
  TelefoneExtra,
  TipoDeTelefone,
  WhatsappDoTelefone,
} from "@/lib/types/contacts";

/**
 * Um extra como a API o devolve no GET da ficha, com o `id` que as rotas de
 * editar, remover e tornar principal usam no caminho.
 */
export type TelefoneExtraDaFicha = TelefoneExtra & { id: string };

/**
 * Rótulos do tipo e do WhatsApp de um telefone (Spec 31, B1). Cada ramo traz o
 * `t("...")` LITERAL: o guardião de espanhol só enxerga texto escrito na tela, e
 * `t(variavel)` escapa dele.
 */
export function textoDoTipoDoTelefone(
  tipo: string | null | undefined,
  t: (texto: string) => string,
): string | null {
  if (tipo === "fixo") return t("Fixo");
  if (tipo === "celular") return t("Celular");
  if (tipo === "outro") return t("Outro");
  return null;
}

export function textoDoWhatsappDoTelefone(
  whatsapp: string | null | undefined,
  t: (texto: string) => string,
): string | null {
  if (whatsapp === "sim") return t("Tem WhatsApp");
  if (whatsapp === "nao") return t("Sem WhatsApp");
  if (whatsapp === "nao_sei") return t("WhatsApp: não sabemos");
  return null;
}

/**
 * A mensagem que a API manda, na tela — e ela vem PRIMEIRO (#4242).
 *
 * O servidor é a única fonte que conhece o país da organização: numa ficha de
 * Portugal a frase `Telefone deve estar em formato E.164 (+351...)` é o que
 * ensina o formato certo, e a tela trocava isso por um texto local que falava
 * em DDD — palavra que Portugal não tem. Por isso: mensagem do servidor quando
 * existe; o texto local só como recurso, quando a resposta não traz nada (ou
 * traz só o código, que é o que `ApiError` guarda sem mensagem).
 *
 * Os textos locais também não contradizem o E.164: o do `invalid_phone` fala em
 * formato internacional, sem DDD, porque a tela não sabe o país de quem está
 * olhando — quem sabe é o servidor, e é ele quem fala primeiro.
 */
export function mensagemDeErro(err: unknown, t: (texto: string) => string): string {
  if (err instanceof ApiError) {
    const doServidor = err.message?.trim();
    // Sem `t()`: a frase já veio no idioma de quem opera (o servidor traduz com
    // `user.idioma`) e pode citar o exemplo E.164 do país — traduzir de novo por
    // chave não acharia entrada nenhuma. Ela é exibida como veio.
    if (doServidor && doServidor !== err.code) return doServidor;
    if (err.code === "phone_in_use") return t("Este número já está em outra ficha.");
    if (err.code === "primary_phone_has_extras")
      return t("Torne outro número principal antes de remover este.");
    if (err.code === "invalid_phone")
      return t("Número inválido. Informe o telefone no formato E.164, com o código do país.");
    return t("Erro inesperado. Tente novamente.");
  }
  return t("Erro inesperado. Tente novamente.");
}

/** "Tem WhatsApp" no meio da linha. */
const minuscula = (texto: string | null) => (texto && /^[A-Z][a-z]+ /.test(texto) ? texto.charAt(0).toLowerCase() + texto.slice(1) : texto);

type Alvo = { modo: "novo" } | { modo: "principal" } | { modo: "extra"; extra: TelefoneExtraDaFicha };

interface Rascunho {
  numero: string;
  tipo: TipoDeTelefone;
  whatsapp: WhatsappDoTelefone;
  rotulo: string;
  principal: boolean;
}

/**
 * Os telefones da ficha. Quem é `agent` ou acima toca no número para editar; quem
 * só lê vê a lista.
 */
export function TelefonesDaFicha({ contato, podeEditar }: { contato: Contact; podeEditar: boolean }) {
  const t = useT();
  const extras = (contato.additional_phones ?? []) as TelefoneExtraDaFicha[];
  const [alvo, setAlvo] = useState<Alvo | null>(null);

  const linhas = [
    ...(contato.phone_number
      ? [
          {
            chave: "principal",
            numero: contato.phone_number,
            principal: true,
            alvo: { modo: "principal" } as Alvo,
            detalhe: [contato.phone_type, contato.phone_whatsapp, contato.phone_label, false] as const,
          },
        ]
      : []),
    ...extras.map((extra) => ({
      chave: extra.id,
      numero: extra.phone_number,
      principal: false,
      alvo: { modo: "extra", extra } as Alvo,
      detalhe: [extra.type, extra.whatsapp, extra.label, extra.origin === "fusao"] as const,
    })),
  ];

  return (
    <QuadroDaTela titulo={t("Telefones")} data-testid="telefones-da-ficha">
      {linhas.length === 0 ? (
        <p className="text-text-muted">{t("Nenhum telefone ainda.")}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {linhas.map(({ chave, numero, principal, alvo: destino, detalhe: [tipo, whatsapp, rotulo, daJuncao] }) => (
            <LinhaDaLista
              key={chave}
              testId={`telefone-${chave}`}
              titulo={telefoneCurto(numero)}
              detalhe={[
                textoDoTipoDoTelefone(tipo, t),
                minuscula(textoDoWhatsappDoTelefone(whatsapp, t)),
                rotulo,
                daJuncao ? t("Veio da junção de fichas") : null,
              ]
                .filter(Boolean)
                .join(", ")}
              aoAbrir={podeEditar ? () => setAlvo(destino) : undefined}
              rotuloDeAbrir={`${t("Editar")} ${telefoneCurto(numero)}`}
            >
              {principal ? <Selo tom="ok">{t("Principal")}</Selo> : podeEditar ? <Selo>{t("Editar")}</Selo> : null}
            </LinhaDaLista>
          ))}
        </ul>
      )}
      {podeEditar && (
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setAlvo({ modo: "novo" })}>
          {t("Adicionar telefone")}
        </Button>
      )}
      {alvo && <JanelaDoTelefone contato={contato} alvo={alvo} temExtra={extras.length > 0} aoFechar={() => setAlvo(null)} />}
    </QuadroDaTela>
  );
}

function JanelaDoTelefone({
  contato,
  alvo,
  temExtra,
  aoFechar,
}: {
  contato: Contact;
  alvo: Alvo;
  temExtra: boolean;
  aoFechar: () => void;
}) {
  const t = useT();
  const adicionar = useAdicionarTelefone(contato.id);
  const editarExtra = useEditarTelefone(contato.id);
  const editarPrincipal = useEditarTelefonePrincipal(contato.id);
  const removerExtra = useRemoverTelefone(contato.id);
  const tornarPrincipal = useTornarTelefonePrincipal(contato.id);
  const [erro, setErro] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho>(() => {
    const vazio = { numero: "", rotulo: "", principal: false };
    if (alvo.modo === "novo") return { ...vazio, tipo: "celular", whatsapp: "nao_sei" };
    if (alvo.modo === "extra") {
      const { type, whatsapp, label } = alvo.extra;
      return { ...vazio, tipo: type, whatsapp, rotulo: label ?? "" };
    }
    return {
      ...vazio,
      tipo: (contato.phone_type ?? "celular") as TipoDeTelefone,
      whatsapp: (contato.phone_whatsapp ?? "nao_sei") as WhatsappDoTelefone,
    };
  });
  const mudar = (parte: Partial<Rascunho>) => setRascunho((atual) => ({ ...atual, ...parte }));
  const ocupado = [adicionar, editarExtra, editarPrincipal, removerExtra, tornarPrincipal].some((m) => m.isPending);

  async function tentar(gravar: () => Promise<unknown>) {
    setErro(null);
    try {
      await gravar();
      aoFechar();
    } catch (err) {
      setErro(mensagemDeErro(err, t));
    }
  }

  const salvar = () =>
    tentar(async () => {
      const { numero, tipo, whatsapp, rotulo, principal } = rascunho;
      if (alvo.modo === "principal") {
        await editarPrincipal.mutateAsync({ phone_type: tipo, phone_whatsapp: whatsapp });
        return;
      }
      let id = alvo.modo === "extra" ? alvo.extra.id : undefined;
      if (alvo.modo === "extra") {
        await editarExtra.mutateAsync({ phoneId: alvo.extra.id, type: tipo, whatsapp, label: rotulo.trim() || null });
      } else {
        const criado = await adicionar.mutateAsync({
          phone_number: numero.trim(),
          type: tipo,
          whatsapp,
          label: rotulo.trim() || undefined,
        });
        id = criado?.data?.became_primary ? undefined : criado?.data?.id;
      }
      if (principal && id) await tornarPrincipal.mutateAsync(id);
    });

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Telefone")}</DialogTitle>
          <DialogDescription>{t("O principal é o usado nas conversas.")}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          {alvo.modo === "novo" ? (
            <Campo nome={t("Número")} para="telefone-novo-numero">
              <input
                id="telefone-novo-numero"
                type="tel"
                autoComplete="off"
                required
                className={CAMPO}
                value={rascunho.numero}
                onChange={(e) => mudar({ numero: e.target.value })}
              />
            </Campo>
          ) : (
            <Campo
              nome={t("Número")}
              para="telefone-numero"
              ajuda={
                alvo.modo === "principal"
                  ? t("Para trocar este número, use Editar no topo da ficha.")
                  : t("Para trocar este número, remova e adicione o novo.")
              }
            >
              <input
                id="telefone-numero"
                readOnly
                className={CAMPO}
                value={telefoneCurto(alvo.modo === "extra" ? alvo.extra.phone_number : (contato.phone_number ?? ""))}
              />
            </Campo>
          )}
          <Segmento
            nome={t("Tipo")}
            testId="telefone-tipo"
            valor={rascunho.tipo}
            aoMudar={(tipo) => mudar({ tipo })}
            opcoes={[
              { valor: "celular", nome: t("Celular") },
              { valor: "fixo", nome: t("Fixo") },
              { valor: "outro", nome: t("Outro") },
            ]}
          />
          <Segmento
            nome={t("Tem WhatsApp?")}
            testId="telefone-whatsapp"
            valor={rascunho.whatsapp}
            aoMudar={(whatsapp) => mudar({ whatsapp })}
            opcoes={[
              { valor: "sim", nome: t("Sim") },
              { valor: "nao", nome: t("Não") },
              { valor: "nao_sei", nome: t("Não sei") },
            ]}
          />
          {alvo.modo !== "principal" && (
            <>
              <Campo nome={t("Nome")} opcional para="telefone-rotulo">
                <input
                  id="telefone-rotulo"
                  maxLength={60}
                  placeholder={t("Ex.: trabalho")}
                  className={CAMPO}
                  value={rascunho.rotulo}
                  onChange={(e) => mudar({ rotulo: e.target.value })}
                />
              </Campo>
              {contato.phone_number && (
                <Liga
                  id="telefone-principal"
                  nome={t("Usar como principal")}
                  marcado={rascunho.principal}
                  aoMudar={(principal) => mudar({ principal })}
                />
              )}
            </>
          )}
          {alvo.modo === "principal" && temExtra && (
            <p className="text-sm text-text-muted">{t("Para remover este, torne outro número principal antes.")}</p>
          )}
          {erro && (
            <p role="alert" className="text-error-fg">
              {erro}
            </p>
          )}
          <DialogFooter>
            {alvo.modo === "extra" ? (
              <Button
                type="button"
                variant="outline"
                disabled={ocupado}
                onClick={() => void tentar(() => removerExtra.mutateAsync(alvo.extra.id))}
              >
                {t("Remover")}
              </Button>
            ) : (
              <Button type="button" variant="outline" disabled={ocupado} onClick={aoFechar}>
                {t("Cancelar")}
              </Button>
            )}
            <Button type="submit" disabled={ocupado}>
              {ocupado ? t("Salvando…") : t("Salvar telefone")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

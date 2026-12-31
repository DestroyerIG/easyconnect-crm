"use client";

/**
 * Os links do contato. Moram em `contacts.custom_fields` (`link_<tipo>`) e o PATCH
 * troca o objeto inteiro: gravar RELÊ a ficha e toca só o link que mudou, para o
 * que outro caminho gravou nesse meio-tempo voltar como está no servidor.
 */
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Campo, CAMPO } from "@/components/tela/Campo";
import { LinhaDaLista, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import {
  aplicarLinksAlterados,
  EXEMPLO_DE_LINK,
  lerLinks,
  linksParaExibir,
  TAMANHO_MAXIMO_DO_LINK,
  TIPOS_DE_LINK,
  tiposInvalidos,
  type LinksDoContato,
  type TipoDeLink,
} from "@/lib/leads/links-de-contato";
import type { Contact } from "@/lib/types/contacts";

function enderecoCurto(href: string): string {
  return href
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");
}

export function LinksDaFicha({ contato, podeEditar }: { contato: Contact; podeEditar: boolean }) {
  const t = useT();
  const gravados = lerLinks(contato.custom_fields);
  const visiveis = linksParaExibir(contato.custom_fields);
  /** `null` = fechada; sem `tipo` = link novo. */
  const [janela, setJanela] = useState<{ tipo?: TipoDeLink } | null>(null);

  return (
    <QuadroDaTela titulo={t("Links")} data-testid="links-da-ficha">
      {visiveis.length === 0 ? (
        <p className="text-text-muted">{t("Nenhum link ainda.")}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {visiveis.map(({ tipo, href }) => {
            const definicao = TIPOS_DE_LINK.find((d) => d.id === tipo);
            const nome = definicao ? t(definicao.rotulo) : tipo;
            return (
              <LinhaDaLista key={tipo} titulo={nome} detalhe={<span className="block truncate">{enderecoCurto(href)}</span>} testId={`link-${tipo}`}>
                {podeEditar && definicao && (
                  <button
                    type="button"
                    aria-label={`${t("Editar")} ${nome}`}
                    className="min-h-11 rounded-sm px-1 font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                    onClick={() => setJanela({ tipo: definicao.id })}
                  >
                    {t("Editar")}
                  </button>
                )}
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${t("Abrir")} ${nome}`}
                  className="inline-flex min-h-11 items-center rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                >
                  <Selo>{t("Abrir")}</Selo>
                </a>
              </LinhaDaLista>
            );
          })}
        </ul>
      )}
      {podeEditar && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          data-testid="ficha-adicionar-link"
          onClick={() => setJanela({})}
        >
          {t("Adicionar link")}
        </Button>
      )}
      {janela && <JanelaDoLink contato={contato} gravados={gravados} tipo={janela.tipo} aoFechar={() => setJanela(null)} />}
    </QuadroDaTela>
  );
}

function JanelaDoLink({
  contato,
  gravados,
  tipo: fixo,
  aoFechar,
}: {
  contato: Contact;
  gravados: LinksDoContato;
  tipo?: TipoDeLink;
  aoFechar: () => void;
}) {
  const t = useT();
  const atualizar = useUpdateContact(contato.id);
  const [tipo, setTipo] = useState<TipoDeLink>(
    () => fixo ?? (TIPOS_DE_LINK.find(({ id }) => !gravados[id]) ?? TIPOS_DE_LINK[0]!).id,
  );
  const [valor, setValor] = useState(fixo ? (gravados[fixo] ?? "") : "");
  const [erro, setErro] = useState<string | null>(null);
  const [relendo, setRelendo] = useState(false);
  const ocupado = relendo || atualizar.isPending;

  async function gravar(novo: string) {
    setRelendo(true);
    try {
      let relido: Contact;
      try {
        relido = (await apiClient.get<{ data: Contact }>(`/api/v1/contacts/${contato.id}`)).data;
      } catch (err) {
        showApiError(err);
        return;
      }
      await atualizar.mutateAsync({
        custom_fields: aplicarLinksAlterados(relido.custom_fields, gravados, { ...gravados, [tipo]: novo }),
      });
      toast.success(novo ? t("Link salvo.") : t("Link removido."));
      aoFechar();
    } catch {
      // `useUpdateContact` já mostra o erro.
    } finally {
      setRelendo(false);
    }
  }

  function salvar(e: FormEvent) {
    e.preventDefault();
    if (!valor.trim() || tiposInvalidos({ [tipo]: valor } as LinksDoContato).length > 0) {
      setErro(t("Endereço inválido."));
      return;
    }
    setErro(null);
    void gravar(valor);
  }

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{fixo ? t("Editar link") : t("Adicionar link")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={salvar} className="grid gap-4">
          <Campo
            nome={t("Tipo")}
            para="ficha-link-tipo"
            ajuda={!fixo && gravados[tipo] ? t("Este tipo já tem um link. Salvar troca o endereço.") : null}
          >
            <select
              id="ficha-link-tipo"
              className={CAMPO}
              value={tipo}
              disabled={Boolean(fixo)}
              onChange={(ev) => setTipo(ev.target.value as TipoDeLink)}
            >
              {TIPOS_DE_LINK.map((d) => (
                <option key={d.id} value={d.id}>
                  {t(d.rotulo)}
                </option>
              ))}
            </select>
          </Campo>
          <Campo nome={t("Endereço")} para="ficha-link-endereco">
            <input
              id="ficha-link-endereco"
              className={CAMPO}
              value={valor}
              onChange={(ev) => setValor(ev.target.value)}
              maxLength={TAMANHO_MAXIMO_DO_LINK}
              placeholder={EXEMPLO_DE_LINK}
              aria-invalid={erro ? true : undefined}
            />
            {erro && (
              <p role="alert" className="mt-1 text-sm text-error-fg">
                {erro}
              </p>
            )}
          </Campo>
          <DialogFooter>
            {fixo ? (
              <Button type="button" variant="outline" disabled={ocupado} onClick={() => void gravar("")}>
                {t("Remover")}
              </Button>
            ) : (
              <Button type="button" variant="outline" disabled={ocupado} onClick={aoFechar}>
                {t("Cancelar")}
              </Button>
            )}
            <Button type="submit" disabled={ocupado}>
              {ocupado ? t("Salvando…") : t("Salvar link")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

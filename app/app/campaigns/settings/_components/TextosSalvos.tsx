"use client";

import { useState } from "react";

import { CAMPO, Campo } from "@/components/tela/Campo";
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
import { useApagarTexto, useSalvarTexto, useTextosSalvos, type TextoSalvo } from "@/hooks/campanhas/useConfiguracao";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

/** As mensagens que se repetem entre campanhas. Mudar uma aqui não mexe no que já foi preparado ou enviado. */
export function TextosSalvos({
  aberto,
  aoAbrir,
}: {
  /** `null` = janela fechada; sem `id` = texto novo. */
  aberto: { id?: string } | null;
  aoAbrir: (texto: { id?: string } | null) => void;
}) {
  const t = useT();
  const q = useTextosSalvos();
  const textos = q.data ?? [];
  const escolhido = textos.find((x) => x.id === aberto?.id);

  return (
    <>
      {q.isError ? (
        <p role="alert" className="text-error-fg">
          {t("Não consegui abrir os textos.")}{" "}
          <button type="button" className="font-semibold underline" onClick={() => void q.refetch()}>
            {t("Tentar de novo")}
          </button>
        </p>
      ) : q.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : textos.length === 0 ? (
        <p className="text-text-muted">{t("Nenhum texto salvo ainda. Guarde aqui as mensagens que você repete.")}</p>
      ) : (
        <TabelaDaTela
          rotulo={t("Textos salvos")}
          linhas={textos}
          chave={(x) => x.id}
          aoAbrir={(x) => aoAbrir({ id: x.id })}
          colunas={[
            {
              nome: t("Texto"),
              celula: (x) => (
                <button
                  type="button"
                  onClick={() => aoAbrir({ id: x.id })}
                  className="rounded-sm text-left font-semibold wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
                >
                  {x.name}
                </button>
              ),
            },
            { nome: t("Começo"), faixa: true, celula: (x) => <span className="line-clamp-1">{x.body}</span> },
          ]}
        />
      )}
      {aberto && (!aberto.id || escolhido) && (
        <JanelaDoTexto key={aberto.id ?? "novo"} texto={escolhido} aoFechar={() => aoAbrir(null)} />
      )}
    </>
  );
}

function JanelaDoTexto({ texto, aoFechar }: { texto?: TextoSalvo; aoFechar: () => void }) {
  const t = useT();
  const salvar = useSalvarTexto();
  const apagar = useApagarTexto();
  const [nome, setNome] = useState(texto?.name ?? "");
  const [corpo, setCorpo] = useState(texto?.body ?? "");
  const [excluindo, setExcluindo] = useState(false);
  const ocupado = salvar.isPending || apagar.isPending;

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent {...(excluindo ? {} : { "aria-describedby": undefined })}>
        <DialogHeader>
          <DialogTitle>
            {excluindo ? t("Excluir {nome}?").replace("{nome}", () => texto?.name ?? "") : texto ? t("Texto salvo") : t("Novo texto")}
          </DialogTitle>
          {excluindo && (
            <DialogDescription>{t("As campanhas que já usaram este texto não mudam.")}</DialogDescription>
          )}
        </DialogHeader>
        {!excluindo && (
          <form
            id="texto-salvo"
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              salvar.mutate(
                { ...(texto ? { id: texto.id } : {}), name: nome.trim(), body: corpo.trim() },
                { onSuccess: aoFechar },
              );
            }}
          >
            <Campo nome={t("Nome")} para="t-nome">
              <input id="t-nome" className={CAMPO} value={nome} onChange={(e) => setNome(e.target.value)} />
            </Campo>
            <Campo nome={t("Texto")} para="t-corpo">
              <textarea
                id="t-corpo"
                rows={4}
                className={cn(CAMPO, "resize-y")}
                value={corpo}
                onChange={(e) => setCorpo(e.target.value)}
              />
            </Campo>
          </form>
        )}
        <DialogFooter>
          {excluindo ? (
            <>
              <Button variant="outline" disabled={ocupado} onClick={() => setExcluindo(false)}>
                {t("Cancelar")}
              </Button>
              <Button
                variant="destructive"
                disabled={ocupado}
                onClick={() => texto && apagar.mutate(texto.id, { onSuccess: aoFechar })}
              >
                {apagar.isPending ? t("Excluindo…") : t("Excluir texto")}
              </Button>
            </>
          ) : (
            <>
              {texto ? (
                <Button variant="outline" disabled={ocupado} onClick={() => setExcluindo(true)}>
                  {t("Excluir")}
                </Button>
              ) : (
                <Button variant="outline" disabled={ocupado} onClick={aoFechar}>
                  {t("Cancelar")}
                </Button>
              )}
              <Button type="submit" form="texto-salvo" disabled={ocupado || !nome.trim() || !corpo.trim()}>
                {salvar.isPending ? t("Salvando…") : t("Salvar")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

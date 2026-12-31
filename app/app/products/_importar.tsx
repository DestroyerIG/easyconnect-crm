"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { EscolherArquivo } from "@/components/tela/EscolherArquivo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";

interface ResumoDaImportacao {
  total_linhas: number;
  criados: number;
  atualizados: number;
  /** Quantos produtos tiveram a descrição escrita pela planilha. */
  descricoes?: number;
  erros: Array<{ linha: number; motivo: string }>;
  colunas_ignoradas: string[];
}

/** Escolher a planilha, importar e ler, na mesma janela, o que entrou e o que ficou de fora. */
export function ImportarProdutos({ aoFechar }: { aoFechar: () => void }) {
  const t = useT();
  const router = useRouter();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [importando, setImportando] = useState(false);
  const [resumo, setResumo] = useState<ResumoDaImportacao | null>(null);

  async function importar() {
    if (!arquivo) return;
    setImportando(true);
    try {
      const form = new FormData();
      form.append("file", arquivo);
      const res = await fetch("/api/v1/products/import", { method: "POST", body: form });
      const json = (await res.json()) as { data: ResumoDaImportacao } | { error?: { message?: string } };
      if (!res.ok || !("data" in json)) {
        toast.error(("error" in json ? json.error?.message : undefined) ?? t("Não consegui ler essa planilha."));
        return;
      }
      setResumo(json.data);
      router.refresh();
    } catch {
      toast.error(t("Não consegui enviar o arquivo."));
    } finally {
      setImportando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !importando && aoFechar()}>
      <DialogContent>
        {resumo ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("Planilha importada")}</DialogTitle>
              <DialogDescription>
                {t("{novos} novos e {atualizados} atualizados, de {linhas} linhas.")
                  .replace("{novos}", String(resumo.criados))
                  .replace("{atualizados}", String(resumo.atualizados))
                  .replace("{linhas}", String(resumo.total_linhas))}
              </DialogDescription>
            </DialogHeader>
            {/* Fica aberto até a pessoa fechar: quem importou 300 produtos precisa
                ler quais linhas foram recusadas e por quê. */}
            <div className="grid gap-3" data-testid="resumo-importacao">
              {resumo.descricoes ? (
                <p data-testid="resumo-descricoes">
                  {t("Descrição escrita pela planilha em {quantidade} produto(s).").replace(
                    "{quantidade}",
                    String(resumo.descricoes),
                  )}
                </p>
              ) : null}
              {resumo.colunas_ignoradas.length > 0 ? (
                <p className="text-text-muted">
                  {t("Não usei estas colunas:")} {resumo.colunas_ignoradas.join(", ")}.
                </p>
              ) : null}
              {resumo.erros.length > 0 ? (
                <div>
                  <p className="font-semibold">{t("Linhas que não entraram:")}</p>
                  <ul className="mt-1 grid gap-1 text-text-muted wrap-anywhere">
                    {resumo.erros.slice(0, 20).map((e) => (
                      <li key={`${e.linha}-${e.motivo}`}>
                        {t("Linha")} {e.linha}: {e.motivo}
                      </li>
                    ))}
                  </ul>
                  {resumo.erros.length > 20 ? (
                    <p className="mt-1 text-text-muted">
                      {t("…e mais")} {resumo.erros.length - 20}.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button onClick={aoFechar}>{t("Fechar")}</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("Importar produtos")}</DialogTitle>
              <DialogDescription>
                {t("Um arquivo CSV com código, nome e preço. Quem já existe é atualizado pelo código.")}
              </DialogDescription>
            </DialogHeader>
            <EscolherArquivo
              id="planilha-de-produtos"
              nome={t("Planilha (CSV)")}
              aceita=".csv,text/csv"
              arquivo={arquivo}
              desligado={importando}
              aoEscolher={setArquivo}
            />
            <p className="text-sm text-text-muted" data-testid="formato-da-foto">
              {t(
                "Na coluna foto, cole o link da imagem (JPG ou PNG, até 5 MB). Para até 5 fotos, separe os links com o sinal |. A primeira é a capa.",
              )}
            </p>
            {/* A rota devolve o arquivo com `content-disposition: attachment`: é download, não página. */}
            <a
              href="/api/v1/products/import"
              download="modelo-catalogo.csv"
              data-testid="modelo-planilha"
              className="inline-flex min-h-11 w-fit items-center rounded-sm font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              {t("Baixar planilha de exemplo")}
            </a>
            <DialogFooter>
              <Button variant="outline" disabled={importando} onClick={aoFechar}>
                {t("Cancelar")}
              </Button>
              <Button disabled={!arquivo || importando} onClick={() => void importar()} data-testid="confirmar-importacao">
                {importando ? t("Importando…") : t("Importar")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

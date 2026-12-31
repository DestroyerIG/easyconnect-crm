"use client";

import { useState } from "react";

import { CAMPO, Campo, NOME_DO_CAMPO, Segmento } from "@/components/tela/Campo";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { Liga } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import type { ModoDeEtiqueta } from "@/lib/inbox/marcador-da-conversa";
import { ORIGEM_AGENDA_DO_CELULAR } from "@/lib/leads/origem-do-contato";
import type { ContactOrderBy } from "@/lib/schemas/contacts";
import { cn } from "@/lib/utils";

export interface FiltrosExtras {
  tags: string[];
  tagMode: ModoDeEtiqueta | undefined;
  source: string | undefined;
  pessoais: boolean;
  orderBy: ContactOrderBy;
  orderDir: "asc" | "desc";
  limit: number;
}

export const FILTROS_EXTRAS_VAZIOS: FiltrosExtras = {
  tags: [],
  tagMode: undefined,
  source: undefined,
  pessoais: false,
  orderBy: "last_activity_at",
  orderDir: "desc",
  limit: 20,
};

const TAMANHOS = [20, 50, 100] as const;

/** Etiquetas, origem, pessoais e a ordem da lista: o que não cabe nos filtros prontos. */
export function MaisFiltrosDeContatos({
  valor,
  aoMudar,
  etiquetas,
}: {
  valor: FiltrosExtras;
  aoMudar: (valor: FiltrosExtras) => void;
  etiquetas: readonly string[];
}) {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  const mudar = (parte: Partial<FiltrosExtras>) => aoMudar({ ...valor, ...parte });
  const ligados = valor.tags.length + (valor.source ? 1 : 0) + (valor.pessoais ? 1 : 0);

  const origens: [string, string][] = [
    ["", t("Todas as origens")],
    ["manual", t("Manual")],
    ["whatsapp", "WhatsApp"],
    ["site", t("Site (landing page)")],
    ["nuvemshop", "Nuvemshop"],
    ["import_csv", t("Importado (CSV)")],
    [ORIGEM_AGENDA_DO_CELULAR, t("Agenda do celular")],
    // Os dois valores que a atribuição de anúncio grava (`lib/leads/atribuicao-de-anuncio.ts`).
    ["meta_ads", t("Anúncio da Meta")],
    ["google_ads", t("Anúncio do Google")],
  ];
  const ordens: [string, string][] = [
    ["last_activity_at:desc", t("Atividade mais recente")],
    ["last_activity_at:asc", t("Atividade mais antiga")],
    ["created_at:desc", t("Cadastro mais recente")],
    ["created_at:asc", t("Cadastro mais antigo")],
    ["display_name:asc", t("Nome, de A a Z")],
    ["display_name:desc", t("Nome, de Z a A")],
    ["email:asc", t("E-mail, de A a Z")],
    ["email:desc", t("E-mail, de Z a A")],
    ["phone_number:asc", t("Telefone, crescente")],
    ["phone_number:desc", t("Telefone, decrescente")],
  ];

  return (
    <>
      <button
        type="button"
        data-testid="mais-filtros-de-contatos"
        onClick={() => setAberto(true)}
        className={cn(FILTRO, ligados > 0 && FILTRO_LIGADO)}
      >
        {t("Mais filtros")}
        {ligados > 0 && <span className="tabular-nums"> {ligados}</span>}
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("Filtrar contatos")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            {etiquetas.length > 0 && (
              <div role="group" aria-labelledby="filtro-etiquetas">
                <span id="filtro-etiquetas" className={NOME_DO_CAMPO}>
                  {t("Etiquetas")}
                </span>
                <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
                  {etiquetas.map((tag) => {
                    const ligada = valor.tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={ligada}
                        onClick={() =>
                          mudar({ tags: ligada ? valor.tags.filter((x) => x !== tag) : [...valor.tags, tag] })
                        }
                        className={cn(
                          "min-h-9 rounded-[3px_11px_3px_11px] px-3.5 font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11",
                          ligada ? "bg-cta text-cta-foreground" : "bg-accent-50 hover:bg-cta-leve dark:bg-accent-soft",
                        )}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {valor.tags.length > 1 && (
              <Segmento
                nome={t("Mostrar quem tem")}
                valor={valor.tagMode === "ou" ? "ou" : "e"}
                aoMudar={(modo) => mudar({ tagMode: modo === "ou" ? "ou" : undefined })}
                opcoes={[
                  { valor: "e", nome: t("Todas elas") },
                  { valor: "ou", nome: t("Qualquer uma") },
                ]}
              />
            )}
            <Campo nome={t("De onde veio")} para="filtro-origem">
              <select
                id="filtro-origem"
                className={CAMPO}
                value={valor.source ?? ""}
                onChange={(e) => mudar({ source: e.target.value || undefined })}
              >
                {origens.map(([v, nome]) => (
                  <option key={v} value={v}>
                    {nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo nome={t("Ordem")} para="filtro-ordem">
              <select
                id="filtro-ordem"
                className={CAMPO}
                value={`${valor.orderBy}:${valor.orderDir}`}
                onChange={(e) => {
                  const [orderBy, orderDir] = e.target.value.split(":") as [ContactOrderBy, "asc" | "desc"];
                  mudar({ orderBy, orderDir });
                }}
              >
                {ordens.map(([v, nome]) => (
                  <option key={v} value={v}>
                    {nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Segmento
              nome={t("Contatos por página")}
              valor={String(valor.limit)}
              aoMudar={(n) => mudar({ limit: Number(n) })}
              opcoes={TAMANHOS.map((n) => ({ valor: String(n), nome: String(n) }))}
            />
            <Liga
              id="filtro-pessoais"
              nome={t("Só contatos pessoais")}
              marcado={valor.pessoais}
              aoMudar={(pessoais) => mudar({ pessoais })}
            >
              {t("Quem foi marcado como pessoal fica fora da lista.")}
            </Liga>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => aoMudar(FILTROS_EXTRAS_VAZIOS)}>
              {t("Limpar filtros")}
            </Button>
            <Button onClick={() => setAberto(false)}>{t("Ver contatos")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

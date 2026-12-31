"use client";

import { useState } from "react";
import { toast } from "sonner";

import { ChipDeEtiqueta } from "@/components/tags/ChipDeEtiqueta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { Plus, X } from "@/lib/ui/icons";

import { SecaoDoPainel } from "./SecaoDoPainel";

/**
 * "TAGS DO LEAD" — a seção do protótipo (`sideSec('tags-negocio')`): o chip com
 * o "×" e o "+ Adicionar tag", sobre o lead EM DESTAQUE.
 *
 * Nada de gravação nova: é o `PATCH /api/v1/leads/[id]` que já existe, com
 * `tags_adicionar`/`tags_remover` (união e diferença sobre `crm_leads.tags`, as
 * mesmas tags que a condição de etiqueta das automações lê). Quem só lê vê os
 * chips sem o "×" e sem o botão.
 */
export function TagsDoLead({
  leadId,
  tags,
  podeEditar,
  onSalvo,
}: {
  leadId: string | null;
  tags: string[] | null | undefined;
  podeEditar: boolean;
  onSalvo: () => void;
}) {
  const t = useT();
  const [campoAberto, setCampoAberto] = useState(false);
  const [rascunho, setRascunho] = useState("");
  const [salvando, setSalvando] = useState(false);
  const lista = tags ?? [];

  async function gravar(corpo: { tags_adicionar?: string[]; tags_remover?: string[] }) {
    if (!leadId || salvando) return;
    setSalvando(true);
    try {
      await apiClient.patch(`/api/v1/leads/${leadId}`, corpo);
      onSalvo();
      return true;
    } catch {
      toast.error(t("Não foi possível salvar as etiquetas do negócio."));
      return false;
    } finally {
      setSalvando(false);
    }
  }

  async function adicionar() {
    const tag = rascunho.trim();
    if (!tag) return;
    if (await gravar({ tags_adicionar: [tag] })) {
      setRascunho("");
      setCampoAberto(false);
    }
  }

  return (
    <SecaoDoPainel id="tags-do-lead" testId="inbox-tags-do-lead" titulo={t("Etiquetas do negócio")}>
      {!leadId ? (
        <p className="text-xs text-text-muted">{t("Sem negócio aberto.")}</p>
      ) : (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-1" data-testid="inbox-lead-tags">
            {lista.length === 0 ? (
              <span className="text-xs text-text-muted">{t("Sem etiquetas.")}</span>
            ) : (
              lista.map((tag) => (
                <ChipDeEtiqueta key={tag} tag={tag} className="h-5 gap-1 px-1.5 text-[10px]">
                  {podeEditar ? (
                    <button
                      type="button"
                      onClick={() => void gravar({ tags_remover: [tag] })}
                      disabled={salvando}
                      aria-label={`${t("Remover etiqueta")} ${tag}`}
                      title={t("Remover etiqueta")}
                      className="rounded-sm hover:text-destructive"
                    >
                      <X size={10} weight="bold" aria-hidden />
                    </button>
                  ) : null}
                </ChipDeEtiqueta>
              ))
            )}
            {podeEditar && !campoAberto ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="px-2"
                aria-label={t("Adicionar etiqueta ao negócio")}
                onClick={() => setCampoAberto(true)}
              >
                <Plus size={14} aria-hidden />
                {t("Adicionar etiqueta")}
              </Button>
            ) : null}
          </div>
          {podeEditar && campoAberto ? (
            <div className="flex gap-1">
              <Input
                value={rascunho}
                onChange={(e) => setRascunho(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void adicionar();
                  }
                  if (e.key === "Escape" && !rascunho.trim()) setCampoAberto(false);
                }}
                placeholder={t("Nova etiqueta")}
                maxLength={40}
                disabled={salvando}
                className="h-7 text-xs"
                aria-label={t("Adicionar etiqueta ao negócio")}
                autoFocus
              />
              <Button
                size="sm"
                variant="outline"
                className="h-11 min-w-11 px-2 lg:h-7 lg:min-w-0"
                onClick={() => void adicionar()}
                disabled={salvando || !rascunho.trim()}
                aria-label={t("Adicionar etiqueta")}
              >
                <Plus size={12} aria-hidden />
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </SecaoDoPainel>
  );
}

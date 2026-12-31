"use client";

/**
 * As etiquetas da ficha: cada uma com o "×" de tirar, e "Adicionar", que abre o
 * mesmo campo do "Editar contato". As duas escritas passam pela mesma normalização
 * do filtro da lista. Quem não pode editar vê só as etiquetas.
 */
import { useState } from "react";

import { EtiquetasDoContato } from "@/components/contacts/EtiquetasDoContato";
import { ChipDeEtiqueta } from "@/components/tags/ChipDeEtiqueta";
import { NOME_DO_CAMPO } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useT } from "@/hooks/i18n/useT";
import { useDefinirCorDaEtiqueta } from "@/hooks/tags/useDefinirCorDaEtiqueta";
import { roleAtLeast } from "@/lib/auth/types";
import { normalizarTags } from "@/lib/contacts/tag-normalizada";
import { X } from "@/lib/ui/icons";

interface Props {
  contactId: string;
  tags: string[];
  podeEditar: boolean;
  vocabulario?: readonly string[] | null;
  canonicalTags?: readonly string[] | null;
}

export function EtiquetasDaFicha({ contactId, tags, podeEditar, vocabulario, canonicalTags }: Props) {
  const t = useT();
  const { activeOrg: org } = useAuth();
  const atualizar = useUpdateContact(contactId);
  const { definirCor } = useDefinirCorDaEtiqueta();
  const podeDefinirCor = roleAtLeast(org?.role, "manager");
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<string[]>(tags);
  const [pendente, setPendente] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const encontradas = useContactTagVocabulary(aberto ? (org?.orgId ?? null) : null, busca.trim());

  function abrir() {
    setRascunho(tags);
    setPendente(null);
    setBusca("");
    setAberto(true);
  }

  function tirar(tag: string) {
    atualizar.mutate({ tags: normalizarTags(tags.filter((x) => x !== tag)) });
  }

  async function salvar() {
    try {
      await atualizar.mutateAsync({
        tags: normalizarTags([...rascunho, ...(pendente ? [pendente] : [])]),
      });
      setAberto(false);
    } catch {
      // `useUpdateContact` já mostra o erro da API.
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="etiquetas-da-ficha">
      {tags.length === 0 && !podeEditar && <p className="text-text-muted">{t("Nenhuma etiqueta.")}</p>}
      {tags.map((tag) => (
        <ChipDeEtiqueta key={tag} tag={tag} className="quina-p min-h-10 gap-1.5 px-3 text-[15px] font-semibold">
          {podeEditar && (
            <button
              type="button"
              className="-mr-2 grid size-7 place-items-center rounded-sm opacity-70 hover:opacity-100 disabled:opacity-40"
              aria-label={`${t("Tirar etiqueta")} ${tag}`}
              disabled={atualizar.isPending}
              onClick={() => tirar(tag)}
            >
              <X size={14} weight="bold" aria-hidden />
            </button>
          )}
        </ChipDeEtiqueta>
      ))}
      {podeEditar && (
        <button
          type="button"
          className="quina-p min-h-10 border border-dashed border-accent-300 px-3 font-semibold text-cta-forte hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
          onClick={abrir}
          data-testid="ficha-adicionar-etiqueta"
        >
          {t("Adicionar")}
        </button>
      )}
      {podeEditar && (
        <Dialog open={aberto} onOpenChange={setAberto}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("Etiquetas")}</DialogTitle>
              <DialogDescription>{t("Ajuda a encontrar e a separar campanhas.")}</DialogDescription>
            </DialogHeader>
            <div>
              <label htmlFor="ficha-etiquetas" className={NOME_DO_CAMPO}>
                {t("Etiquetas")}
              </label>
              <EtiquetasDoContato
                inputId="ficha-etiquetas"
                textoVazio=""
                value={rascunho}
                onChange={setRascunho}
                onPendente={setPendente}
                vocabulario={vocabulario}
                canonicalTags={canonicalTags}
                disabled={atualizar.isPending}
                onDefinirCor={podeDefinirCor ? (tag, cor) => void definirCor(tag, cor) : undefined}
                encontradas={encontradas.data}
                onDigitar={setBusca}
                erroNoVocabulario={encontradas.isError}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAberto(false)}
                disabled={atualizar.isPending}
              >
                {t("Cancelar")}
              </Button>
              <Button type="button" onClick={() => void salvar()} disabled={atualizar.isPending}>
                {atualizar.isPending ? t("Salvando…") : t("Salvar")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

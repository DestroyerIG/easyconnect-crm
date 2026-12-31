"use client";

import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { useT } from "@/hooks/i18n/useT";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import type { Contact } from "@/lib/types/contacts";
import { Check } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

/** A lista de "Vários contatos de uma vez": a linha inteira marca e desmarca. */
export function ContatosParaEscolher({
  contacts,
  selecionados,
  aoAlternar,
}: {
  contacts: readonly Contact[];
  selecionados: ReadonlySet<string>;
  aoAlternar: (id: string) => void;
}) {
  const t = useT();
  return (
    <div className="quina overflow-hidden border border-border bg-surface shadow-sm">
      {contacts.map((c) => {
        const nome = rotuloParaAEquipe(c, t);
        const marcado = selecionados.has(c.id);
        return (
          <button
            key={c.id}
            type="button"
            role="checkbox"
            aria-checked={marcado}
            aria-label={`${t("Selecionar contato")} ${nome}`}
            data-testid={`selecionar-contato-${c.id}`}
            onClick={() => aoAlternar(c.id)}
            className={cn(
              "flex w-full items-center gap-3.5 border-b border-border/70 px-5 py-3 text-left last:border-b-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset max-md:px-4",
              marcado ? "bg-cta-leve" : "hover:bg-accent-soft/50",
            )}
          >
            <span
              aria-hidden
              data-caixa=""
              className={cn(
                "grid size-6 flex-none place-items-center rounded-[2px_8px_2px_8px] border-2",
                marcado ? "border-cta bg-cta text-cta-foreground" : "border-border-control bg-surface",
              )}
            >
              {marcado && <Check size={15} weight="bold" />}
            </span>
            <FotoDoContato contato={c} nome={nome} />
            <span className="min-w-0">
              <b className="block font-semibold wrap-anywhere">{nome}</b>
              <small className="block text-sm text-text-muted tabular-nums">
                {c.phone_number ? telefoneCurto(c.phone_number) : (c.email ?? t("Sem telefone"))}
              </small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

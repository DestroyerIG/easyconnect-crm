"use client";

import { ComparacaoDeFichas } from "@/components/contacts/ComparacaoDeFichas";
import { MaisOpcoes } from "@/components/tela/Campo";
import { useCompararFichas } from "@/hooks/contacts/useCompararFichas";
import { useT } from "@/hooks/i18n/useT";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import type { Contact } from "@/lib/types/contacts";
import { cn } from "@/lib/utils";

export type FichaRepetida = Pick<Contact, "id" | "name" | "display_name" | "phone_number"> & {
  email?: string | null;
};

/**
 * Qual das fichas fica. A fusão não tem desfazer, e o erro que precisa pegar é
 * "escolhi a ficha errada": por isso a frase NOMEIA quem fica e quem sai, e
 * muda junto com a escolha, ao lado do botão que junta.
 */
export function EscolherQuemFica({
  fichas,
  principal,
  aoEscolher,
}: {
  fichas: readonly FichaRepetida[];
  principal: string;
  /** Ausente = só leitura, para quem não pode juntar. */
  aoEscolher?: (id: string) => void;
}) {
  const t = useT();
  const par = fichas.length === 2 ? ([fichas[0]!.id, fichas[1]!.id] as [string, string]) : null;
  const contagens = useCompararFichas(par).data?.data.contatos ?? [];

  const contagemDe = (id: string) => {
    const f = contagens.find((x) => x.id === id);
    if (!f) return null;
    return [
      f.negocios > 0 && (f.negocios === 1 ? t("1 negócio") : t("{n} negócios").replace("{n}", String(f.negocios))),
      f.conversas === 1 ? t("1 conversa") : t("{n} conversas").replace("{n}", String(f.conversas)),
    ]
      .filter(Boolean)
      .join(", ");
  };
  const quemFica = fichas.find((f) => f.id === principal);
  const quemSai = fichas.filter((f) => f.id !== principal).map((f) => rotuloDoContato(f, t));

  return (
    <div className="grid gap-3.5">
      <div role="radiogroup" aria-label={t("Escolha qual ficha fica.")} className="grid gap-2.5 sm:grid-cols-2">
        {fichas.map((f) => {
          const fica = f.id === principal;
          return (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={fica}
              disabled={!aoEscolher}
              data-testid={`ficha-que-fica-${f.id}`}
              onClick={() => aoEscolher?.(f.id)}
              className={cn(
                "rounded-[4px_18px_4px_18px] border-[1.5px] p-4 text-left wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
                fica && aoEscolher
                  ? "border-cta bg-accent-50 shadow-[inset_0_0_0_1px_var(--color-cta)] dark:bg-accent-soft"
                  : "border-border-control",
              )}
            >
              <b className="block font-display text-[19px] leading-snug font-semibold">{rotuloDoContato(f, t)}</b>
              <small className="block text-sm text-text-muted">
                {f.phone_number ? telefoneCurto(f.phone_number) : f.email}
              </small>
              <small className="block text-sm text-text-muted">{contagemDe(f.id)}</small>
            </button>
          );
        })}
      </div>
      {aoEscolher && quemFica && (
        <p aria-live="polite">
          {(quemSai.length === 1
            ? t("{fica} fica. {sai} sai da lista, e as mensagens e os negócios passam para quem fica. Não dá para desfazer.")
            : t("{fica} fica. {sai} saem da lista, e as mensagens e os negócios passam para quem fica. Não dá para desfazer.")
          )
            .replace("{fica}", () => rotuloDoContato(quemFica, t))
            .replace("{sai}", () => quemSai.join(", "))}
        </p>
      )}
      {par && (
        <MaisOpcoes nome={t("Ver os dados lado a lado")} testId="fichas-lado-a-lado">
          <ComparacaoDeFichas ids={par} />
        </MaisOpcoes>
      )}
    </div>
  );
}

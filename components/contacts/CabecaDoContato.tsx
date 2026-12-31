"use client";

import { iniciaisDe } from "@/components/agenda/paleta";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { Contact } from "@/lib/types/contacts";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";

/** A foto do contato, ou as iniciais na cor dele. */
export function FotoDoContato({ contato, nome }: { contato: Pick<Contact, "id" | "avatar_updated_at">; nome: string }) {
  return (
    <Avatar className="size-[34px] flex-none rounded-[50%_50%_50%_12px]" aria-hidden>
      {contato.avatar_updated_at ? (
        <AvatarImage
          src={`/api/v1/contacts/${contato.id}/avatar?v=${encodeURIComponent(contato.avatar_updated_at)}`}
          alt=""
        />
      ) : null}
      <AvatarFallback className="rounded-[inherit] text-[12.5px] font-semibold" style={estiloDoAvatar(contato.id)}>
        {iniciaisDe(nome)}
      </AvatarFallback>
    </Avatar>
  );
}

"use client";
import { useSearchParams, useRouter } from "next/navigation";
import { usePermission } from "@/hooks/auth/AuthProvider";
import { useEffect } from "react";
import { DetalheDoCompromisso } from "./DetalheDoCompromisso";
export function EntradaDaAgenda({
  onContext,
  onRemarcar,
  podeRemarcar,
}: {
  onContext: (contact: string, conversation: string) => void;
  onRemarcar?: (id: string) => void;
  /** Só o que está carregado na grade tem a revisão para mudar de horário. */
  podeRemarcar?: (id: string) => boolean;
}) {
  const podeEditar = usePermission("inbox.reply");
  const params = useSearchParams();
  const router = useRouter();
  const contact = params.get("contato");
  const conversation = params.get("conversa");
  // ⚠️ SEMPRE avisa, inclusive quando a rota NÃO traz contexto.
  //
  // Era `if (contact) onContext(...)`, e a guarda era o defeito: quem abria
  // "Marcar compromisso" de dentro de uma conversa e depois ia para a Agenda
  // pelo menu continuava com aquele cliente no painel. A rota mudava
  // (`?contato=` sumia), mas esta é a MESMA rota do App Router — o componente
  // não remonta, só a query muda —, e sem a chamada ninguém contava ao painel
  // que o contexto tinha acabado. Quem decide abrir é o `onContext`, pelo
  // valor de `contact`; aqui é só o recado.
  useEffect(() => {
    onContext(contact ?? "", conversation ?? "");
  }, [contact, conversation, onContext]);
  const aberto = params.get("compromisso");
  // O `?tipo=` escolhido na grade atravessa o fecho do detalhe (#1657): sem ele o
  // F5 seguinte voltava ao primeiro tipo. Os demais parâmetros ficam de fora.
  function fechar() {
    const tipo = params.get("tipo");
    router.replace(tipo ? `/app/agenda?tipo=${encodeURIComponent(tipo)}` : "/app/agenda");
  }
  return (
    <DetalheDoCompromisso
      key={aberto}
      podeEditar={podeEditar}
      id={aberto}
      onClose={fechar}
      onRemarcar={
        onRemarcar && aberto && podeRemarcar?.(aberto)
          ? (id) => {
              fechar();
              onRemarcar(id);
            }
          : undefined
      }
    />
  );
}

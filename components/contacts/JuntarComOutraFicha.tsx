"use client";
/**
 * JuntarComOutraFicha — juntar uma ficha com outra a partir da própria ficha
 * (spec 31, PR A). O operador acha a outra por nome ou telefone, confere os dois
 * cadastros lado a lado e junta com a mesma confirmação nomeada do
 * `MergeDialog`. A porta fica na ficha e só aparece para gestor.
 *
 * A fusão é o mesmo `POST /api/v1/contacts/merge`. O `useMergeContacts` já
 * invalida `["contact", id]` de quem ficou e de quem foi absorvido, então a
 * ficha atual se recarrega sozinha; quando ela própria é a absorvida, este
 * componente leva o operador para a ficha que ficou.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/i18n/useT";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import { useContactList } from "@/hooks/contacts/useContactList";
import { useMergeContacts } from "@/hooks/contacts/useMergeContacts";
import type { Contact } from "@/lib/types/contacts";
import { EscolherQuemFica } from "@/components/contacts/EscolherQuemFica";
import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { CAMPO, Campo } from "@/components/tela/Campo";
import { avisarResultadoDaJuncao } from "@/lib/contacts/avisar-juncao";

type FichaAtual = Pick<Contact, "id" | "name" | "display_name" | "phone_number"> & { email?: string | null };

interface Props {
  contatoAtual: FichaAtual;
  open: boolean;
  onOpenChange: (aberto: boolean) => void;
}

/** O intervalo entre a última tecla e a busca: menos que isso é ruído na rede. */
const ESPERA_DA_BUSCA_MS = 300;

/**
 * A lista só existe quando há um termo: montá-la antes faria a tela carregar a
 * primeira página de contatos sem nenhum pedido de quem opera.
 */
function ResultadosDaBusca({
  busca,
  contatoAtualId,
  onComparar,
}: {
  busca: string;
  contatoAtualId: string;
  onComparar: (c: Contact) => void;
}) {
  const t = useT();
  const q = useContactList({ search: busca, limit: 10 });

  if (q.isLoading) return <Skeleton className="h-16 w-full" />;
  if (q.isError) {
    return <p role="alert" className="text-error-fg">{t("Não foi possível buscar agora.")}</p>;
  }

  // Anonimizada ou já absorvida não é ficha que se junta: a lista já esconde as
  // absorvidas, e a anonimizada sai aqui. Se o servidor deixar passar outra, a
  // própria fusão recusa e a mensagem vem por `showApiError`.
  const candidatos = (q.data?.pages.flatMap((p) => p.data) ?? []).filter(
    (c) => c.id !== contatoAtualId && !c.is_anonymized && !c.is_merged_into,
  );

  if (candidatos.length === 0) {
    return <p className="text-text-muted">{t("Nenhuma ficha encontrada.")}</p>;
  }

  return (
    <ul className="divide-y divide-border/70">
      {candidatos.map((c) => (
        <li key={c.id} className="flex items-center gap-3 py-2.5">
          <FotoDoContato contato={c} nome={rotuloDoContato(c, t)} />
          <span className="min-w-0 flex-1 wrap-anywhere">
            <b className="block font-semibold">{rotuloDoContato(c, t)}</b>
            <small className="block text-sm text-text-muted">
              {c.phone_number ? telefoneCurto(c.phone_number) : c.email}
            </small>
          </span>
          <Button size="sm" variant="outline" onClick={() => onComparar(c)}>
            {t("Comparar")}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function JuntarComOutraFicha({ contatoAtual, open, onOpenChange }: Props) {
  const t = useT();
  const router = useRouter();
  const merge = useMergeContacts();
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [escolhida, setEscolhida] = useState<Contact | null>(null);
  const [principal, setPrincipal] = useState(contatoAtual.id);

  useEffect(() => {
    const h = setTimeout(() => setBusca(termo.trim()), ESPERA_DA_BUSCA_MS);
    return () => clearTimeout(h);
  }, [termo]);

  function fechar(aberto: boolean) {
    if (!aberto) {
      setTermo("");
      setBusca("");
      setEscolhida(null);
      setPrincipal(contatoAtual.id);
    }
    onOpenChange(aberto);
  }

  function comparar(c: Contact) {
    setEscolhida(c);
    // O principal começa na ficha que o operador já está vendo: é o caminho que
    // não muda de tela. Trocar o rádio é a escolha explícita.
    setPrincipal(contatoAtual.id);
  }

  async function juntar() {
    if (!escolhida) return;
    const secundario = principal === contatoAtual.id ? escolhida.id : contatoAtual.id;
    try {
      const res = await merge.mutateAsync({
        primary_contact_id: principal,
        secondary_contact_ids: [secundario],
      });
      avisarResultadoDaJuncao(res.data, t);
      fechar(false);
      // A ficha atual foi absorvida: ela deixou de existir como cadastro, então
      // o operador vai para a ficha que ficou.
      if (secundario === contatoAtual.id) {
        router.push(`/app/contacts/${principal}`);
      }
    } catch {
      /* showApiError já falou no toast */
    }
  }

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{escolhida ? t("São a mesma pessoa?") : t("Juntar com outra ficha")}</DialogTitle>
          <DialogDescription>
            {escolhida ? t("Escolha qual ficha fica.") : t("Procure a ficha que é da mesma pessoa.")}
          </DialogDescription>
        </DialogHeader>
        {escolhida ? (
          <EscolherQuemFica fichas={[contatoAtual, escolhida]} principal={principal} aoEscolher={setPrincipal} />
        ) : (
          <div className="grid gap-3">
            <Campo nome={t("Buscar")} para="juntar-busca">
              <input
                id="juntar-busca"
                type="search"
                autoComplete="off"
                autoFocus
                className={CAMPO}
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder={t("Nome ou telefone")}
              />
            </Campo>
            {busca.length >= 2 && (
              <ResultadosDaBusca busca={busca} contatoAtualId={contatoAtual.id} onComparar={comparar} />
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => (escolhida ? setEscolhida(null) : fechar(false))}>
            {escolhida ? t("Voltar à busca") : t("Cancelar")}
          </Button>
          {escolhida && (
            <Button onClick={() => void juntar()} disabled={merge.isPending} data-testid="juntar-fichas">
              {merge.isPending ? t("Juntando…") : t("Juntar fichas")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

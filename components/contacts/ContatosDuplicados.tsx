"use client";
/**
 * Contatos repetidos: a mesma pessoa em duas fichas.
 *
 * O produto SUGERE quem fica (`principal_sugerido`, a de atividade mais recente),
 * mas quem decide é a pessoa, na janela "São a mesma pessoa?", com o nome de quem
 * fica e de quem sai escrito ao lado do botão: a fusão não tem desfazer.
 *
 * "São diferentes" só existe no par que o NOME sugeriu. Mesmo telefone, e-mail ou
 * CPF não se dispensa (o servidor recusa com `par_forte`): junta-se as fichas.
 */
import { useState } from "react";
import { toast } from "sonner";

import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { EscolherQuemFica } from "@/components/contacts/EscolherQuemFica";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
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
import { useActiveOrg } from "@/hooks/auth/AuthProvider";
import { useContactDuplicates, type GrupoDuplicado } from "@/hooks/contacts/useContactDuplicates";
import { useDispensarParecido } from "@/hooks/contacts/useDispensarParecido";
import { useMergeContacts } from "@/hooks/contacts/useMergeContacts";
import { useT } from "@/hooks/i18n/useT";
import { ApiError } from "@/lib/api/types";
import { roleAtLeast } from "@/lib/auth/types";
import { avisarResultadoDaJuncao } from "@/lib/contacts/avisar-juncao";
import type { MotivoDeDuplicidade } from "@/lib/contacts/duplicados";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";

function motivoEmPalavras(motivo: MotivoDeDuplicidade, t: (texto: string) => string): string {
  switch (motivo) {
    case "telefone":
      return t("mesmo telefone");
    case "email":
      return t("mesmo e-mail");
    case "telefone_em_conflito":
      return t("telefone que o WhatsApp deixou em conflito");
    case "cpf":
      return t("mesmo CPF");
    case "whatsapp":
      return t("mesma conta de WhatsApp");
    case "nome_parecido":
      return t("nome parecido");
  }
}

/** "São diferentes", com o aviso certo quando o papel não permite. */
function useSaoDiferentes(grupo: GrupoDuplicado) {
  const t = useT();
  const dispensar = useDispensarParecido();
  const [a, b] = grupo.contatos;
  return {
    pendente: dispensar.isPending,
    dispensar: async () => {
      if (!a || !b) return false;
      try {
        await dispensar.mutateAsync([a.id, b.id]);
        toast.success(t("Certo, as duas fichas continuam separadas."));
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) toast.warning(t("Só um gestor pode fazer isso."));
        else showApiError(err);
        return false;
      }
    },
  };
}

function JanelaDeComparar({
  grupo,
  podeJuntar,
  aoFechar,
  aoJuntar,
}: {
  grupo: GrupoDuplicado;
  podeJuntar: boolean;
  aoFechar: () => void;
  aoJuntar: () => void;
}) {
  const t = useT();
  const merge = useMergeContacts();
  const diferentes = useSaoDiferentes(grupo);
  const [principal, setPrincipal] = useState(grupo.principal_sugerido);
  const soPeloNome = grupo.motivos.includes("nome_parecido");

  async function juntar() {
    try {
      const res = await merge.mutateAsync({
        primary_contact_id: principal,
        secondary_contact_ids: grupo.contatos.map((c) => c.id).filter((id) => id !== principal),
      });
      avisarResultadoDaJuncao(res.data, t);
      aoFechar();
      aoJuntar();
    } catch {
      /* showApiError já falou no toast */
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("São a mesma pessoa?")}</DialogTitle>
          <DialogDescription>
            {podeJuntar ? t("Escolha qual ficha fica.") : t("Só um gestor pode juntar as fichas.")}
          </DialogDescription>
        </DialogHeader>
        <EscolherQuemFica
          fichas={grupo.contatos}
          principal={principal}
          aoEscolher={podeJuntar ? setPrincipal : undefined}
        />
        <DialogFooter>
          {podeJuntar && soPeloNome ? (
            <Button
              variant="outline"
              disabled={diferentes.pendente}
              onClick={() => void diferentes.dispensar().then((ok) => ok && aoFechar())}
            >
              {t("São diferentes")}
            </Button>
          ) : (
            <Button variant="outline" onClick={aoFechar}>
              {podeJuntar ? t("Cancelar") : t("Fechar")}
            </Button>
          )}
          {podeJuntar && (
            <Button disabled={merge.isPending} onClick={() => void juntar()} data-testid="juntar-fichas">
              {merge.isPending ? t("Juntando…") : t("Juntar fichas")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinhaRepetida({
  grupo,
  podeJuntar,
  aoJuntar,
}: {
  grupo: GrupoDuplicado;
  podeJuntar: boolean;
  aoJuntar: () => void;
}) {
  const t = useT();
  const diferentes = useSaoDiferentes(grupo);
  const [comparando, setComparando] = useState(false);
  const nomes = grupo.contatos.map((c) => rotuloDoContato(c, t));
  const primeiro = grupo.contatos[0];
  if (!primeiro) return null;

  return (
    <li
      className="flex items-center gap-3.5 border-b border-border/70 px-5 py-3.5 last:border-b-0 max-md:flex-wrap max-md:px-4"
      data-testid={`repetido-${grupo.chave}`}
    >
      <FotoDoContato contato={{ id: primeiro.id }} nome={nomes[0]!} />
      <div className="min-w-0 flex-1 wrap-anywhere">
        {nomes.map((nome, i) => (
          <span key={grupo.contatos[i]!.id}>
            {i > 0 && (i === nomes.length - 1 ? ` ${t("e")} ` : ", ")}
            <b className="font-semibold">{nome}</b>
          </span>
        ))}
        <small className="block text-sm text-text-muted">
          {t("Parecem a mesma pessoa: {motivo}").replace(
            "{motivo}",
            grupo.motivos.map((m) => motivoEmPalavras(m, t)).join(", "),
          )}
        </small>
      </div>
      <div className="flex gap-2.5 max-md:basis-full max-md:*:flex-1">
        {podeJuntar && grupo.motivos.includes("nome_parecido") && (
          <Button size="sm" variant="outline" disabled={diferentes.pendente} onClick={() => void diferentes.dispensar()}>
            {t("São diferentes")}
          </Button>
        )}
        <Button size="sm" onClick={() => setComparando(true)}>
          {t("Comparar")}
        </Button>
      </div>
      {comparando && (
        <JanelaDeComparar
          grupo={grupo}
          podeJuntar={podeJuntar}
          aoFechar={() => setComparando(false)}
          aoJuntar={aoJuntar}
        />
      )}
    </li>
  );
}

export function ContatosDuplicados() {
  const t = useT();
  const q = useContactDuplicates(true);
  // O piso de POST /contacts/merge e da dispensa.
  const podeJuntar = roleAtLeast(useActiveOrg()?.role, "manager");
  const grupos = q.data?.data ?? [];

  return (
    <div className="grid gap-5" data-testid="contatos-duplicados">
      <TopoDaTela
        titulo={t("Contatos repetidos")}
        frase={t("Confira e junte. O histórico dos dois é mantido.")}
        voltar={{ href: "/app/contacts", nome: t("Contatos") }}
      />

      {q.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : q.isError ? (
        <div role="alert" className="quina grid justify-items-start gap-3 border border-border bg-surface p-6">
          <p className="text-error-fg">{t("Não deu para procurar os contatos repetidos.")}</p>
          <Button variant="outline" onClick={() => void q.refetch()}>
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : grupos.length === 0 ? (
        <p className="quina border border-border bg-surface p-6 text-text-muted">
          {t("Nenhum contato repetido. Está tudo certo por aqui.")}
        </p>
      ) : (
        <ul className="quina overflow-hidden border border-border bg-surface shadow-sm">
          {grupos.map((g) => (
            <LinhaRepetida key={g.chave} grupo={g} podeJuntar={podeJuntar} aoJuntar={() => void q.refetch()} />
          ))}
        </ul>
      )}

      {/* O teto da varredura tem voz: sem esta linha, o silêncio leria como "acabou". */}
      {q.data?.meta?.varreu_tudo === false && (
        <p className="text-sm text-text-muted">
          {t("Estes são os repetidos entre os contatos mais antigos. Junte e volte aqui para ver os próximos.")}
        </p>
      )}
      {/* E a opção desligada também (#4138): quem não vê parecidos por nome sabe onde ligar. */}
      {q.data?.meta?.sugestao_por_nome === false && (
        <p className="text-sm text-text-muted" data-testid="sugestao-por-nome-desligada">
          {t("A busca por nomes parecidos está desligada. Para ligar, abra Ajustes e depois Atendimento.")}
        </p>
      )}
    </div>
  );
}

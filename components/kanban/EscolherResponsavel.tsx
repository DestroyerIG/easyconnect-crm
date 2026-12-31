"use client";

import { useQueryClient } from "@tanstack/react-query";

import { EscolhaNaJanela, type OpcaoDaEscolha } from "@/components/tela/EscolhaNaJanela";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useAssignableAgents } from "@/hooks/kanban/useAssignableAgents";
import { chaveDoQuadro } from "@/hooks/kanban/useBoard";
import { useEditLead } from "@/hooks/kanban/useUpdateLead";
import type { BoardData } from "@/lib/kanban/types";
import type { UpdateLeadInput } from "@/lib/schemas/leads";
import type { Lead } from "@/lib/types/leads";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

const NINGUEM = "ninguem";

/**
 * "Quem cuida deste negócio?": pessoas, a IA e ninguém. O aviso é de verdade:
 * a troca vira `lead.assigned`, e `push.handler.ts` avisa quem recebeu.
 */
export function EscolherResponsavel({
  aberto,
  aoFechar,
  lead,
  pipelineId,
}: {
  aberto: boolean;
  aoFechar: () => void;
  lead: Pick<Lead, "id" | "owner_user_id" | "owner_agent_id">;
  pipelineId: string;
}) {
  const t = useT();
  const qc = useQueryClient();
  const editar = useEditLead(pipelineId);
  const { data: pessoas } = useAssignableMembers(aberto);
  const { data: agentes } = useAssignableAgents(aberto);

  // Só o que o quadro já trouxe: sem ele, ou com recorte, não há contagem para mostrar.
  const quadro = aberto ? qc.getQueryData<BoardData>(chaveDoQuadro(pipelineId)) : undefined;
  const abertosDe = (userId: string) =>
    quadro && !quadro.truncado
      ? quadro.leads.filter((l) => l.owner_user_id === userId && (l.status ?? "open") === "open").length
      : 0;
  const detalheDaPessoa = (userId: string) => {
    if (userId === lead.owner_user_id) return t("Responsável agora");
    const n = abertosDe(userId);
    if (n === 0) return undefined;
    return n === 1
      ? t("1 negócio aberto neste funil")
      : t("{n} negócios abertos neste funil").replace("{n}", () => String(n));
  };

  const semNinguem = !lead.owner_user_id && !lead.owner_agent_id;
  const opcoes: OpcaoDaEscolha[] = [
    ...(pessoas ?? []).map((p) => ({
      id: `p:${p.user_id}`,
      nome: rotuloDoMembro(p, t),
      detalhe: detalheDaPessoa(p.user_id),
    })),
    ...(agentes ?? []).map((a) => ({
      id: `a:${a.agent_id}`,
      nome: a.name,
      detalhe: a.agent_id === lead.owner_agent_id ? t("Responsável agora") : t("Assistente de IA"),
    })),
    {
      id: NINGUEM,
      nome: t("Sem responsável"),
      detalhe: semNinguem ? t("Está assim agora") : undefined,
    },
  ];

  function escolher(id: string) {
    let patch: UpdateLeadInput | null;
    if (id === NINGUEM) {
      patch = semNinguem ? null : lead.owner_agent_id ? { owner_agent_id: null } : { owner_user_id: null };
    } else if (id.startsWith("a:")) {
      const agente = id.slice(2);
      // Passar para a IA: o servidor tira a pessoa sozinho.
      patch = agente === lead.owner_agent_id ? null : { owner_agent_id: agente };
    } else {
      const pessoa = id.slice(2);
      patch = pessoa === lead.owner_user_id ? null : { owner_user_id: pessoa };
    }
    if (!patch) return aoFechar();
    if (editar.isPending) return;
    // O erro já vira aviso no hook, e a janela fica aberta para tentar de novo.
    editar.mutate({ leadId: lead.id, patch }, { onSuccess: aoFechar });
  }

  return (
    <EscolhaNaJanela
      testId="escolher-responsavel"
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={t("Quem cuida deste negócio?")}
      frase={t("A pessoa recebe um aviso.")}
      opcoes={opcoes}
      ocupado={editar.isPending}
      aoEscolher={escolher}
    />
  );
}

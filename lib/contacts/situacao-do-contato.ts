/**
 * A situação de um contato numa etiqueta só, da mais urgente para a mais calma:
 * o que impede contato, quem está com a conversa, se já é cliente.
 */
import type { TomDoSelo } from "@/components/tela/Selo";
import type { Contact } from "@/lib/types/contacts";

export interface Situacao {
  tom: TomDoSelo;
  texto: string;
}

export function situacaoDoContato(
  c: Contact,
  {
    eu,
    clientePelaAgenda,
    t,
  }: { eu?: string | null; clientePelaAgenda: boolean; t: (texto: string) => string },
): Situacao {
  if (c.is_anonymized) return { tom: "neutro", texto: t("Dados apagados") };
  if (c.is_blocked) return { tom: "neutro", texto: t("Bloqueado") };
  if (c.is_personal) return { tom: "neutro", texto: t("Pessoal") };

  const a = c.resumo?.atendimento;
  if (a && !a.encerrada) {
    if (a.quem === "aguardando" || a.quem === "ninguem") return { tom: "espera", texto: t("Espera você") };
    if (a.quem === "automatico") return { tom: "ia", texto: t("Com a IA") };
    if (a.quem === "humano") {
      if (a.user_id && a.user_id === eu) return { tom: "equipe", texto: t("Com você") };
      const nome = a.nome?.trim().split(/\s+/)[0];
      return { tom: "equipe", texto: nome ? t("Com {nome}").replace("{nome}", nome) : t("Com a equipe") };
    }
  }
  if (c.resumo?.compras.length || (clientePelaAgenda && c.first_service_at)) {
    return { tom: "ok", texto: t("Cliente") };
  }
  return { tom: "neutro", texto: a ? t("Conversa encerrada") : t("Sem conversa") };
}

/** O que a fita mostra, em palavras: a cor nunca é o único sinal. */
export function quemCuidou(c: Contact, t: (texto: string) => string): string {
  const cores = new Set((c.resumo?.atendimento?.fita ?? []).map((p) => p.cor));
  return [
    cores.has("ia") && t("IA"),
    cores.has("equipe") && t("Equipe"),
    cores.has("esperando") && t("Cliente esperando"),
    cores.has("fechado") && t("Encerrada"),
  ]
    .filter(Boolean)
    .join(", ");
}

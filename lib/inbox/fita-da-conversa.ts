/**
 * A HISTÓRIA DA CONVERSA EM PEDAÇOS — o que a fita da Inbox desenha.
 *
 * Só fatos gravados na linha da conversa entram aqui. Quando não há registro de
 * que a IA atendeu, a fita não desenha o pedaço dela: a cor é informação, e uma
 * fita bonita que inventa um trecho é pior que uma fita curta.
 */
import type { CorDaFita } from "@/components/marca/Fita";
import type { Comando } from "@/lib/inbox/comando-da-conversa";
import { STATUS_ENCERRADOS, duracaoCurtaDaEspera, esperaDaConversa } from "@/lib/inbox/comando-da-conversa";

export interface FatosDaFita {
  status: string;
  assigned_at?: string | null;
  awaiting_since?: string | null;
  last_inbound_at?: string | null;
  last_handoff_at?: string | null;
  service_started_at?: string | null;
  service_closed_at?: string | null;
  created_at?: string | null;
}

export type TrechoDaConversa = "ia" | "esperou" | "espera" | "equipe" | "fechada" | "falta";

export interface PedacoDaConversa {
  trecho: TrechoDaConversa;
  cor: CorDaFita;
  peso: number;
  desde: string | null;
  ate: string | null;
}

const MINUTO = 60_000;

/** Raiz do tempo, com piso e teto: um dia de espera não engole o resto da fita. */
function pesoDoTempo(desde: string | null | undefined, ate: string | Date): number {
  if (!desde) return 3;
  const minutos = (new Date(ate).getTime() - new Date(desde).getTime()) / MINUTO;
  if (!Number.isFinite(minutos)) return 3;
  return Math.min(9, 2 + Math.sqrt(Math.max(0, minutos)));
}

export function pedacosDaConversa(
  c: FatosDaFita,
  quem: Comando["quem"],
  agora: Date,
  /** A lista mostra só quem cuidou; o topo da conversa mostra também a espera que passou e quem falta. */
  completa = false,
): PedacoDaConversa[] {
  const encerrada = STATUS_ENCERRADOS.has(c.status);
  const inicio = c.service_started_at ?? c.created_at ?? null;
  const passagem = c.last_handoff_at ?? null;
  const fim = encerrada ? (c.service_closed_at ?? agora) : agora;
  const pedacos: PedacoDaConversa[] = [];
  const por = (
    trecho: TrechoDaConversa,
    cor: CorDaFita,
    desde: string | null,
    ate: string | Date,
    peso = pesoDoTempo(desde, ate),
  ) =>
    pedacos.push({ trecho, cor, peso, desde, ate: ate instanceof Date ? ate.toISOString() : ate });

  if (quem === "automatico") por("ia", "ia", inicio, fim);
  else if (passagem) por("ia", "ia", inicio, passagem);

  if (quem === "humano") {
    const assumiu = c.assigned_at ?? null;
    if (
      completa &&
      passagem &&
      assumiu &&
      new Date(assumiu).getTime() - new Date(passagem).getTime() >= MINUTO
    ) {
      por("esperou", "esperando", passagem, assumiu);
    }
    por("equipe", "equipe", assumiu, fim);
  } else if (!encerrada && quem !== "automatico") {
    const espera = esperaDaConversa(c);
    por("espera", "esperando", espera, agora);
  }

  if (encerrada && (completa || pedacos.length === 0)) por("fechada", "fechado", null, fim, 3);
  if (completa && !encerrada && quem !== "humano") por("falta", "vazio", null, agora, 2.6);
  return pedacos;
}

/**
 * O texto de cada pedaço no topo da conversa: "Sofia, 2 min", "Espera há 18 min",
 * "Você". Sem o fato gravado, o pedaço fica só com o nome.
 */
export function textoDoPedaco(
  p: PedacoDaConversa,
  quem: { ia: string | null; dono: string | null; minha: boolean; iaConduz: boolean },
  agora: Date,
  t: (texto: string) => string,
): string {
  const duracao = p.desde && p.ate ? duracaoCurtaDaEspera(p.desde, new Date(p.ate), t) : null;
  switch (p.trecho) {
    case "ia": {
      const nome = quem.ia ?? t("IA");
      if (!p.desde || !duracao) return nome;
      if (!quem.iaConduz) return p.ate && duracao !== t("agora") ? `${nome}, ${duracao}` : nome;
      const inicio = new Date(p.desde);
      return inicio.toDateString() === agora.toDateString()
        ? `${nome}, ${t("desde as")} ${String(inicio.getHours()).padStart(2, "0")}:${String(inicio.getMinutes()).padStart(2, "0")}`
        : nome;
    }
    case "esperou":
      return duracao ?? "";
    case "espera":
      return !duracao
        ? t("Esperando")
        : duracao === t("agora")
          ? t("Espera agora")
          : `${t("Espera há")} ${duracao}`;
    case "equipe":
      return quem.minha ? t("Você") : (quem.dono?.split(/\s+/)[0] ?? t("Equipe"));
    case "fechada":
      return t("Fechada");
    case "falta":
      return quem.iaConduz ? t("Equipe") : t("Você");
  }
}

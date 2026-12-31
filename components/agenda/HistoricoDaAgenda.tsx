"use client";

import { isBefore } from "date-fns";
import Link from "next/link";
import * as React from "react";

import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { dataDeParede } from "@/lib/agenda/fuso";
import type { MudancaDoHorario } from "@/lib/agenda/mudancas-do-historico";
import { ROTULO_DA_SITUACAO } from "@/lib/agenda/tipos";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { cn } from "@/lib/utils";

import { dataEHora } from "./hora";
import { iniciaisDe } from "./paleta";
import type { Agendamento, Pessoa, SituacaoDoAgendamento } from "./tipos";

/** Em qual parte do histórico cada linha mora. Cada linha está em uma só. */
export type AbaDoHistorico = "proximos" | "aguardando" | "passados" | "cancelados";
/** Os recortes que atravessam as partes. */
type Filtro = AbaDoHistorico | "tudo" | "remarcados" | "faltas";

/** O RÓTULO vem de `ROTULO_DA_SITUACAO`, que espelha o banco; daqui é só a cor do selo. */
const TOM: Record<SituacaoDoAgendamento, TomDoSelo> = {
  confirmed: "equipe",
  pending: "espera",
  cancelled: "neutro",
  completed: "ok",
  no_show: "espera",
};

function separar(agendamentos: Agendamento[], agora: Date): Record<AbaDoHistorico, Agendamento[]> {
  const vazio: Record<AbaDoHistorico, Agendamento[]> = {
    proximos: [],
    aguardando: [],
    passados: [],
    cancelados: [],
  };
  for (const a of agendamentos) {
    // Cancelado sai das outras abas SEMPRE, mesmo sendo futuro: quem abre
    // "Próximos" está perguntando o que vai acontecer, e um cancelado ali seria
    // uma resposta errada com cara de certa.
    if (a.situacao === "cancelled") {
      vazio.cancelados.push(a);
      continue;
    }
    if (a.situacao === "pending") {
      vazio.aguardando.push(a);
      continue;
    }
    (isBefore(new Date(a.comeca), agora) ? vazio.passados : vazio.proximos).push(a);
  }
  return vazio;
}

const ACAO =
  "min-h-11 font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:text-text-subtle disabled:no-underline md:min-h-9";

/**
 * Histórico da agenda: LISTA, não grade. A grade responde "como está meu dia"; a
 * lista responde "o que aconteceu com esta pessoa".
 *
 * Alimentado pelo CHAMADOR: este componente não busca nada.
 */
export function HistoricoDaAgenda({
  agendamentos,
  pessoas,
  agora,
  fuso,
  mudancas = {},
  onRemarcar,
  onCancelar,
  onRealizado,
  onFaltou,
  onConfirmar,
  className,
}: {
  agendamentos: Agendamento[];
  pessoas: Pessoa[];
  agora: Date;
  /**
   * O fuso RESOLVIDO da organização. Sem ele a lista imprime o relógio do
   * navegador e diverge da grade ao lado — a mesma tela dizendo duas horas
   * para o mesmo compromisso (issue #1362, e2e `:171`).
   */
  fuso: string;
  /** Quem mudou por último e o horário de antes, por compromisso. Falta é normal. */
  mudancas?: Record<string, MudancaDoHorario>;
  onRemarcar?: (id: string) => void;
  onCancelar?: (id: string) => void;
  /**
   * Decisão 17: sem estes dois, `realizado` e `faltou` ficam SEM ESCRITOR.
   * O vocabulário existe no tipo, o banco aceita, e nenhuma tela produz o
   * valor — e o aviso da Central que pede "este atendimento aconteceu?" não
   * tem para onde mandar o clique. Campo sem escritor é o mesmo defeito de
   * evento sem consumidor, visto do outro lado.
   */
  onRealizado?: (id: string) => void;
  onFaltou?: (id: string) => void;
  /**
   * O MESMO defeito da Decisão 17, na transição de cima: `pending → confirmed`
   * tem rota (`PATCH` aceita `status: "confirmed"`), tem regra (`lib/agenda/laco.ts`)
   * e tem escritor pela IA (`crm_confirm_appointment`) — e NENHUM pela tela.
   *
   * Consequência: num negócio que escolheu "uma pessoa aprova cada horário"
   * (`requires_confirmation`), o pedido chega na aba certa e a equipe não tem
   * como dizer sim. Ou o cliente responde no WhatsApp e a IA confirma, ou o
   * prazo vence e `agenda-expira-pendentes` cancela. Quem aprova é todo mundo
   * menos quem deveria.
   */
  onConfirmar?: (id: string) => void;
  className?: string;
}) {
  const locale = useLocaleDeData();
  const t = useT();
  const [filtro, setFiltro] = React.useState<Filtro>("tudo");
  const [busca, setBusca] = React.useState("");
  const grupos = React.useMemo(() => separar(agendamentos, agora), [agendamentos, agora]);

  const doFiltro: Record<Filtro, Agendamento[]> = {
    tudo: [...grupos.aguardando, ...grupos.proximos, ...[...grupos.passados].reverse(), ...grupos.cancelados],
    ...grupos,
    remarcados: agendamentos.filter((a) => mudancas[a.id]?.antes),
    faltas: agendamentos.filter((a) => a.situacao === "no_show"),
  };
  const termo = semAcento(busca.trim());
  const linhas = termo
    ? doFiltro[filtro].filter((a) => semAcento(`${a.titulo} ${a.quemSeraAtendido ?? ""} ${a.tipo ?? ""}`).includes(termo))
    : doFiltro[filtro];

  const parteDe = (a: Agendamento): AbaDoHistorico =>
    a.situacao === "cancelled"
      ? "cancelados"
      : a.situacao === "pending"
        ? "aguardando"
        : isBefore(new Date(a.comeca), agora)
          ? "passados"
          : "proximos";
  const quando = (iso: string) => dataEHora(dataDeParede(new Date(iso), fuso), t, locale);
  const horario = (a: Agendamento) => {
    const antes = mudancas[a.id]?.antes;
    const agoraEm = quando(a.comeca);
    if (!antes) return agoraEm;
    return t("De {antes} para {depois}").replace("{antes}", quando(antes)).replace("{depois}", agoraEm);
  };
  const quemMudou = (a: Agendamento) => {
    const quem = mudancas[a.id]?.quem;
    if (quem === "ia") return t("IA");
    if (quem === "cliente") return t("Cliente");
    if (quem === "equipe") return t("Equipe");
    if (quem === "sistema") return t("Automático");
    return a.marcadoPelaIa ? t("IA") : null;
  };
  const oQueHouve = (a: Agendamento) => {
    if (mudancas[a.id]?.antes && (a.situacao === "confirmed" || a.situacao === "pending")) {
      return <Selo tom={mudancas[a.id]?.quem === "ia" ? "ia" : "equipe"}>{t("Remarcado")}</Selo>;
    }
    return <Selo tom={TOM[a.situacao]}>{t(ROTULO_DA_SITUACAO[a.situacao])}</Selo>;
  };

  const acoes = (a: Agendamento) => {
    const parte = parteDe(a);
    if (parte === "cancelados") return null;
    if (parte === "passados") {
      // Só enquanto o resultado não foi registrado.
      if (a.situacao === "completed" || a.situacao === "no_show") return null;
      return (
        <div className="flex gap-4 md:justify-end">
          <button type="button" className={ACAO} data-testid={`realizado-${a.id}`} disabled={!onRealizado} onClick={() => onRealizado?.(a.id)}>
            {t("Veio")}
          </button>
          <button type="button" className={ACAO} data-testid={`faltou-${a.id}`} disabled={!onFaltou} onClick={() => onFaltou?.(a.id)}>
            {t("Não veio")}
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-wrap gap-x-4 md:justify-end">
        {parte === "aguardando" && (
          <button type="button" className={ACAO} data-testid={`confirmar-${a.id}`} disabled={!onConfirmar} onClick={() => onConfirmar?.(a.id)}>
            {t("Confirmar")}
          </button>
        )}
        <button type="button" className={ACAO} data-testid={`remarcar-${a.id}`} disabled={!onRemarcar} onClick={() => onRemarcar?.(a.id)}>
          {t("Remarcar")}
        </button>
        <button type="button" className={ACAO} data-testid={`cancelar-${a.id}`} disabled={!onCancelar} onClick={() => onCancelar?.(a.id)}>
          {t("Cancelar")}
        </button>
      </div>
    );
  };

  const filtros: { id: Filtro; nome: string; quantos: number }[] = [
    { id: "tudo", nome: t("Tudo"), quantos: doFiltro.tudo.length },
    { id: "aguardando", nome: t("Falta confirmar"), quantos: grupos.aguardando.length },
    { id: "proximos", nome: t("Próximos"), quantos: grupos.proximos.length },
    { id: "passados", nome: t("Passados"), quantos: grupos.passados.length },
    { id: "remarcados", nome: t("Remarcados"), quantos: doFiltro.remarcados.length },
    { id: "cancelados", nome: t("Cancelados"), quantos: grupos.cancelados.length },
    { id: "faltas", nome: t("Faltas"), quantos: doFiltro.faltas.length },
  ];

  return (
    <div data-testid="historico-da-agenda" data-aba={filtro} className={cn("grid gap-4", className)}>
      <FiltrosDaTela
        busca={busca}
        aoBuscar={setBusca}
        rotuloDaBusca={t("Buscar no histórico")}
        filtros={filtros}
        atual={filtro}
        aoEscolher={setFiltro}
        rotuloDosFiltros={t("Situação do compromisso")}
      />
      {linhas.length === 0 ? (
        <p data-testid="historico-vazio" className="quina border border-border bg-surface p-6 text-text-muted">
          {termo ? t("Nenhum horário encontrado.") : null}
          {!termo && filtro === "tudo" ? t("Nenhum horário marcado ainda.") : null}
          {!termo && filtro === "proximos" ? t("Nada marcado daqui para a frente.") : null}
          {!termo && filtro === "aguardando" ? t("Ninguém esperando confirmação.") : null}
          {!termo && filtro === "passados" ? t("Ainda não há atendimentos concluídos.") : null}
          {!termo && filtro === "cancelados" ? t("Nenhum cancelamento.") : null}
          {!termo && filtro === "remarcados" ? t("Nenhum horário remarcado.") : null}
          {!termo && filtro === "faltas" ? t("Nenhuma falta.") : null}
        </p>
      ) : (
        <TabelaDaTela
          rotulo={t("Histórico da agenda")}
          linhas={linhas}
          chave={(a) => a.id}
          testIdDaLinha={(a) => `linha-${a.id}`}
          colunas={[
            {
              nome: t("Cliente"),
              celula: (a) => {
                // Nome e título são DADO DO OPERADOR; só o que falta é rótulo nosso.
                const nome = a.quemSeraAtendido ?? (a.titulo || t("Compromisso pessoal"));
                const oQue = a.quemSeraAtendido ? a.titulo || a.tipo : a.tipo;
                return (
                  <Link href={`/app/agenda?compromisso=${a.id}`} className="group flex items-center gap-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden">
                    <span
                      aria-hidden
                      style={estiloDoAvatar(a.quemSeraAtendido ?? a.id)}
                      className="grid size-[34px] flex-none place-items-center rounded-[50%_50%_50%_12px] text-xs font-semibold"
                    >
                      {iniciaisDe(nome)}
                    </span>
                    <span className="min-w-0">
                      <b className="block font-semibold underline-offset-4 group-hover:underline">{nome}</b>
                      {oQue && oQue !== nome ? <span className="block text-sm text-text-muted">{oQue}</span> : null}
                    </span>
                  </Link>
                );
              },
            },
            { nome: t("O que houve"), celula: oQueHouve },
            { nome: t("Horário"), celula: horario },
            { nome: t("Com quem"), celula: (a) => pessoas.find((p) => p.id === a.responsavelId)?.nome ?? null },
            { nome: t("Quem mudou"), celula: quemMudou },
            { nome: t("Ações"), soLeitor: true, celula: acoes },
          ]}
        />
      )}
    </div>
  );
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Fita, TOM_DA_FITA, type CorDaFita } from "@/components/marca/Fita";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { listaAgendamentos } from "@/lib/agenda/consulta";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { lerRespostasDoDia, montarFita, type FitaDoDia, type QuemNaFita } from "@/lib/hoje/fita-do-dia";
import { traduzir } from "@/lib/i18n/dicionario";
import { logger } from "@/lib/logger";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { lerOperacaoDaSessao } from "@/lib/operacao/ler-para-a-sessao";
import { duracaoCurta, horaCurtaNoFuso, minutosDeEspera } from "@/lib/operacao/regras";
import { createClient } from "@/lib/supabase/server";

import { AtualizarSozinha } from "./_components/AtualizarSozinha";
import { MetaDeHoje } from "./_components/MetaDeHoje";
import { SugestoesDaIa } from "./_components/SugestoesDaIa";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hoje" };

const COR: Record<QuemNaFita, CorDaFita> = {
  ia: "ia",
  equipe: "equipe",
  esperando: "esperando",
  parado: "fechado",
  a_seguir: "vazio",
};

/** O zero e o um têm frase própria. */
const POR_EXTENSO = ["", "", "Duas", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"];

/** Só as situações que valem horário marcado: cancelado e falta não ocupam o dia. */
const HORARIO_VIVO = new Set(["pending", "confirmed", "completed"]);

const CARTAO = "quina border border-border bg-surface p-5 shadow-sm lg:p-6";
const TITULO = "font-display text-[22px] leading-tight font-semibold";
const LINK = "text-sm font-semibold text-cta-forte underline-offset-4 hover:underline";

function iniciais(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => [...p][0] ?? "")
    .join("")
    .toUpperCase();
}

/**
 * HOJE, a tela de entrada: quem espera resposta, o que a IA pede para decidir, a
 * agenda e a meta, com o dia desenhado na fita.
 *
 * Tudo sai pela RLS da sessão. Cada bloco só aparece para quem alcança a tela dele.
 * Agenda e fita que não puderem ser lidas dizem isso no lugar delas; o resto da
 * tela continua.
 */
export default async function HojePage() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const t = (texto: string) => traduzir(texto, user.idioma);
  const dono = user.is_platform_admin && !user.support;
  const alcanca = new Set<string>(
    destinosDaInterface(
      org.interface_settings,
      dono,
      org.role,
      org.modulos_ligados ?? [],
      org.capacidades_ligadas ?? [],
    ).map((d) => d.href),
  );
  if (!alcanca.has("/app/hoje")) redirect("/app");

  const r = await lerOperacaoDaSessao(org.orgId, null);
  if (!r.ok) redirect("/app/inbox");
  const { operacao } = r;
  const agora = new Date(operacao.lido_em);

  const db = await createClient();
  const semLeitura = (oque: string) => (erro: unknown) => {
    logger.warn(`hoje: ${oque} não pôde ser lida`, { erro: erro instanceof Error ? erro.message : String(erro) });
    return null;
  };
  const [lidas, agenda] = await Promise.all([
    lerRespostasDoDia(db, org.orgId, operacao.inicio, operacao.fim).catch(semLeitura("fita")),
    alcanca.has("/app/agenda")
      ? listaAgendamentos(db, org.orgId, { de: operacao.inicio, ate: operacao.fim, limite: 100 }).catch(
          semLeitura("agenda"),
        )
      : null,
  ]);

  const esperando = [...operacao.aguardando].sort((a, b) =>
    (a.esperando_desde ?? "9").localeCompare(b.esperando_desde ?? "9"),
  );
  const fita: FitaDoDia | null = lidas
    ? montarFita({
        inicio: operacao.inicio,
        fim: operacao.fim,
        agora,
        respostas: lidas.respostas,
        esperas: esperando.flatMap((c) => (c.esperando_desde ? [c.esperando_desde] : [])),
        parcial: lidas.parcial,
      })
    : null;

  const horaAgora = horaCurtaNoFuso(agora, operacao.fuso);
  const h = Number(horaAgora.slice(0, 2));
  const saudacao = t(h < 5 || h >= 18 ? "Boa noite" : h < 12 ? "Bom dia" : "Boa tarde");
  const primeiroNome = user.full_name?.trim().split(/\s+/)[0];
  const n = esperando.length;
  const mais = operacao.truncado.includes("aguardando") ? "+" : "";
  // Por extenso até dez, como se fala; daí para cima o número se lê melhor.
  const quantos = !mais && n <= 10 ? t(POR_EXTENSO[n] ?? "") : `${n}${mais}`;
  const espera =
    n === 0
      ? t("Ninguém está esperando resposta.")
      : n === 1
        ? t("Uma pessoa espera por você.")
        : t("{n} pessoas esperam por você.").replace("{n}", quantos);

  const piso = fita?.parcial ? "+" : "";
  const legenda = fita
    ? [
        { cor: "ia" as const, texto: t("Respostas da IA"), valor: `${fita.respostasDaIa}${piso}` },
        { cor: "equipe" as const, texto: t("Respostas da equipe"), valor: `${fita.respostasDaEquipe}${piso}` },
        { cor: "esperando" as const, texto: t("Esperando resposta"), valor: `${n}${mais}` },
      ]
    : [];
  const horarios = agenda?.ok ? agenda.agendamentos.filter((a) => HORARIO_VIVO.has(a.situacao)) : null;

  return (
    <div className="tela-cheia" data-testid="tela-hoje">
      <AtualizarSozinha />
      {/* `accent` no claro, e não o grau 600: com marca amarela ou verde o 600 é claro demais
          para o texto branco, e o `accent` já desce até ler bem. */}
      <section className="bg-linear-160 from-accent to-accent-900 to-85% px-4 pt-7 pb-6 text-white lg:px-10 lg:pt-11 lg:pb-9 dark:from-accent-800 dark:to-accent-950">
        <div className="mx-auto max-w-[1344px]">
          {/* Fora do cabeçalho do celular: lá o título é "Hoje", e esta frase é o conteúdo. */}
          <h1
            data-fora-do-topo=""
            className="max-w-[22ch] font-display text-[34px] leading-[1.05] font-semibold text-balance lg:text-[52px]"
          >
            {primeiroNome ? `${saudacao}, ${primeiroNome}.` : `${saudacao}.`} {espera}
          </h1>
          {fita ? (
            <>
              <Fita
                className="fita-no-escuro mt-6 text-sm max-lg:[&>span>span]:hidden [--fita-h:48px] lg:text-[17px] lg:[--fita-h:64px]"
                descricao={`${t("O dia até agora")}: ${legenda.map((l) => `${l.texto}, ${l.valor}`).join("; ")}.`}
                pedacos={fita.pedacos.map((p) => ({
                  cor: COR[p.quem],
                  peso: p.horas,
                  texto:
                    p.horas < 3
                      ? undefined
                      : p.quem === "ia"
                        ? `${t("IA")} ${p.quantidade}`
                        : p.quem === "equipe"
                          ? `${t("Equipe")} ${p.quantidade}`
                          : p.quem === "a_seguir"
                            ? t("A seguir")
                            : p.quem === "parado"
                              ? t("Sem conversa")
                              : undefined,
                }))}
              />
              <div aria-hidden className="relative mt-2 h-5 text-sm text-white/80 tabular-nums">
                <span className="absolute left-0">0h</span>
                {fita.agora > 0.08 && fita.agora < 0.92 ? (
                  <span
                    className="absolute -translate-x-1/2 font-semibold text-white"
                    style={{ left: `${fita.agora * 100}%` }}
                  >
                    {t("Agora")}
                  </span>
                ) : null}
                <span className="absolute right-0">{fita.horas}h</span>
              </div>
              <ul className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-[15px]">
                {legenda.map((l) => (
                  <li key={l.cor} className="flex items-center gap-2">
                    <span aria-hidden className="fita-amostra fita-no-escuro" data-cor={l.cor}>
                      <span className={TOM_DA_FITA[l.cor]} />
                    </span>
                    {l.texto}
                    <strong className="font-display text-lg leading-none font-semibold tabular-nums">{l.valor}</strong>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-5 text-white/85">{t("Não deu para ler as respostas de hoje. Atualize a página.")}</p>
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-[1424px] gap-4 px-4 py-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6 lg:px-10 lg:py-8">
        <div className="grid min-w-0 content-start gap-4 lg:gap-6">
          <section aria-labelledby="hoje-esperando" className={CARTAO} data-testid="hoje-esperando">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="hoje-esperando" className={TITULO}>
                {t("Esperando você")}
              </h2>
              {n > 0 ? (
                <Link href="/app/inbox" prefetch={false} className={LINK}>
                  {t("Ver todas as conversas")}
                </Link>
              ) : null}
            </div>
            {n === 0 ? (
              <p className="mt-3 text-text-muted">
                {t("Quando um cliente precisar de uma pessoa, ele aparece aqui com o tempo de espera.")}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {esperando.slice(0, 5).map((c) => {
                  const nome = c.contato.nome ?? c.contato.telefone ?? c.contato.identidade ?? t("Sem nome");
                  return (
                    <li
                      key={c.conversation_id}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-x-4"
                    >
                      <Avatar className="size-11">
                        <AvatarFallback className="bg-cta-leve font-display text-base font-semibold text-cta-forte">
                          {iniciais(nome)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{nome}</p>
                        {c.resumo ? <p className="line-clamp-2 text-[15px] text-text-muted">{c.resumo}</p> : null}
                      </div>
                      <p className="font-display text-[23px] leading-none font-semibold whitespace-nowrap text-espera-texto tabular-nums">
                        <span className="sr-only">{t("Esperando há")} </span>
                        {duracaoCurta(minutosDeEspera(c.esperando_desde, agora))}
                      </p>
                      <Link
                        href={`/app/inbox?id=${encodeURIComponent(c.conversation_id)}`}
                        prefetch={false}
                        aria-label={`${t("Responder")}: ${nome}`}
                        className="quina-p col-span-3 inline-flex min-h-11 items-center justify-center bg-espera px-5 font-semibold text-espera-foreground no-underline hover:brightness-105 sm:col-span-1"
                      >
                        {t("Responder")}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {alcanca.has("/app/ai/proposals") ? (
            <SugestoesDaIa podeDecidir={ROLE_RANK[org.role] >= ROLE_RANK.agent} cartao={CARTAO} titulo={TITULO} link={LINK} />
          ) : null}
        </div>

        <div className="grid min-w-0 content-start gap-4 lg:gap-6">
          {alcanca.has("/app/agenda") ? (
            <section aria-labelledby="hoje-agenda" className={CARTAO} data-testid="hoje-agenda">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="hoje-agenda" className={TITULO}>
                  {t("Agenda de hoje")}
                </h2>
                <Link href="/app/agenda" prefetch={false} className={LINK}>
                  {t("Abrir a agenda")}
                </Link>
              </div>
              {horarios === null ? (
                <p className="mt-3 text-text-muted">{t("Não deu para ler a agenda de hoje. Atualize a página.")}</p>
              ) : horarios.length === 0 ? (
                <p className="mt-3 text-text-muted">{t("Nenhum horário marcado para hoje.")}</p>
              ) : (
                <ul className="mt-2 divide-y divide-border">
                  {horarios.slice(0, 6).map((a) => (
                    <li key={a.id} className="flex items-baseline gap-4 py-3">
                      <span
                        className={`min-w-[3.4rem] font-display text-xl leading-none font-semibold tabular-nums ${
                          Date.parse(a.terminaEm) < agora.getTime() ? "text-text-subtle" : "text-cta-forte"
                        }`}
                      >
                        {horaCurtaNoFuso(a.iniciaEm, operacao.fuso)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{a.contatoNome ?? a.titulo}</span>
                        {a.contatoNome ? (
                          <span className="block truncate text-[15px] text-text-muted">{a.titulo}</span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {horarios && horarios.length > 6 ? (
                <p className="mt-1 text-[15px] text-text-muted">
                  {t("Mais {n} na agenda.").replace("{n}", String(horarios.length - 6))}
                </p>
              ) : null}
            </section>
          ) : null}
          {alcanca.has("/app/metrics") ? (
            <MetaDeHoje podeDefinir={ROLE_RANK[org.role] >= ROLE_RANK.manager} titulo={TITULO} link={LINK} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { iniciaisDe } from "@/components/agenda/paleta";
import { Fita } from "@/components/marca/Fita";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { DadosEmPares, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo, type TomDoSelo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import type { StatusCanonico } from "@/lib/hotelaria/contrato";
import { diaEMes } from "@/lib/hotelaria/datas-na-tela";
import type { LinhaDoPainel, PainelDoDia } from "@/lib/hotelaria/painel";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";

type Grupo = "chegadas-hoje" | "hospedados" | "saidas-hoje" | "proximos-7-dias" | "sem-contato";

const SITUACAO: Record<StatusCanonico, { nome: string; tom: TomDoSelo }> = {
  pendente: { nome: "A confirmar", tom: "espera" },
  confirmada: { nome: "Confirmada", tom: "ok" },
  hospedada: { nome: "Hospedado", tom: "equipe" },
  finalizada: { nome: "Saiu", tom: "neutro" },
  cancelada: { nome: "Cancelada", tom: "neutro" },
  nao_compareceu: { nome: "Não veio", tom: "neutro" },
};

/** Para onde a linha leva: a conversa do hóspede ou, sem conversa, a ficha dele. */
const destinoDe = (l: LinhaDoPainel) =>
  l.conversa_id ? `/app/inbox?id=${l.conversa_id}` : l.contact_id ? `/app/contacts/${l.contact_id}` : null;

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** O dia dos hotéis: quem chega, quem está e quem sai. Recebe o painel pronto do servidor. */
export function PainelDoDiaNaTela({ painel, podeConfigurar }: { painel: PainelDoDia | null; podeConfigurar: boolean }) {
  const t = useT();
  const router = useRouter();
  const [grupo, setGrupo] = useState<Grupo>("chegadas-hoje");
  const [busca, setBusca] = useState("");

  const topo = (
    <TopoDaTela titulo={t("Hotelaria")} frase={t("Quem chega, quem está hospedado e quem sai hoje.")}>
      {podeConfigurar && (
        <Button asChild>
          <Link href="/app/hotelaria/hoteis">{t("Ver hotéis")}</Link>
        </Button>
      )}
    </TopoDaTela>
  );

  if (painel === null) {
    return (
      <div className="grid gap-5">
        {topo}
        <QuadroDaTela>
          <p role="alert" className="mb-3 text-error-fg">
            {t("Não consegui carregar o dia dos hotéis agora.")}
          </p>
          <Button variant="outline" size="sm" onClick={() => router.refresh()}>
            {t("Tentar de novo")}
          </Button>
        </QuadroDaTela>
      </div>
    );
  }

  if (painel.conexoes.length === 0) {
    return (
      <div className="grid gap-5">
        {topo}
        <QuadroDaTela
          data-testid="hotelaria-painel-vazio"
          titulo={t("Nenhum hotel ainda")}
          frase={
            podeConfigurar
              ? t("Adicione o primeiro para receber as reservas do sistema dele.")
              : t("Peça a um gerente para adicionar o primeiro hotel.")
          }
        >
          {podeConfigurar ? (
            <Button asChild className="mt-3">
              <Link href="/app/hotelaria/hoteis/novo">{t("Novo hotel")}</Link>
            </Button>
          ) : null}
        </QuadroDaTela>
      </div>
    );
  }

  const linhasDe: Record<Grupo, LinhaDoPainel[]> = {
    "chegadas-hoje": painel.chegadasHoje,
    hospedados: painel.hospedados,
    "saidas-hoje": painel.saidasHoje,
    "proximos-7-dias": painel.proximos7Dias,
    "sem-contato": painel.semContatoAlcancavel,
  };
  const termo = semAcento(busca.trim());
  const linhas = linhasDe[grupo].filter(
    (l) => !termo || semAcento(`${l.hospede} ${l.external_id} ${l.quarto ?? ""} ${l.propriedade}`).includes(termo),
  );
  const chegam = painel.chegadasHoje.length;
  const hospedados = painel.hospedados.length;
  const saem = painel.saidasHoje.length;
  const nomeDe = (l: LinhaDoPainel) => l.hospede || t("Reserva {codigo}").replace("{codigo}", () => l.external_id);
  const contagem = (n: number, um: string, varios: string) => (n === 1 ? um : varios.replace("{n}", String(n)));
  const rotuloDaFita = [
    contagem(chegam, t("1 chega"), t("{n} chegam")),
    contagem(hospedados, t("1 hospedado"), t("{n} hospedados")),
    contagem(saem, t("1 sai"), t("{n} saem")),
  ] as const;

  return (
    <div className="grid gap-5">
      {topo}
      <FiltrosDaTela
        busca={busca}
        aoBuscar={setBusca}
        rotuloDaBusca={t("Buscar por hóspede, quarto ou código da reserva")}
        rotuloDosFiltros={t("Quais reservas")}
        atual={grupo}
        aoEscolher={setGrupo}
        filtros={[
          { id: "chegadas-hoje", nome: t("Chegam") },
          { id: "hospedados", nome: t("Hospedados") },
          { id: "saidas-hoje", nome: t("Saem") },
          { id: "proximos-7-dias", nome: t("Próximos 7 dias"), quantos: painel.proximos7Dias.length || undefined },
          { id: "sem-contato", nome: t("Sem contato"), quantos: painel.semContatoAlcancavel.length || undefined },
        ]}
      />

      {chegam + hospedados + saem > 0 ? (
        <div>
          <Fita
            className="h-12"
            descricao={rotuloDaFita.join(", ")}
            pedacos={[
              { cor: "ia", peso: chegam, texto: rotuloDaFita[0] },
              { cor: "equipe", peso: hospedados, texto: rotuloDaFita[1] },
              { cor: "vazio", peso: saem, texto: rotuloDaFita[2] },
            ]}
          />
          <ul aria-hidden className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[15px] font-semibold md:hidden">
            {(["bg-[#18a9ec]", "bg-cta", "bg-[#a9b9e6]"] as const).map((cor, i) => (
              <li key={cor} className="flex items-center gap-2">
                <i className={`h-[9px] w-[18px] [clip-path:polygon(5px_0,100%_0,calc(100%_-_5px)_100%,0_100%)] ${cor}`} />
                {rotuloDaFita[i]}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div data-testid={`hotelaria-painel-${grupo}`} className="grid gap-3">
        {grupo === "sem-contato" && linhas.length > 0 ? (
          <p className="text-text-muted">
            {t("Estas reservas não recebem as mensagens automáticas. Peça o contato ao hotel.")}
          </p>
        ) : null}
        {linhas.length === 0 ? (
          <QuadroDaTela
            titulo={termo ? t("Nada encontrado") : t("Nenhuma reserva aqui")}
            frase={termo ? t("Tente outro nome ou outro filtro.") : t("As reservas aparecem quando o sistema do hotel as envia.")}
          />
        ) : (
          <TabelaDaTela
            rotulo={t("Reservas")}
            linhas={linhas}
            chave={(l) => l.reserva_id}
            testIdDaLinha={(l) => `hotelaria-reserva-${l.reserva_id}`}
            aoAbrir={(l) => {
              const destino = destinoDe(l);
              if (destino) router.push(destino);
            }}
            colunas={[
              {
                nome: t("Hóspede"),
                celula: (l) => {
                  const nome = nomeDe(l);
                  const destino = destinoDe(l);
                  return (
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        style={estiloDoAvatar(l.contact_id ?? l.reserva_id)}
                        className="grid size-[34px] flex-none place-items-center rounded-[50%_50%_50%_12px] text-xs font-semibold"
                      >
                        {iniciaisDe(nome)}
                      </span>
                      <span className="min-w-0">
                        {destino ? (
                          <Link
                            href={destino}
                            className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                          >
                            {nome}
                          </Link>
                        ) : (
                          <span className="font-semibold wrap-anywhere">{nome}</span>
                        )}
                        <span className="block text-sm text-text-muted wrap-anywhere">{l.propriedade}</span>
                      </span>
                    </div>
                  );
                },
              },
              {
                nome: t("Situação"),
                celula: (l) => <Selo tom={SITUACAO[l.status].tom}>{t(SITUACAO[l.status].nome)}</Selo>,
              },
              { nome: t("Quarto"), celula: (l) => l.quarto ?? "" },
              { nome: t("Chegada"), celula: (l) => <span className="tabular-nums">{diaEMes(l.chegada)}</span> },
              { nome: t("Saída"), celula: (l) => <span className="tabular-nums">{diaEMes(l.saida)}</span> },
            ]}
          />
        )}
      </div>

      <div className="grid items-start gap-4 md:grid-cols-2">
        <QuadroDaTela
          data-testid="hotelaria-painel-satisfacao"
          titulo={t("Nota dos hóspedes")}
          frase={t("Nos últimos 30 dias.")}
        >
          <DadosEmPares
            className="mt-3"
            pares={painel.satisfacaoPorHotel.map(
              (s) =>
                [
                  s.nome,
                  s.media === null
                    ? t("sem respostas")
                    : t("{media} de 5, em {n} respostas")
                        .replace("{media}", s.media.toFixed(1).replace(".", ","))
                        .replace("{n}", String(s.respostas)),
                ] as const,
            )}
          />
        </QuadroDaTela>
        <QuadroDaTela
          data-testid="hotelaria-painel-conexoes"
          titulo={t("Sistema de reservas")}
          frase={t("De onde vêm as reservas de cada hotel.")}
        >
          <ul className="mt-3 grid gap-2.5">
            {painel.conexoes.map((c) => (
              <li key={c.propriedade_id} className="flex items-center justify-between gap-3">
                {podeConfigurar ? (
                  <Link
                    className="min-w-0 rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                    href={`/app/hotelaria/hoteis/${c.propriedade_id}`}
                  >
                    {c.nome}
                  </Link>
                ) : (
                  <span className="min-w-0 font-semibold wrap-anywhere">{c.nome}</span>
                )}
                {c.estado === "recebendo" ? (
                  <Selo tom="ok">{t("Recebendo")}</Selo>
                ) : c.estado === "com_falha" ? (
                  <Selo tom="espera">
                    {c.falhas_seguidas === 1
                      ? t("Falhou 1 vez")
                      : t("Falhou {n} vezes").replace("{n}", String(c.falhas_seguidas))}
                  </Selo>
                ) : (
                  <Selo>{t("Nunca recebeu")}</Selo>
                )}
              </li>
            ))}
          </ul>
        </QuadroDaTela>
      </div>
    </div>
  );
}

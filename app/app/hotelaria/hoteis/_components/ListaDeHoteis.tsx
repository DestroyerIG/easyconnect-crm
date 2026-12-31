"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { CorpoDaLista } from "@/components/tela/CorpoDaLista";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

import { nomeDoAdaptador, URL_DOS_HOTEIS, type HotelDaLista } from "./tipos";

export function EstadoDaConexaoDoHotel({ hotel }: { hotel: Pick<HotelDaLista, "estado_da_conexao" | "falhas_seguidas"> }) {
  const t = useT();
  if (hotel.estado_da_conexao === "recebendo") return <Selo tom="ok">{t("Recebendo")}</Selo>;
  if (hotel.estado_da_conexao === "falhando") {
    return (
      <Selo tom="espera">
        {hotel.falhas_seguidas === 1
          ? t("Falhou 1 vez")
          : t("Falhou {n} vezes").replace("{n}", String(hotel.falhas_seguidas))}
      </Selo>
    );
  }
  return <Selo>{t("Nunca recebeu")}</Selo>;
}

/** Os hotéis da empresa e o estado da conexão de cada um. */
export function ListaDeHoteis() {
  const t = useT();
  const router = useRouter();
  const data = useDataEscrita();
  const consulta = useQuery({
    queryKey: ["hotelaria", "hoteis"],
    queryFn: async () => (await apiClient.get<{ data: HotelDaLista[] }>(URL_DOS_HOTEIS)).data,
  });
  const hoteis = consulta.data ?? [];
  const novo = (
    <Button asChild>
      <Link href="/app/hotelaria/hoteis/novo">{t("Novo hotel")}</Link>
    </Button>
  );

  return (
    <div className="grid gap-5">
      <TopoDaTela
        voltar={{ href: "/app/hotelaria", nome: t("Hotelaria") }}
        titulo={t("Hotéis")}
        frase={t("Os hotéis da rede e a ligação com o sistema de reservas de cada um.")}
      >
        {novo}
      </TopoDaTela>
      <CorpoDaLista
        lista={{
          linhas: hoteis as never,
          carregando: consulta.isPending,
          falhou: consulta.isError && !consulta.data,
          recarregar: consulta.refetch as never,
          paginacao: { total: 0 } as never,
        }}
        erro={t("Não consegui carregar os hotéis agora.")}
        vazio={{
          titulo: t("Nenhum hotel ainda"),
          frase: t("Adicione o primeiro para receber as reservas do sistema dele."),
        }}
      >
        <TabelaDaTela
          rotulo={t("Hotéis")}
          linhas={hoteis}
          chave={(h) => h.id}
          aoAbrir={(h) => router.push(`/app/hotelaria/hoteis/${h.id}`)}
          colunas={[
            {
              nome: t("Hotel"),
              celula: (h) => (
                <div className="min-w-0">
                  <Link
                    href={`/app/hotelaria/hoteis/${h.id}`}
                    className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                  >
                    {h.nome}
                  </Link>
                  {h.ativa ? null : <span className="block text-sm text-text-muted">{t("Desativado")}</span>}
                </div>
              ),
            },
            { nome: t("Reservas"), celula: (h) => <EstadoDaConexaoDoHotel hotel={h} /> },
            { nome: t("Conexão"), celula: (h) => nomeDoAdaptador(h.adaptador, t) },
            {
              nome: t("Última leitura"),
              celula: (h) => (h.ultimo_recebimento_em ? data(h.ultimo_recebimento_em, { hora: true, perto: true }) : ""),
            },
          ]}
        />
      </CorpoDaLista>
    </div>
  );
}

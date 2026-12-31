"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

import { AbaConexao } from "./AbaConexao";
import { AbaDados, FORMULARIO_DOS_DADOS } from "./AbaDados";
import { AbaFunilEJornada } from "./AbaFunilEJornada";
import { AbaTradutor } from "./AbaTradutor";
import { URL_DOS_HOTEIS, type HotelDetalhado } from "./tipos";

type Aba = "dados" | "conexao" | "tradutor" | "funil";

/** Um hotel, em quatro partes: dados, reservas, tradutor, funil e automações. */
export function DetalheDoHotel({ id }: { id: string }) {
  const t = useT();
  const data = useDataEscrita();
  const consulta = useQuery({
    queryKey: ["hotelaria", "hotel", id],
    queryFn: async () => (await apiClient.get<{ data: HotelDetalhado }>(`${URL_DOS_HOTEIS}/${id}`)).data,
  });
  const hotel = consulta.data;
  const { refetch } = consulta;
  const recarregar = useCallback(async () => {
    await refetch();
  }, [refetch]);
  const [aba, setAba] = useState<Aba>("dados");
  const [salvando, setSalvando] = useState(false);
  const voltar = { href: "/app/hotelaria/hoteis", nome: t("Hotéis") };

  if (!hotel) {
    return (
      <div className="grid gap-5">
        <TopoDaTela voltar={voltar} titulo={t("Hotel")} />
        {consulta.isError ? (
          <QuadroDaTela>
            <p role="alert" className="mb-3 text-error-fg">
              {t("Não consegui carregar o hotel agora.")}
            </p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t("Tentar de novo")}
            </Button>
          </QuadroDaTela>
        ) : (
          <div role="status" aria-label={t("Carregando…")}>
            <Skeleton className="quina h-64 w-full" />
          </div>
        )}
      </div>
    );
  }

  const ultima = hotel.ultimo_recebimento_em ? data(hotel.ultimo_recebimento_em, { hora: true, perto: true }) : "";
  const frase =
    hotel.estado_da_conexao === "recebendo"
      ? t("Recebendo do sistema de reservas. Última leitura: {quando}.").replace("{quando}", () => ultima)
      : hotel.estado_da_conexao === "falhando"
        ? t("O sistema de reservas está falhando. Veja o motivo em Reservas.")
        : t("Nenhuma reserva chegou do sistema do hotel ainda.");

  return (
    <div className="grid gap-5">
      <TopoDaTela voltar={voltar} titulo={hotel.nome} frase={frase}>
        {aba === "dados" ? (
          <Button type="submit" form={FORMULARIO_DOS_DADOS} disabled={salvando}>
            {salvando ? t("Salvando…") : t("Salvar alterações")}
          </Button>
        ) : null}
      </TopoDaTela>
      <AbasDaTela
        rotulo={t("Partes do hotel")}
        atual={aba}
        aoMudar={setAba}
        abas={[
          { id: "dados", nome: t("Dados") },
          { id: "conexao", nome: t("Reservas") },
          { id: "tradutor", nome: t("Tradutor") },
          { id: "funil", nome: t("Funil e automações") },
        ]}
      />
      {/* Escondida, e não desmontada: trocar de parte não perde o que foi digitado. */}
      <div hidden={aba !== "dados"}>
        <AbaDados hotel={hotel} aoSalvar={recarregar} aoOcupar={setSalvando} />
      </div>
      {aba === "conexao" ? <AbaConexao hotel={hotel} /> : null}
      <div hidden={aba !== "tradutor"}>
        <AbaTradutor hotel={hotel} aoMudar={recarregar} />
      </div>
      {aba === "funil" ? <AbaFunilEJornada hotel={hotel} aoMudar={recarregar} /> : null}
    </div>
  );
}

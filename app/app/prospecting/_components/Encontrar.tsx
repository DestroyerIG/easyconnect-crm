"use client";

import { AbasDaTela } from "@/components/tela/AbasDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";

import { Avisos } from "./Avisos";
import { BuscaNoMaps } from "./BuscaNoMaps";
import { MinhaPlanilha } from "./MinhaPlanilha";
import type { Prospeccao } from "./useProspeccao";

/** As duas portas de entrada de empresas: a busca paga e a lista própria. */
export function Encontrar({ p }: { p: Prospeccao }) {
  const t = useT();
  const parte = p.lugar.passo === "planilha" ? "planilha" : "nova";
  return (
    <div className="grid gap-5">
      <TopoDaTela
        voltar={{ href: "/app/prospecting", nome: t("Prospecção") }}
        titulo={t("Encontrar empresas")}
        frase={t("Ninguém recebe mensagem nesta etapa.")}
      >
        {parte === "planilha" ? (
          <Button variant="outline" onClick={p.planilha.baixarModelo}>
            {t("Baixar modelo")}
          </Button>
        ) : null}
      </TopoDaTela>
      <AbasDaTela
        rotulo={t("Como trazer as empresas")}
        abas={[
          { id: "nova", nome: t("Buscar no Google Maps") },
          { id: "planilha", nome: t("Usar minha planilha") },
        ]}
        atual={parte}
        aoMudar={(id: "nova" | "planilha") => p.ir({ passo: id })}
      />
      <Avisos p={p} />
      {/* Escondida e não desmontada: trocar de aba não apaga o que já foi digitado. */}
      <div hidden={parte !== "nova"}>
        <BuscaNoMaps p={p} visivel={parte === "nova"} />
      </div>
      {parte === "planilha" ? <MinhaPlanilha p={p} /> : null}
    </div>
  );
}

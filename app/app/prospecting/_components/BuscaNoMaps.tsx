"use client";

import { useRef, useState } from "react";

import { CAMPO, Campo, Segmento } from "@/components/tela/Campo";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Liga } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { RAIOS_DA_TELA } from "@/lib/prospecting/area-da-busca";
import { randomId } from "@/lib/random-id";

import { MapaDaBusca, geocodificar, nomeDoPonto, type PontoDoMapa } from "../_mapa-da-busca";
import { JanelaDaChave } from "./JanelaDaChave";
import { Faixa, LIGACAO } from "./Partes";
import type { Prospeccao } from "./useProspeccao";

/** A busca paga no Google Maps, pela cidade ou num raio em volta de um ponto do mapa. */
export function BuscaNoMaps({ p, visivel }: { p: Prospeccao; visivel: boolean }) {
  const t = useT();
  const celular = useTelaDeCelular();
  const searchAttempt = useRef<{ fingerprint: string; id: string } | null>(null);
  const [niche, setNiche] = useState(p.buscaInicial?.niche ?? "");
  const [location, setLocation] = useState(p.buscaInicial?.location ?? "");
  // Busca por ponto e raio no mapa (`area-da-busca.ts`). Desligada: a busca é pelo texto.
  const [usarMapa, setUsarMapa] = useState(false);
  const [centro, setCentro] = useState<PontoDoMapa | null>(null);
  const [raioKm, setRaioKm] = useState<number>(5);
  const [achandoNoMapa, setAchandoNoMapa] = useState(false);
  const [limit, setLimit] = useState(20);
  const [budget, setBudget] = useState(1);
  const [enrich, setEnrich] = useState(true);
  const [avaliarSite, setAvaliarSite] = useState(true);
  const [gerarPrevia, setGerarPrevia] = useState(true);
  const [chaveAberta, setChaveAberta] = useState(false);
  const aceitaArea = p.data?.aceita_area === true;
  const idioma = p.data?.organization_locale ?? "pt-BR";

  async function acharNoMapa() {
    if (location.trim().length < 2) return;
    setAchandoNoMapa(true);
    const ponto = await geocodificar(location.trim(), idioma).catch(() => null);
    setAchandoNoMapa(false);
    if (ponto) setCentro(ponto);
    else p.setError(t("Não achei esse local no mapa. Clique no mapa para marcar o ponto."));
  }

  async function buscar() {
    const area = usarMapa && centro && aceitaArea ? { lat: centro.lat, lon: centro.lon, raio_km: raioKm } : undefined;
    const fingerprint = JSON.stringify([niche, location, area, limit, budget, enrich, avaliarSite, gerarPrevia]);
    if (searchAttempt.current?.fingerprint !== fingerprint)
      searchAttempt.current = { fingerprint, id: randomId() };
    const nova: { id: string | null } = { id: null };
    const pediu = await p.perform(
      {
        action: "search",
        request_id: searchAttempt.current.id,
        search: {
          name: `${niche} · ${location}`.slice(0, 120),
          niche,
          location,
          limit,
          budget_usd: budget,
          enrich,
          avaliar_site: avaliarSite,
          gerar_previa: avaliarSite && gerarPrevia,
          ...(area ? { area } : {}),
        },
      },
      (resposta) => {
        nova.id = (resposta as { data?: { id?: string } } | undefined)?.data?.id ?? null;
        return t("Solicitação registrada. Acompanhe o estado da busca nesta tela.");
      },
    );
    if (!pediu) return;
    searchAttempt.current = null;
    p.setBuscaInicial(null);
    p.ir({ campanha: nova.id });
  }

  return (
    <div className="grid items-start gap-[22px] lg:grid-cols-[minmax(0,420px)_1fr]">
      <QuadroDaTela>
        <form
          id="prospecting-painel-maps"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void buscar();
          }}
        >
          <Campo nome={t("Que tipo de empresa")} para="prospecting-niche">
            <input
              id="prospecting-niche"
              className={CAMPO}
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder={t("Ex.: clínicas de estética")}
              minLength={2}
              maxLength={120}
              required
            />
          </Campo>
          <Campo nome={t("Cidade ou região")} para="prospecting-location">
            <input
              id="prospecting-location"
              className={CAMPO}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t("Ex.: São Paulo, SP")}
              minLength={2}
              maxLength={160}
              required
            />
          </Campo>
          {aceitaArea ? (
            <div className="grid gap-1.5">
              <Segmento
                nome={t("Distância do centro")}
                testId="prospecting-raio"
                valor={usarMapa ? String(raioKm) : "cidade"}
                opcoes={[
                  { valor: "cidade", nome: t("A cidade toda") },
                  ...RAIOS_DA_TELA.map((r) => ({ valor: String(r), nome: `${r} km` })),
                ]}
                aoMudar={(v) => {
                  if (v === "cidade") return setUsarMapa(false);
                  setRaioKm(Number(v));
                  setUsarMapa(true);
                  if (!centro) void acharNoMapa();
                }}
              />
              {usarMapa ? (
                <div className="flex flex-wrap items-center gap-x-4 text-sm text-text-muted">
                  <span>
                    {centro
                      ? t("A busca fica no círculo marcado. O nome do lugar vira o nome da campanha.")
                      : t("Clique no mapa para marcar o centro da busca.")}
                  </span>
                  <button
                    type="button"
                    className={LIGACAO}
                    disabled={achandoNoMapa || location.trim().length < 2}
                    onClick={() => void acharNoMapa()}
                  >
                    {achandoNoMapa ? t("Aguarde…") : t("Achar a cidade no mapa")}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          <Campo nome={t("Até quantas empresas")} para="prospecting-limit">
            <input
              id="prospecting-limit"
              type="number"
              className={CAMPO}
              min={1}
              max={100}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              required
            />
          </Campo>
          <Campo nome={t("Gastar no máximo (US$)")} para="prospecting-budget">
            <input
              id="prospecting-budget"
              type="number"
              className={CAMPO}
              min={0.5}
              max={10}
              step={0.5}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              required
            />
          </Campo>
          <Liga
            id="prospecting-enrich"
            nome={t("Procurar e-mail e redes sociais")}
            marcado={enrich}
            aoMudar={setEnrich}
          >
            {t("O que estiver público no site.")}
          </Liga>
          <Liga
            id="prospecting-avaliar-site"
            nome={t("Olhar o site de cada empresa")}
            marcado={avaliarSite}
            aoMudar={setAvaliarSite}
          >
            {t("Mostra o que falta e dá assunto para a conversa.")}
          </Liga>
          <Liga
            id="prospecting-gerar-previa"
            nome={t("Escrever a primeira mensagem")}
            marcado={avaliarSite && gerarPrevia}
            desligado={!avaliarSite}
            aoMudar={setGerarPrevia}
          >
            {t("Você lê antes de enviar. Usa crédito de IA.")}
          </Liga>
          {p.data && !p.data.configured ? (
            <Faixa
              tom="espera"
              titulo={t("Falta a chave da Apify")}
              acoes={
                <Button type="button" size="sm" onClick={() => setChaveAberta(true)}>
                  {t("Cadastrar a chave")}
                </Button>
              }
            >
              {t("Sem ela a busca não roda. Sua planilha funciona sem chave.")}
            </Faixa>
          ) : null}
          <div>
            <Button
              type="submit"
              className="max-md:w-full"
              disabled={p.busy || !p.data?.configured || (usarMapa && aceitaArea && !centro)}
            >
              {p.busy ? t("Aguarde…") : t("Buscar empresas")}
            </Button>
          </div>
        </form>
      </QuadroDaTela>
      {aceitaArea && visivel && (!celular || usarMapa) ? (
        <MapaDaBusca
          className="rounded-[6px_34px_6px_34px] max-lg:order-first lg:sticky lg:top-4 lg:h-[clamp(280px,42vw,560px)]"
          centro={usarMapa ? centro : null}
          raioKm={raioKm}
          aoEscolherPonto={async (ponto) => {
            setCentro(ponto);
            setUsarMapa(true);
            const nome = await nomeDoPonto(ponto, idioma).catch(() => null);
            if (nome) setLocation(nome.slice(0, 160));
          }}
        />
      ) : aceitaArea ? null : (
        <QuadroDaTela calmo titulo={t("O que acontece")}>
          <p className="text-text-muted">
            {t("A pesquisa usa seu saldo da Apify. A quantidade encontrada pode ser menor que o limite.")}
          </p>
          <p className="mt-2 text-text-muted">
            {t("Depois você escolhe quais empresas ficam, quem fala com elas e o que dizer.")}
          </p>
        </QuadroDaTela>
      )}
      <JanelaDaChave p={p} aberta={chaveAberta} aoFechar={() => setChaveAberta(false)} />
    </div>
  );
}

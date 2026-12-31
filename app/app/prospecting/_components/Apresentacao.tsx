"use client";

import { useState } from "react";

import { CAMPO, Campo } from "@/components/tela/Campo";
import { LinhaDaLista } from "@/components/tela/QuadroDaTela";
import { Liga, SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { X } from "@/lib/ui/icons";

import { JanelaDaChave } from "./JanelaDaChave";
import { LIGACAO } from "./Partes";
import type { Prospeccao } from "./useProspeccao";

export const FORMULARIO_DA_APRESENTACAO = "prospeccao-apresentacao";

/**
 * Quem a IA diz que é e como fala com cada ramo. É da ORGANIZAÇÃO
 * (`organizations.settings.prospeccao`) e a rota grava a fatia INTEIRA: um Salvar só,
 * com tudo o que está na tela, para um pedaço não apagar o outro.
 */
export function Apresentacao({ p }: { p: Prospeccao }) {
  const t = useT();
  const gravada = p.personalizacaoInicial;
  const [nome, setNome] = useState(gravada?.vendedor_nome ?? "");
  const [oQueFaz, setOQueFaz] = useState(gravada?.vendedor_apresentacao ?? "");
  const [diferencial, setDiferencial] = useState(gravada?.vendedor_diferencial ?? "");
  const [ramos, setRamos] = useState<{ ramo: string; palavra: string }[]>(() => {
    const salvos = Object.entries(gravada?.vocabulario ?? {}).map(([ramo, palavra]) => ({ ramo, palavra }));
    return salvos.length > 0 ? salvos : [{ ramo: "", palavra: "" }];
  });
  const [naoPausar, setNaoPausar] = useState(gravada?.nao_pausar_antes_da_primeira_resposta === true);
  const [trocandoChave, setTrocandoChave] = useState(false);

  async function salvar() {
    p.setBusy(true);
    p.setError(null);
    p.setNotice(null);
    try {
      const vocabulario = Object.fromEntries(
        ramos.map((r) => [r.ramo.trim(), r.palavra.trim()]).filter(([ramo, palavra]) => ramo && palavra),
      );
      await apiClient.patch("/api/v1/settings/prospeccao", {
        vendedor_nome: nome.trim() || undefined,
        vendedor_apresentacao: oQueFaz.trim() || undefined,
        vendedor_diferencial: diferencial.trim() || undefined,
        vocabulario,
        nao_pausar_antes_da_primeira_resposta: naoPausar,
      });
      await p.refetch();
      p.setNotice(t("Apresentação salva. Vale para todas as campanhas."));
    } catch (e) {
      p.setError(e instanceof Error ? e.message : t("Não foi possível concluir a operação."));
    } finally {
      p.setBusy(false);
    }
  }

  return (
    <>
      <form
        id={FORMULARIO_DA_APRESENTACAO}
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <SecaoDaTela titulo={t("Quem fala")} frase={t("Assina as mensagens de todas as campanhas.")}>
          <Campo nome={t("Seu nome")} para="prospecting-vendedor-nome">
            <input
              id="prospecting-vendedor-nome"
              className={CAMPO}
              value={nome}
              maxLength={80}
              onChange={(e) => setNome(e.target.value)}
            />
          </Campo>
          <Campo nome={t("O que você faz")} para="prospecting-vendedor-apresentacao">
            <input
              id="prospecting-vendedor-apresentacao"
              className={CAMPO}
              value={oQueFaz}
              maxLength={300}
              onChange={(e) => setOQueFaz(e.target.value)}
            />
          </Campo>
          <Campo nome={t("Diferencial")} para="prospecting-vendedor-diferencial">
            <input
              id="prospecting-vendedor-diferencial"
              className={CAMPO}
              value={diferencial}
              maxLength={300}
              onChange={(e) => setDiferencial(e.target.value)}
            />
          </Campo>
        </SecaoDaTela>

        <SecaoDaTela titulo={t("Como cada ramo fala")} frase={t("A IA usa a palavra que o cliente usa.")}>
          <div role="group" aria-label={t("Como cada ramo fala")} className="grid gap-2.5">
            <div aria-hidden className="grid grid-cols-[1fr_1fr_44px] gap-2.5 font-semibold">
              <span>{t("Ramo")}</span>
              <span>{t("Chama o cliente de")}</span>
            </div>
            {ramos.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_44px] items-center gap-2.5">
                <input
                  className={CAMPO}
                  aria-label={t("Ramo {n}").replace("{n}", () => String(i + 1))}
                  value={r.ramo}
                  maxLength={120}
                  placeholder={t("Ex.: clínica")}
                  onChange={(e) => setRamos(ramos.map((x, j) => (j === i ? { ...x, ramo: e.target.value } : x)))}
                />
                <input
                  className={CAMPO}
                  aria-label={t("Palavra do ramo {n}").replace("{n}", () => String(i + 1))}
                  value={r.palavra}
                  maxLength={120}
                  placeholder={t("Ex.: paciente")}
                  onChange={(e) => setRamos(ramos.map((x, j) => (j === i ? { ...x, palavra: e.target.value } : x)))}
                />
                <button
                  type="button"
                  aria-label={t("Tirar o ramo {n}").replace("{n}", () => String(i + 1))}
                  onClick={() => setRamos(ramos.filter((_, j) => j !== i))}
                  className="grid size-11 place-items-center rounded-full text-text-muted hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>
            ))}
            <div>
              <button
                type="button"
                className={LIGACAO}
                onClick={() => setRamos([...ramos, { ramo: "", palavra: "" }])}
              >
                {t("Adicionar ramo")}
              </button>
            </div>
          </div>
        </SecaoDaTela>

        <SecaoDaTela
          titulo={t("Quando você escreve pelo celular")}
          frase={t("Vale só até a empresa responder pela primeira vez.")}
        >
          <Liga
            id="prospecting-nao-pausar-antes-da-resposta"
            nome={t("Manter a IA ligada")}
            marcado={naoPausar}
            desligado={p.busy}
            aoMudar={setNaoPausar}
          >
            {t("Desligado, a sua mensagem pausa a IA por 60 minutos.")}
          </Liga>
        </SecaoDaTela>
      </form>

      <SecaoDaTela titulo={t("Busca no Google Maps")} frase={t("Usa a sua conta da Apify, que cobra por busca.")}>
        <ul className="m-0 list-none p-0">
          <LinhaDaLista
            titulo={t("Chave da Apify")}
            detalhe={p.data?.configured ? t("Guardada") : t("Ainda não cadastrada")}
            testId="linha-da-chave"
          >
            <Button variant="outline" size="sm" onClick={() => setTrocandoChave(true)}>
              {p.data?.configured ? t("Trocar") : t("Cadastrar")}
            </Button>
          </LinhaDaLista>
        </ul>
      </SecaoDaTela>
      <JanelaDaChave p={p} aberta={trocandoChave} aoFechar={() => setTrocandoChave(false)} />
    </>
  );
}

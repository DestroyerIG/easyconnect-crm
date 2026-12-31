"use client";

import { OrdemDaLista } from "@/components/tela/CorpoDaLista";
import { FILTRO, FILTRO_LIGADO, FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { LinhaDaLista, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { Paginacao } from "@/components/ui/paginacao";
import { useT } from "@/hooks/i18n/useT";
import { FILTROS_DA_LISTA, type FiltroDaLista } from "@/lib/prospecting/filtros-da-lista";
import { cn } from "@/lib/utils";

import { Faixa, Frases, LIGACAO } from "./Partes";
import { fraseDaEmpresa, situacaoDaEmpresa, situacaoDoSite } from "./regras";
import type { Prospeccao } from "./useProspeccao";

/** Filtros da lista: somam (E) e só escondem da vista, não mudam a fila. */
export function FiltrosDeEmpresas({ p }: { p: Prospeccao }) {
  const t = useT();
  const nomes: Record<FiltroDaLista, string> = {
    whatsapp: t("Tem WhatsApp"),
    sem_site: t("Sem site"),
    so_rede_social: t("Só rede social"),
    com_email: t("Com e-mail"),
  };
  return (
    <FiltrosDaTela
      busca={p.procura}
      aoBuscar={p.setProcura}
      rotuloDaBusca={t("Buscar empresa")}
      rotuloDosFiltros={t("Quais empresas")}
      filtros={[{ id: "todas", nome: t("Todas"), quantos: p.antesDosFiltros.length }]}
      atual={p.filtros.size === 0 ? "todas" : ""}
      aoEscolher={() => p.setFiltros(new Set())}
    >
      {FILTROS_DA_LISTA.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={p.filtros.has(f)}
          data-testid={`aba-${f}`}
          className={cn(FILTRO, p.filtros.has(f) && FILTRO_LIGADO)}
          onClick={() =>
            p.setFiltros((atuais) => {
              const proximos = new Set(atuais);
              if (!proximos.delete(f)) proximos.add(f);
              return proximos;
            })
          }
        >
          {nomes[f]} <span className="tabular-nums">{p.contagemDosFiltros[f]}</span>
        </button>
      ))}
      <OrdemDaLista
        ordem={p.ordenar || "recentes"}
        aoMudar={(v) => p.setOrdenar(v === "score" ? "score" : "")}
        opcoes={[
          { valor: "recentes", nome: t("Mais novas primeiro") },
          { valor: "score", nome: t("Mais promissoras primeiro") },
        ]}
      />
    </FiltrosDaTela>
  );
}

/** Quem fica na campanha: a caixa de cada empresa, com o que se sabe do site dela. */
export function ListaDeEscolha({ p }: { p: Prospeccao }) {
  const t = useT();
  const c = p.campaign;
  if (!c) return null;
  const alvo = p.recortada ? p.elegiveisNaVista : p.elegiveis;
  const marcadasNoAlvo = alvo.filter((x) => x.selected !== false).length;
  const ids = alvo.map((x) => x.id);

  return (
    <div className="grid gap-4">
      {p.naFilaPausada ? (
        <p className="text-text-muted">
          {t("Marque ou desmarque quem ainda está na fila. Quem já foi abordado não muda.")}
        </p>
      ) : null}
      {p.naFilaPausada && !p.criaSoNoEnvio ? (
        <Faixa tom="espera" papel="note">
          {t(
            "Esta campanha já criou o contato e o negócio dessas empresas ao começar. Desmarcar só impede o envio: elas continuam no funil.",
          )}
        </Faixa>
      ) : null}
      <FiltrosDeEmpresas p={p} />
      {p.filtros.has("whatsapp") && p.whatsappVerificados === 0 ? (
        <Faixa papel="note">
          {t("Nenhum telefone desta lista foi conferido no WhatsApp ainda. A conferência roda com o módulo de conferir WhatsApp ligado.")}
        </Faixa>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-[22px]">
        <b className="mr-auto" data-testid="quantas-marcadas">
          {t("{n} de {total} marcadas")
            .replace("{n}", () => String(p.marcadas.length))
            .replace("{total}", () => String(p.candidates.length))}
        </b>
        {marcadasNoAlvo < alvo.length ? (
          <button type="button" className={LIGACAO} disabled={p.busy} onClick={() => void p.setSelection(ids, true)}>
            {p.recortada ? t("Marcar as que aparecem") : t("Marcar todas")}
          </button>
        ) : null}
        {marcadasNoAlvo > 0 ? (
          <button type="button" className={LIGACAO} disabled={p.busy} onClick={() => void p.setSelection(ids, false)}>
            {p.recortada ? t("Desmarcar as que aparecem") : t("Desmarcar todas")}
          </button>
        ) : null}
        {p.descartaveis.length > 0 ? (
          <button
            type="button"
            className={LIGACAO}
            disabled={p.busy}
            onClick={() => p.setConfirmandoExclusao(true)}
          >
            {p.descartaveis.length === 1
              ? t("Excluir a desmarcada")
              : t("Excluir as {n} desmarcadas").replace("{n}", () => String(p.descartaveis.length))}
          </button>
        ) : null}
      </div>
      {p.visiveis.length === 0 ? (
        <QuadroDaTela titulo={t("Nada encontrado")} frase={t("Tente outro nome ou outro filtro.")} />
      ) : (
        <ul
          aria-label={t("Empresas da campanha")}
          data-testid="lista-de-escolha"
          className="m-0 list-none rounded-[6px_26px_6px_26px] bg-surface py-1 pr-[18px] pl-2 shadow-sm"
        >
          {p.visiveisDaPagina.map((x) => {
            const site = situacaoDoSite(x.data, p.agora, t);
            const situacao = situacaoDaEmpresa(x, t);
            const pode = p.marcavel(x);
            return (
              <li key={x.id} className="flex items-center gap-1 border-b border-border last:border-b-0">
                {pode ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={x.selected !== false}
                    aria-label={t("Marcar {nome}").replace("{nome}", () => x.data.name)}
                    disabled={p.busy}
                    onClick={() => void p.setSelection([x.id], x.selected === false)}
                    className="group grid size-11 flex-none place-items-center rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-wait"
                  >
                    <span
                      aria-hidden
                      className="grid size-6 place-items-center rounded-[2px_8px_2px_8px] border-2 border-border-control bg-surface group-aria-checked:border-cta group-aria-checked:bg-cta"
                    >
                      <span className="hidden h-1.5 w-3 -translate-y-0.5 -rotate-45 border-b-[3px] border-l-[3px] border-cta-foreground group-aria-checked:block" />
                    </span>
                  </button>
                ) : (
                  <span aria-hidden className="size-11 flex-none" />
                )}
                <ul className="m-0 min-w-0 flex-1 list-none p-0">
                  <LinhaDaLista
                    titulo={x.data.name}
                    detalhe={fraseDaEmpresa(x.data, t)}
                    aoAbrir={() => p.ir({ campanha: c.id, passo: "empresas", empresa: x.id })}
                  >
                    {pode || x.data.whatsapp?.existe === false ? null : (
                      <Selo tom={situacao.tom} className="max-md:hidden">
                        {situacao.nome}
                      </Selo>
                    )}
                    {x.data.whatsapp?.existe === false ? (
                      <Selo>{t("Sem WhatsApp")}</Selo>
                    ) : (
                      <Selo tom={site.tom}>{site.nome}</Selo>
                    )}
                  </LinhaDaLista>
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      {p.visiveis.length > 20 ? <Paginacao {...p.paginacao} /> : null}
      <Frases
        frases={[
          p.semWhatsapp > 0 &&
            (p.semWhatsapp === 1
              ? t("1 empresa não tem WhatsApp e já ficou de fora.")
              : t("{n} empresas não têm WhatsApp e já ficaram de fora.").replace("{n}", () => String(p.semWhatsapp))),
          c.skipped_count > 0 &&
            t("{n} resultados repetidos ou indisponíveis foram desconsiderados.").replace("{n}", () =>
              String(c.skipped_count),
            ),
        ]}
      />
    </div>
  );
}

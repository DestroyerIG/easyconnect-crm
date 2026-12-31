"use client";

import { BOTAO_MAIS } from "@/components/tela/TopoDaTela";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { DotsThree } from "@/lib/ui/icons";

import type { Campaign } from "./regras";
import type { Prospeccao } from "./useProspeccao";

/** O "…" da campanha: o que se faz com ela além do botão principal. */
export function MenuDaCampanha({ p, c }: { p: Prospeccao; c: Campaign }) {
  const t = useT();
  /** Ritmo, oferta e lista só mudam com ela pausada: andando, o clique oferece a pausa. */
  const mudar = (fazer: () => void) =>
    p.podeMudar
      ? fazer
      : () => {
          p.setDepoisDePausar({ fazer });
          p.setConfirmando("pausar");
        };
  const iniciada = !!p.configCompleta && c.status !== "draft";
  const naoConcluida = iniciada && c.status !== "completed";
  const item = "min-h-11";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-so-icone
          data-testid="menu-da-campanha"
          aria-label={t("Mais ações da campanha")}
          disabled={p.busy}
          className={BOTAO_MAIS}
        >
          <DotsThree size={26} weight="bold" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {naoConcluida ? (
          <>
            <DropdownMenuItem className={item} onSelect={mudar(() => p.alternarEdicaoDoRitmo(c))}>
              {t("Mudar o ritmo")}
            </DropdownMenuItem>
            <DropdownMenuItem className={item} onSelect={mudar(() => p.alternarEdicaoDaInstrucao(c))}>
              {t("Mudar a oferta")}
            </DropdownMenuItem>
            {!p.campanhaArquivada ? (
              <DropdownMenuItem className={item} onSelect={mudar(() => p.setAdicionando(c.id))}>
                {t("Adicionar empresas")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              className={item}
              onSelect={mudar(() => p.ir({ campanha: c.id, passo: "empresas" }))}
            >
              {t("Escolher quem fica na fila")}
            </DropdownMenuItem>
          </>
        ) : null}
        {iniciada ? (
          <DropdownMenuItem
            className={item}
            onSelect={c.status === "completed" ? () => p.setConfirmandoMover(c.id) : mudar(() => p.setConfirmandoMover(c.id))}
          >
            {t("Usar a lista em outra")}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          className={item}
          data-testid="baixar-lista"
          disabled={p.candidates.length === 0}
          onSelect={() => p.setBaixarAberto(true)}
        >
          {t("Baixar a lista")}
        </DropdownMenuItem>
        {p.canSelect ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className={item}
              disabled={p.pendentesDeSite === 0}
              onSelect={() =>
                void p.perform({ action: "verificar_sites", id: c.id }, t("Olhei mais alguns sites."))
              }
            >
              {t("Olhar os sites agora ({n})").replace("{n}", () => String(p.pendentesDeSite))}
            </DropdownMenuItem>
            <DropdownMenuItem
              className={item}
              onSelect={() =>
                void p.perform({ action: "completar_fichas", id: c.id }, (resposta) => {
                  const r = (resposta as { data: { completadas: number; faltam: number } }).data;
                  const feito = t("Fichas completadas: {n}.").replace("{n}", () => String(r.completadas));
                  return r.faltam > 0 ? `${feito} ${t("Clique de novo para continuar.")}` : feito;
                })
              }
            >
              {t("Completar as fichas")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className={item}
              disabled={p.desmarcadas.length === 0}
              onSelect={() => p.setMostrarDesmarcadas((v) => !v)}
            >
              {p.mostrarDesmarcadas ? t("Esconder as desmarcadas") : t("Mostrar as desmarcadas")}
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem className={item} onSelect={() => p.setArquivando(c)}>
          {p.campanhaArquivada ? t("Trazer de volta") : t("Arquivar")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

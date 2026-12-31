"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { areasDoTopo, ondeEstou, type AreaId } from "@/lib/navigation/areas-do-topo";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { menuLateral } from "@/lib/navigation/menu-lateral";
import { usePecaDoRodape, type PecaDoRodape } from "@/lib/ui/rodape-ocupado";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";

/**
 * O que a barra OCUPA no rodapé, para a casca descontar (contrato em
 * `lib/ui/rodape-ocupado.tsx`, issue #1305).
 *
 * `distancia: 0` porque ela encosta na borda de baixo — é barra de abas, não
 * painel flutuante.
 *
 * ─── `altura: 0` é deliberado, e contraria o uso normal do contrato ─────────
 *
 * O contrato pede um PISO em `altura` — a conta do próprio CSS da peça, para a
 * reserva valer antes de o navegador medir a caixa. Para esta peça, piso é
 * defeito.
 *
 * Esta barra existe em toda largura e quem a esconde acima de `md` é CSS
 * (`lg:hidden`), não condição de render. Então no laptop ela está no DOM com
 * `display: none` — e `ocupacaoDaPeca` é `distancia + max(altura, medida)`: com
 * `altura: 56`, o `<main>` do desktop perderia 56px de rodapé por uma barra que
 * não está na tela. O Inbox e o quadro do funil, que leem a mesma variável para
 * calcular a própria altura, encolheriam junto.
 *
 * Com zero, quem decide é só a medição: `getBoundingClientRect()` devolve altura
 * 0 para elemento `display: none`, e o hook grava esse zero — porque a peça saiu
 * de vista (ver `saiuDeVista` em `lib/ui/rodape-ocupado.tsx`, #3061) —, então no
 * desktop a reserva fica em 0 e nada encolhe; no celular ela passa a valer o que
 * a barra mede de verdade, incluindo a área segura do iOS, que nenhuma constante
 * aqui saberia prever. E vale nas DUAS direções: quem estreita e volta a alargar
 * a mesma janela (giro do celular, painel do navegador, modo responsivo) não
 * fica com a última medida presa.
 *
 * O custo é um quadro: na primeira pintura do celular a reserva ainda é 0, e o
 * `ResizeObserver` a corrige em seguida. Trocado por reservar espaço errado em
 * toda tela grande, é barato.
 */
export const BARRA_INFERIOR: PecaDoRodape = {
  dono: "components/shell/BarraInferior.tsx",
  distancia: 0,
  altura: 0,
};

/**
 * As abas do celular: Hoje, Conversas, Vendas, Agenda e Mais, nesta ordem. Cada
 * uma só aparece se a pessoa alcança o destino (mesma régua do menu); a quinta,
 * "Mais", é sempre a última e tem o resto.
 */
const ABAS: ReadonlyArray<{
  href: string;
  label: string;
  icone: NomeDoIcone;
  contador?: "fila";
  /** A área do menu do topo que acende a aba: toda tela dela conta. */
  area: AreaId;
  /** Telas da área que não estão no menu (o quadro de um funil, o negócio aberto). */
  irmas?: readonly string[];
}> = [
  { href: "/app/hoje", label: "Hoje", icone: "sun", area: "hoje" },
  { href: "/app/inbox", label: "Conversas", icone: "inbox", contador: "fila", area: "conversas" },
  { href: "/app/kanban", label: "Vendas", icone: "vendas", area: "vendas", irmas: ["/app/pipelines", "/app/leads"] },
  { href: "/app/agenda", label: "Agenda", icone: "agenda", area: "agenda" },
];

/** A tela "Mais" do celular (protótipo `#/mais`). */
const HREF_DO_MAIS = "/app/mais";

/**
 * A aba: ícone em cima, nome embaixo (13px). A atual fica azul e ganha a ponta da
 * fita encostada na borda de cima.
 */
const ABA =
  "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[13px] font-semibold text-text-muted no-underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset aria-[current=page]:text-cta-forte aria-[current=page]:before:absolute aria-[current=page]:before:top-0 aria-[current=page]:before:h-1.5 aria-[current=page]:before:w-11 aria-[current=page]:before:bg-cta aria-[current=page]:before:content-[''] aria-[current=page]:before:[clip-path:polygon(0_0,100%_0,calc(100%_-_5px)_100%,5px_100%)]";

/**
 * Barra de abas do rodapé no celular, igual ao protótipo (`.tabbar`).
 *
 * Nada sobre permissão: cada aba só entra se o destino está na interface de
 * quem vê (`destinosDaInterface`, a régua do menu). A aba "Mais" leva à tela
 * `/app/mais` e fica marcada em toda tela fora das áreas das outras quatro.
 */
export function BarraInferior() {
  const intencao = usePrefetchPorIntencao();
  const t = useT();
  const pathname = usePathname();
  const { user, activeOrg } = useAuth();
  const ancora = usePecaDoRodape(BARRA_INFERIOR);

  const dono = user.is_platform_admin && !user.support;
  const papel = activeOrg?.role ?? null;
  const modulos = activeOrg?.modulos_ligados ?? [];
  const capacidades = activeOrg?.capacidades_ligadas ?? [];
  const visiveis = new Set<string>(
    destinosDaInterface(activeOrg?.interface_settings, dono, papel, modulos, capacidades).map((d) => d.href),
  );
  const grupos = menuLateral(dono, papel, activeOrg?.interface_settings, modulos, capacidades);
  const areaAberta = ondeEstou(areasDoTopo(grupos, visiveis), grupos, pathname).area;
  const abas = ABAS.filter((a) => visiveis.has(a.href));
  const naRota = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const naAba = (aba: (typeof ABAS)[number]) => aba.area === areaAberta || naRota(aba.href) || (aba.irmas ?? []).some(naRota);
  const emAlgumaAba = abas.some(naAba);

  return (
    <nav
      ref={ancora}
      aria-label={t("Navegação rápida")}
      // Âncora de medição para `tests/e2e/celular-cabe-na-tela.spec.ts`.
      data-barra-inferior
      style={{ bottom: BARRA_INFERIOR.distancia }}
      className="fixed inset-x-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
    >
      <ul className="grid h-[65px] grid-cols-5">
        {abas.map((aba) => {
          const aqui = naAba(aba);
          return (
            <li key={aba.href} className="flex min-w-0">
              <Link
                href={aba.href}
                {...intencao(aba.href)}
                aria-current={aqui ? "page" : undefined}
                className={ABA}
              >
                <IconeDoMenu nome={aba.icone} className="size-[22px]" />
                {t(aba.label)}
                {aba.contador === "fila" ? (
                  <span className="absolute top-1.5 left-[calc(50%+6px)] [&>span]:ml-0 [&>span]:h-[18px] [&>span]:min-w-[18px] [&>span]:px-[5px] [&>span]:shadow-[0_0_0_2px_var(--color-surface)]">
                    <ContadorDaFila compacto={false} />
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
        <li className="col-start-5 flex min-w-0">
          <Link
            href={HREF_DO_MAIS}
            {...intencao(HREF_DO_MAIS)}
            title={t("Abrir navegação")}
            aria-current={!emAlgumaAba && pathname.startsWith("/app") ? "page" : undefined}
            className={ABA}
          >
                <IconeDoMenu nome="grade" className="size-[22px]" />
            {t("Mais")}
          </Link>
        </li>
      </ul>
    </nav>
  );
}

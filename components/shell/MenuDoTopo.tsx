"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { ConnectionHealthDot } from "@/components/connections/ConnectionHealthDot";
import { BotaoDoPainelDoModulo, PainelDoModuloProvider } from "@/components/modulo/PainelDoModulo";
import { AlertsBell } from "@/components/shell/AlertsBell";
import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { ContadorDeAlertas } from "@/components/shell/ContadorDeAlertas";
import { ContadorDeComentarios } from "@/components/shell/ContadorDeComentarios";
import { ContadorDeTarefas } from "@/components/shell/ContadorDeTarefas";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { MarcaDoTopo } from "@/components/shell/MarcaDoTopo";
import { PerguntarAoVix } from "@/components/shell/PerguntarAoVix";
import { SearchTrigger } from "@/components/shell/SearchTrigger";
import { TenantSwitcher } from "@/components/shell/TenantSwitcher";
import { useAreasDoMenu } from "@/components/shell/useAreasDoMenu";
import { UserMenu } from "@/components/shell/UserMenu";
import { VersionFooter } from "@/components/shell/VersionFooter";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { useAtalhosDoMenu } from "@/lib/branding/atalhos-contexto";
import { hostDoAtalho } from "@/lib/branding/atalhos-do-menu";
import { CLASSE_DO_ITEM_ATIVO, classeDoGrupo, classeDoItem } from "@/lib/navigation/classes-estaveis";
import { type GrupoDoMenu, type ItemDoMenu } from "@/lib/navigation/menu-lateral";
import { useTelaLarga } from "@/lib/ui/tela-larga";
import { cn } from "@/lib/utils";

type Intencao = ReturnType<typeof usePrefetchPorIntencao>;

/** O número ao lado do nome (fila, avisos, tarefas, comentários) ou a bolinha das conexões. */
function SinalDoItem({ item }: { item: ItemDoMenu }) {
  if (item.saude) return <ConnectionHealthDot />;
  if (item.contador === "fila") return <ContadorDaFila compacto={false} />;
  if (item.contador === "alertas") return <ContadorDeAlertas compacto={false} />;
  if (item.contador === "comentarios") return <ContadorDeComentarios compacto={false} />;
  if (item.contador === "tarefas") return <ContadorDeTarefas compacto={false} />;
  return null;
}

/**
 * Um destino do menu. Ferramenta externa em modo link é outro sistema: `<a>` em
 * nova aba, sem prefetch, e o nome dela é dado da empresa (não passa por `t()`).
 */
export function LinkDoItem({
  item,
  ativo,
  intencao,
  className,
  onNavigate,
  children,
}: {
  item: ItemDoMenu;
  ativo: boolean;
  intencao: Intencao;
  className: string;
  onNavigate?: () => void;
  children?: React.ReactNode;
}) {
  const t = useT();
  if (item.ferramenta === "link") {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        data-ferramenta-externa-link=""
        title={hostDoAtalho(item.href)}
        aria-label={`${item.label} ${t("(abre em nova aba)")}`}
        onClick={onNavigate}
        className={cn(classeDoItem(item.href), className)}
      >
        <span className="min-w-0 truncate">{item.label}</span>
        {children}
      </a>
    );
  }
  return (
    <Link
      href={item.href}
      {...intencao(item.href)}
      aria-current={ativo ? "page" : undefined}
      onClick={onNavigate}
      className={cn(classeDoItem(item.href), ativo && CLASSE_DO_ITEM_ATIVO, className)}
    >
      <span className="min-w-0 truncate">{item.ferramenta ? item.label : t(item.label)}</span>
      <SinalDoItem item={item} />
      {children}
    </Link>
  );
}

const ITEM_DO_PAINEL =
  "flex min-h-9 items-center gap-2 rounded-md px-2.5 text-[15px] text-text no-underline hover:bg-surface-elevated aria-[current=page]:bg-cta-leve aria-[current=page]:font-semibold aria-[current=page]:text-cta-forte";

/** O painel "Tudo": todas as telas que a pessoa alcança, pelos grupos do catálogo. */
function PainelComTudo({
  id,
  grupos,
  hrefAtivo,
  pathname,
  intencao,
  fechar,
}: {
  id: string;
  grupos: readonly GrupoDoMenu[];
  hrefAtivo: string | null;
  pathname: string;
  intencao: Intencao;
  fechar: () => void;
}) {
  const t = useT();
  const atalhos = useAtalhosDoMenu();
  const titulo = "px-2.5 pb-1 font-display text-lg leading-tight font-semibold text-text";
  return (
    <div
      id={id}
      data-testid="menu-tudo"
      className="absolute inset-x-0 top-full z-10 max-h-[min(70vh,calc(100dvh-var(--altura-do-topo)-2rem))] overflow-y-auto border-b border-border bg-surface px-6 py-6 text-text shadow-lg"
    >
      <div className="mx-auto max-w-[1400px] columns-3 gap-8 xl:columns-4">
        {grupos.map(({ group, items }) => (
          <section
            key={group.id}
            aria-labelledby={`nav-grupo-${group.id}`}
            className={cn("nav-grupo mb-6 break-inside-avoid", classeDoGrupo(group.id))}
          >
            <h2 id={`nav-grupo-${group.id}`} className={titulo}>
              {t(group.label)}
            </h2>
            <ul>
              {items.map((item) => (
                <li key={`${item.href}-${item.label}`}>
                  <LinkDoItem
                    item={item}
                    ativo={hrefAtivo === item.href}
                    intencao={intencao}
                    onNavigate={fechar}
                    className={ITEM_DO_PAINEL}
                  />
                </li>
              ))}
              {group.hub ? (
                <li>
                  <Link
                    href={group.hub.href}
                    {...intencao(group.hub.href)}
                    aria-current={pathname === group.hub.href ? "page" : undefined}
                    onClick={fechar}
                    className={cn(
                      classeDoItem(group.hub.href),
                      pathname === group.hub.href && CLASSE_DO_ITEM_ATIVO,
                      ITEM_DO_PAINEL,
                      "font-semibold text-cta-forte",
                    )}
                  >
                    {t(group.hub.label)}
                  </Link>
                </li>
              ) : null}
            </ul>
          </section>
        ))}
        {atalhos.length > 0 ? (
          // Atalhos da instalação (`/admin/marca`): outro sistema, então nova aba,
          // sem prefetch, e o endereço no `title`. O nome é dado, não passa por `t()`.
          <section
            aria-labelledby="nav-grupo-atalhos-externos"
            className="nav-grupo nav-grupo-atalhos-externos mb-6 break-inside-avoid"
          >
            <h2 id="nav-grupo-atalhos-externos" className={titulo}>
              {t("Atalhos")}
            </h2>
            <ul>
              {atalhos.map((atalho) => (
                <li key={atalho.nome}>
                  <a
                    href={atalho.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-atalho-externo=""
                    title={hostDoAtalho(atalho.url)}
                    aria-label={`${atalho.nome} ${t("(abre em nova aba)")}`}
                    onClick={fechar}
                    className={ITEM_DO_PAINEL}
                  >
                    <span className="min-w-0 truncate">{atalho.nome}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      <VersionFooter collapsed={false} onNavigate={fechar} />
    </div>
  );
}

/**
 * O MENU DO COMPUTADOR: uma barra no topo com as áreas e, embaixo, as telas da
 * área aberta. "Tudo" abre o painel com todas as telas.
 *
 * Não decide permissão: `menuLateral()` resolve o que esta pessoa vê, e
 * `areasDoTopo()` só diz em que área cada item fica. No celular quem navega são a
 * `TopBar` e a `BarraInferior`.
 *
 * `sticky`, e nunca `fixed`: a barra ocupa o próprio lugar, e não há segunda
 * medida para discordar. Quem precisa da altura dela lê `--altura-do-topo`.
 */
export function MenuDoTopo() {
  const t = useT();
  const intencao = usePrefetchPorIntencao();
  const { pathname, grupos, areas, aqui, area } = useAreasDoMenu();
  // Controles montados UMA vez: no celular eles moram na `TopBar` e em "Mais".
  // `null` é "ainda não sei" (servidor e hidratação): fica só o espaço.
  const telaLarga = useTelaLarga();

  const idDoPainel = useId();
  const raiz = useRef<HTMLElement>(null);
  const botaoTudo = useRef<HTMLButtonElement>(null);
  // Guarda EM QUE TELA o painel foi aberto: mudou de tela, ele já está fechado.
  const [abertoEm, setAbertoEm] = useState<string | null>(null);
  const aberto = abertoEm === pathname;
  const setAberto = (v: boolean) => setAbertoEm(v ? pathname : null);
  const fechar = () => setAberto(false);
  useEffect(() => {
    if (!aberto) return;
    const noTeclado = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAbertoEm(null);
      botaoTudo.current?.focus();
    };
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbertoEm(null);
    };
    document.addEventListener("keydown", noTeclado);
    document.addEventListener("pointerdown", fora);
    return () => {
      document.removeEventListener("keydown", noTeclado);
      document.removeEventListener("pointerdown", fora);
    };
  }, [aberto]);

  /** A faixa de telas esconde do fim para o começo o que não cabe; a atual nunca some. */
  const faixa = useRef<HTMLUListElement>(null);
  const chave = area?.items.map((i) => i.href).join("|") ?? "";
  useEffect(() => {
    const lista = faixa.current;
    if (!lista || typeof ResizeObserver === "undefined") return;
    const ajustar = () => {
      const itens = Array.from(lista.children) as HTMLElement[];
      itens.forEach((i) => (i.hidden = false));
      for (const i of itens.reverse()) {
        if (lista.scrollWidth <= lista.clientWidth + 1) break;
        if (!i.querySelector('[aria-current="page"]')) i.hidden = true;
      }
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(lista);
    return () => obs.disconnect();
  }, [chave, aqui.href]);

  return (
    // O painel do módulo é `fixed` e fica FORA do `<header>`: um template com
    // `backdrop-filter` no menu o prenderia dentro da barra.
    <PainelDoModuloProvider>
      <header
        ref={raiz}
        data-casca="menu"
        data-casca-lugar="topo"
        className="sticky top-[var(--faixas-de-cima,0px)] z-30 hidden h-[var(--altura-do-topo)] shrink-0 flex-col lg:flex"
      >
        <div
          data-casca="menu-barra"
          className="flex h-16 shrink-0 items-center gap-4 bg-linear-to-r from-accent-900 to-accent-800 px-6 text-white xl:gap-6 dark:from-[color-mix(in_srgb,var(--color-accent-950)_72%,#000)] dark:to-accent-950"
        >
          <Link
            href="/app"
            prefetch={false}
            aria-label={t("Ir para a tela inicial")}
            data-casca="linha-da-logo"
            className="flex min-w-0 shrink-0 items-center text-white no-underline"
          >
            <MarcaDoTopo />
          </Link>
          <nav aria-label={t("Navegação principal")} className="min-w-0">
            <ul className="flex items-stretch">
              {areas.map((a) => {
                const ativa = a.id === area?.id;
                return (
                  <li key={a.id}>
                    <Link
                      href={a.href}
                      {...intencao(a.href)}
                      data-area={a.id}
                      aria-current={ativa ? "true" : undefined}
                      className={cn(
                        "relative flex h-16 items-center font-display text-[17px] font-semibold whitespace-nowrap no-underline",
                        ativa
                          ? "bg-surface px-5 text-text [clip-path:polygon(12px_0,100%_0,calc(100%_-_12px)_100%,0_100%)] xl:px-6"
                          : "px-2.5 text-white/80 hover:text-white xl:px-3.5",
                      )}
                    >
                      {t(a.label)}
                      {a.id === "conversas" ? <ContadorDaFila compacto={false} /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div
            data-casca="menu-controles"
            className={cn("ml-auto flex min-w-0 shrink-0 items-center gap-0.5", telaLarga === null && "invisible")}
          >
            {telaLarga ? (
              <>
                <TenantSwitcher lugar="barra" />
                <SearchTrigger lugar="barra" />
                <AlertsBell lugar="barra" />
                <BotaoDoPainelDoModulo />
                <PerguntarAoVix />
                <UserMenu lugar="barra" />
              </>
            ) : null}
          </div>
        </div>
        <div
          data-casca="menu-painel"
          className="flex h-12 shrink-0 items-stretch gap-2 border-b border-border bg-surface px-6 text-text"
        >
          <nav aria-label={area ? t(area.label) : t("Telas")} className="-ml-3 flex min-w-0 flex-1">
            <ul ref={faixa} className="flex min-w-0 flex-1 items-stretch overflow-hidden">
              {(area?.items ?? []).map((item) => (
                <li key={`${item.href}-${item.label}`} className="flex shrink-0">
                  <LinkDoItem
                    item={item}
                    ativo={aqui.href === item.href}
                    intencao={intencao}
                    className="relative flex items-center gap-1.5 px-3 text-[15px] font-medium whitespace-nowrap text-text-muted no-underline hover:text-text aria-[current=page]:font-semibold aria-[current=page]:text-cta-forte aria-[current=page]:shadow-[inset_0_-3px_0_var(--color-cta-forte)]"
                  />
                </li>
              ))}
            </ul>
          </nav>
          <button
            ref={botaoTudo}
            type="button"
            aria-expanded={aberto}
            aria-controls={idDoPainel}
            onClick={() => setAberto(!aberto)}
            data-testid="abrir-tudo"
            className="flex shrink-0 cursor-pointer items-center gap-1.5 px-2 text-[15px] font-semibold text-cta-forte"
          >
            {t("Tudo")}
            <IconeDoMenu
              nome="down"
              pequeno
              className={cn("transition-transform motion-reduce:transition-none", aberto && "rotate-180")}
            />
          </button>
        </div>
        {aberto ? (
          <PainelComTudo
            id={idDoPainel}
            grupos={grupos}
            hrefAtivo={aqui.href}
            pathname={pathname}
            intencao={intencao}
            fechar={fechar}
          />
        ) : null}
      </header>
    </PainelDoModuloProvider>
  );
}

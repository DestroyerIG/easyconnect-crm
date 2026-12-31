/**
 * AS SETE ÁREAS DO MENU DO TOPO.
 *
 * Quem decide o que EXISTE e o que a pessoa ALCANÇA continua sendo o catálogo e
 * `menuLateral()`. Aqui só se responde "em qual área este item fica", e cada
 * item fica em exatamente uma. Área sem item visível não aparece.
 */
import type { NavGroupId } from "./catalogo";
import { casaComOItem, type GrupoDoMenu, type ItemDoMenu } from "./menu-lateral";
import { NAV_CATALOG } from "./catalogo";

export type AreaId =
  | "hoje"
  | "conversas"
  | "vendas"
  | "agenda"
  | "ia"
  | "resultados"
  | "modulos"
  | "ajustes";

const AREAS: ReadonlyArray<{ id: AreaId; label: string }> = [
  { id: "hoje", label: "Hoje" },
  { id: "conversas", label: "Conversas" },
  { id: "vendas", label: "Vendas" },
  { id: "agenda", label: "Agenda" },
  { id: "ia", label: "IA" },
  { id: "resultados", label: "Resultados" },
  { id: "modulos", label: "Módulos" },
  { id: "ajustes", label: "Ajustes" },
];

const AREA_DO_GRUPO: Readonly<Record<NavGroupId, AreaId>> = {
  atendimento: "conversas",
  crm: "vendas",
  ia: "ia",
  automacoes: "ia",
  canais: "ajustes",
  analise: "resultados",
  organizacao: "ajustes",
  modulos: "modulos",
};

/** Onde o item fica quando a área dele não é a do grupo. */
const AREA_DO_ITEM: Readonly<Record<string, AreaId>> = {
  "/app/hoje": "hoje",
  "/app/ai/inbox": "hoje",
  "/app/painel": "hoje",
  "/app/operacao": "hoje",
  "/app/operacao/relatorios": "hoje",
  "/app/agenda": "agenda",
  "/app/agenda/avisos": "agenda",
  "/app/agenda/historico": "agenda",
  "/app/agenda/lista-de-espera": "agenda",
  "/app/calls": "conversas",
  "/app/cold-call": "conversas",
  "/app/templates": "conversas",
  "/app/settings/atendimento": "ajustes",
};

/**
 * Telas que o menu por grupos não lista e que fazem par com as da área. Só
 * entram quando a pessoa alcança o destino.
 */
const TAMBEM_NA_AREA: readonly ItemDoMenu[] = [
  { href: "/app/operacao", label: "Operação do dia", icone: "list" },
  { href: "/app/operacao/relatorios", label: "Relatórios do dia", icone: "history" },
  { href: "/app/templates", label: "Respostas rápidas", icone: "zap" },
  { href: "/app/agenda/lista-de-espera", label: "Lista de espera", icone: "list" },
  { href: "/app/agenda/historico", label: "Histórico da agenda", icone: "history" },
  { href: "/app/agenda/avisos", label: "Avisos de horário", icone: "bell" },
];

export function areaDoItem(href: string, grupo: NavGroupId): AreaId {
  return AREA_DO_ITEM[href] ?? AREA_DO_GRUPO[grupo];
}

export interface AreaDoTopo {
  id: AreaId;
  label: string;
  /** Para onde a área leva: o primeiro item que abre na mesma aba. */
  href: string;
  items: ItemDoMenu[];
}

export function areasDoTopo(grupos: readonly GrupoDoMenu[], visiveis: ReadonlySet<string>): AreaDoTopo[] {
  const porArea = new Map<AreaId, ItemDoMenu[]>();
  const por = (area: AreaId, item: ItemDoMenu) => {
    const lista = porArea.get(area) ?? [];
    if (!lista.some((i) => i.href === item.href && i.label === item.label)) lista.push(item);
    porArea.set(area, lista);
  };
  for (const { group, items } of grupos) for (const item of items) por(areaDoItem(item.href, group.id), item);
  for (const item of TAMBEM_NA_AREA) {
    const area = AREA_DO_ITEM[item.href];
    // O histórico não tem destino próprio no catálogo: quem alcança a agenda o alcança.
    const porta = item.href === "/app/agenda/historico" ? "/app/agenda" : item.href;
    if (area && visiveis.has(porta)) por(area, item);
  }
  return AREAS.flatMap(({ id, label }) => {
    const items = porArea.get(id) ?? [];
    const href = items.find((i) => i.ferramenta !== "link")?.href;
    return href ? [{ id, label, href, items }] : [];
  });
}

/**
 * A área e o item da tela aberta. O item é o de endereço mais longo que contém a
 * tela; tela fora do menu acende só a área do grupo dela no catálogo.
 */
export function ondeEstou(
  areas: readonly AreaDoTopo[],
  grupos: readonly GrupoDoMenu[],
  pathname: string,
): { area: AreaId | null; href: string | null } {
  const item = areas
    .flatMap((a) => a.items.map((i) => ({ area: a.id, href: i.href, casou: casaComOItem(i, pathname) })))
    .sort((a, b) => b.casou - a.casou)[0];
  const destino = NAV_CATALOG.filter((d) => pathname === d.href || pathname.startsWith(`${d.href}/`)).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
  if (item && item.casou > 0) return { area: item.area, href: item.href };
  const hub = grupos.find((g) => g.group.hub?.href === pathname)?.group.id;
  const grupo = hub ?? destino?.group;
  const area = grupo ? (destino && !hub ? areaDoItem(destino.href, grupo) : AREA_DO_GRUPO[grupo]) : null;
  return { area: area && areas.some((a) => a.id === area) ? area : null, href: null };
}

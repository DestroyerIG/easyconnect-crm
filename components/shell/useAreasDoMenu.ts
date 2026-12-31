"use client";

import { usePathname } from "next/navigation";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useMostrarItemDosComentarios } from "@/hooks/comentarios/useMostrarItemDosComentarios";
import { areasDoTopo, ondeEstou } from "@/lib/navigation/areas-do-topo";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { menuLateral } from "@/lib/navigation/menu-lateral";

/**
 * As áreas que esta pessoa vê e onde ela está. É a conta única do menu do topo, da
 * faixa de telas do celular e da tela "Mais": nenhum deles decide permissão sozinho.
 */
export function useAreasDoMenu() {
  const pathname = usePathname() ?? "";
  const { user, activeOrg } = useAuth();
  const mostrarComentarios = useMostrarItemDosComentarios();
  const dono = user.is_platform_admin && !user.support;
  const papel = activeOrg?.role ?? null;
  const modulos = activeOrg?.modulos_ligados ?? [];
  const capacidades = activeOrg?.capacidades_ligadas ?? [];
  const grupos = menuLateral(
    dono,
    papel,
    activeOrg?.interface_settings,
    modulos,
    capacidades,
    activeOrg?.modulos_conectados ?? [],
    mostrarComentarios,
  );
  const visiveis = new Set<string>(
    destinosDaInterface(activeOrg?.interface_settings, dono, papel, modulos, capacidades).map((d) => d.href),
  );
  const areas = areasDoTopo(grupos, visiveis);
  const aqui = ondeEstou(areas, grupos, pathname);
  return { pathname, grupos, areas, aqui, area: areas.find((a) => a.id === aqui.area) ?? null };
}

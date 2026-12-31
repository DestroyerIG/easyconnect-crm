/** A busca da lista de Propostas: título, nome do cliente ou número. */
import type { SupabaseClient } from "@supabase/supabase-js";

import { buscaValeConsulta, normalizarTermoDeBusca, termoSeguroParaOr, termoSemAcento } from "@/lib/inbox/termo-de-busca";
import { padraoDoTitulo } from "@/lib/propostas/buscar-negocios";

/** Teto de clientes que entram num filtro só; além disso o nome digitado é curto demais para separar alguém. */
const CLIENTES_POR_BUSCA = 200;

/**
 * O argumento do `.or()` sobre `crm_proposals`, ou `null` quando o que foi digitado
 * não vale uma consulta. `comCliente: false` para quem não pode ver contatos.
 */
export async function filtroDaBuscaDePropostas(
  db: SupabaseClient,
  organizationId: string,
  busca: string,
  { comCliente = true }: { comCliente?: boolean } = {},
): Promise<string | null> {
  const partes: string[] = [];
  const numero = /^(?:n?[ºo°]?\s*)?(\d{1,9})$/i.exec(busca.trim());
  if (numero) partes.push(`numero.eq.${Number(numero[1])}`);

  if (buscaValeConsulta(busca)) {
    // Entre aspas, porque o padrão traz vírgula, ponto e parêntese do que a pessoa digitou.
    const titulo = padraoDoTitulo(busca).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    if (titulo) partes.push(`titulo.imatch."${titulo}"`);

    const nome = termoSemAcento(termoSeguroParaOr(normalizarTermoDeBusca(busca)));
    if (comCliente && nome) {
      const { data, error } = await db
        .from("contacts")
        .select("id")
        .eq("organization_id", organizationId)
        .like("busca_sem_acento", `%${nome}%`)
        .limit(CLIENTES_POR_BUSCA);
      if (error) throw error;
      const ids = (data ?? []).map((c) => c.id as string);
      if (ids.length > 0) partes.push(`contact_id.in.(${ids.join(",")})`);
    }
  }
  return partes.length > 0 ? partes.join(",") : null;
}

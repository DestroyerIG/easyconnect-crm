import { redirect } from "next/navigation";

import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { createAdminClient } from "@/lib/supabase/admin";

import { ListaDeEspera } from "./_client";

export const dynamic = "force-dynamic";

/**
 * LISTA DE ESPERA: módulo opcional (ADR-0002, doc 208). Sem ele instalado a tela diz
 * como ligar. Quem gerencia escolhe os prazos e liga o recurso aqui; a equipe
 * inscreve quem aceitou ser avisado e registra a resposta à oferta.
 */
export default async function Page() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const ligado = await moduloLigado(createAdminClient(), "lista_de_espera");
  const t = (texto: string) => traduzir(texto, user.idioma);

  if (ligado) {
    return (
      <ListaDeEspera
        fuso={org.timezone ?? null}
        podeConfigurar={ROLE_RANK[org.role] >= ROLE_RANK.manager}
        podeOperar={ROLE_RANK[org.role] >= ROLE_RANK.agent}
      />
    );
  }
  return (
    <div className="grid gap-5">
      <TopoDaTela titulo={t("Lista de espera")} frase={t("Quem quer ser avisado quando abrir um horário. A IA chama na ordem.")} />
      <section className="quina border border-border bg-surface p-6 shadow-sm" data-testid="lista-de-espera-desligada">
        <h2 className="mb-1 font-display text-[23px] leading-[1.15] font-semibold">{t("A lista de espera não está instalada")}</h2>
        <p className="max-w-[68ch] text-text-muted">
          {t("Ela é um recurso opcional. Quem administra a instalação liga em Módulos da instalação, no painel da instalação; depois, aqui, você escolhe os prazos e liga para esta empresa.")}
        </p>
      </section>
    </div>
  );
}

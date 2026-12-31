"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { NovaPessoa } from "@/components/crm-b2b/NovaPessoa";
import { SeloDoPapel } from "@/components/crm-b2b/SeloDoPapel";
import { CorpoDaLista, OrdemDaLista } from "@/components/tela/CorpoDaLista";
import { FiltrosDaTela } from "@/components/tela/FiltrosDaTela";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useTemPapel } from "@/hooks/auth/useTemPapel";
import { useT } from "@/hooks/i18n/useT";
import { useListaPaginada } from "@/hooks/ui/useListaPaginada";
import type { ResumoDaPessoa } from "@/lib/crm-b2b/resumo-das-listas";

interface Pessoa {
  id: string;
  full_name: string;
  email: string | null;
  /** O da ficha e os dos contatos ligados (issue #3198). */
  emails?: string[];
  resumo?: ResumoDaPessoa;
}

type Filtro = "todas" | "decide" | "influencia";

export function PeopleListClient() {
  const t = useT();
  const router = useRouter();
  const podeCriar = useTemPapel()("agent");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [criando, setCriando] = useState(false);
  const lista = useListaPaginada<Pessoa>({
    rota: "/api/v1/people",
    ordemInicial: "updated_at:desc",
    extras: { resumo: "1", papel: filtro === "todas" ? "" : filtro },
  });

  const novaPessoa = podeCriar ? <Button onClick={() => setCriando(true)}>{t("Nova pessoa")}</Button> : null;

  return (
    <div className="grid gap-5">
      <TopoDaTela titulo={t("Pessoas")} frase={t("Quem trabalha nas empresas que você atende.")}>
        {novaPessoa}
      </TopoDaTela>

      <FiltrosDaTela
        busca={lista.digitado}
        aoBuscar={lista.setDigitado}
        rotuloDaBusca={t("Buscar por nome ou e-mail")}
        rotuloDosFiltros={t("Quais pessoas")}
        filtros={[
          { id: "todas", nome: t("Todas") },
          { id: "decide", nome: t("Decidem") },
          { id: "influencia", nome: t("Influenciam") },
        ]}
        atual={filtro}
        aoEscolher={(f) => {
          setFiltro(f);
          lista.irParaAPrimeira();
        }}
      >
        <OrdemDaLista
          ordem={lista.ordem}
          aoMudar={lista.setOrdem}
          opcoes={[
            { valor: "updated_at:desc", nome: t("Mudou há menos tempo") },
            { valor: "updated_at:asc", nome: t("Mudou há mais tempo") },
            { valor: "full_name:asc", nome: t("Nome, de A a Z") },
            { valor: "full_name:desc", nome: t("Nome, de Z a A") },
          ]}
        />
      </FiltrosDaTela>

      <CorpoDaLista
        lista={lista}
        erro={t("Não consegui ler as pessoas.")}
        vazio={
          lista.busca || filtro !== "todas"
            ? { titulo: t("Nada encontrado"), frase: t("Tente outro nome ou outro filtro.") }
            : {
                titulo: t("Nenhuma pessoa ainda"),
                frase: t("Cadastre quem fala por cada empresa e diga quem decide."),
                acao: novaPessoa,
              }
        }
      >
        <TabelaDaTela
          rotulo={t("Pessoas")}
          testId="lista-de-pessoas"
          linhas={lista.linhas}
          chave={(p) => p.id}
          aoAbrir={(p) => router.push(`/app/people/${p.id}`)}
          colunas={[
            {
              nome: t("Nome"),
              celula: (p) => (
                <span className="flex min-w-0 items-center gap-3">
                  <FotoDoContato contato={{ id: p.id, avatar_updated_at: null }} nome={p.full_name} />
                  <span className="min-w-0">
                    <Link
                      href={`/app/people/${p.id}`}
                      className="rounded-sm font-semibold wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                    >
                      {p.full_name}
                    </Link>
                    <span className="block text-sm text-text-muted wrap-anywhere">
                      {p.resumo?.cargo || (p.emails ?? [p.email]).filter(Boolean).join(", ")}
                    </span>
                  </span>
                </span>
              ),
            },
            { nome: t("Papel"), celula: (p) => <SeloDoPapel papel={p.resumo?.papel ?? null} /> },
            {
              nome: t("Empresa"),
              celula: (p) => {
                const nome = p.resumo?.empresa?.nome;
                if (!nome) return "";
                const outras = p.resumo?.outras_empresas ?? 0;
                return outras > 0 ? t("{nome} e mais {n}").replace("{nome}", nome).replace("{n}", String(outras)) : nome;
              },
            },
            {
              nome: t("Telefones"),
              celula: (p) => {
                const n = p.resumo?.telefones ?? 0;
                if (n === 0) return "";
                return n === 1 ? t("1 número") : t("{n} números").replace("{n}", String(n));
              },
            },
          ]}
        />
      </CorpoDaLista>

      {criando ? <NovaPessoa aoFechar={() => setCriando(false)} aoCriar={() => void lista.recarregar()} /> : null}
    </div>
  );
}

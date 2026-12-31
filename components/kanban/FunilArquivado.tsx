"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { FotoDoContato } from "@/components/contacts/CabecaDoContato";
import { TirarFunil, textoDoErroDoFunil } from "@/components/kanban/JanelasDoFunil";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { useBoard } from "@/hooks/kanban/useBoard";
import { useEditarFunil } from "@/hooks/pipelines/usePipelines";
import { MOEDA_PADRAO, formatValorDoNegocio } from "@/lib/money";

/**
 * Um funil arquivado, para OLHAR (#1298): quem estava nele e como terminou. Decidir
 * entre tirar do arquivo e excluir de vez exige ver o que ficou dentro, e as duas
 * ações moram aqui. A leitura é a do quadro: a mesma rota, a mesma RLS.
 */
export function FunilArquivado({
  pipelineId,
  nome,
  podeGerenciar,
  destinos,
}: {
  pipelineId: string;
  nome: string;
  podeGerenciar: boolean;
  /** Os funis em uso, para onde os negócios podem ir antes de excluir. */
  destinos: { id: string; name: string }[];
}) {
  const t = useT();
  const escrita = useDataEscrita();
  const router = useRouter();
  const editar = useEditarFunil();
  const { data, isLoading, error, refetch } = useBoard(pipelineId, null);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function tirarDoArquivo() {
    setErro(null);
    editar.mutate(
      { id: pipelineId, patch: { is_archived: false } },
      {
        onSuccess: () => router.push("/app/kanban?lista=1"),
        onError: (e) => setErro(textoDoErroDoFunil(e, t)),
      },
    );
  }

  const voltar = podeGerenciar
    ? { href: "/app/kanban/arquivados", nome: t("Funis arquivados") }
    : { href: "/app/kanban?lista=1", nome: t("Funis") };

  return (
    <>
      <TopoDaTela
        voltar={voltar}
        titulo={nome}
        frase={<span data-testid="funil-arquivado-aviso">{t("Arquivado. Você pode olhar, mas não mudar nada.")}</span>}
      >
        {podeGerenciar && (
          <>
            <Button variant="outline" onClick={() => setExcluindo(true)} data-testid={`excluir-arquivado-${pipelineId}`}>
              {t("Excluir de vez")}
            </Button>
            <Button onClick={tirarDoArquivo} disabled={editar.isPending} data-testid={`desarquivar-${pipelineId}`}>
              {t("Tirar do arquivo")}
            </Button>
          </>
        )}
      </TopoDaTela>

      <div className="mt-[22px] grid gap-4 max-md:mt-4">
        {erro && (
          <p role="alert" className="font-semibold text-error-fg" data-testid={`erro-arquivado-${pipelineId}`}>
            {erro}
          </p>
        )}
        {error ? (
          <QuadroDaTela titulo={t("Não consegui carregar este funil")} frase={t("Verifique a conexão.")} role="alert">
            <Button variant="outline" className="mt-3" onClick={() => void refetch()}>
              {t("Tentar de novo")}
            </Button>
          </QuadroDaTela>
        ) : isLoading || !data ? (
          <p role="status" className="py-10 text-center text-text-muted">
            {t("Carregando…")}
          </p>
        ) : data.leads.length === 0 ? (
          <QuadroDaTela titulo={t("Nenhum negócio neste funil")} />
        ) : (
          <TabelaDaTela
            rotulo={t("Negócios do funil")}
            testId="negocios-do-arquivado"
            linhas={data.leads}
            chave={(l) => l.id}
            colunas={[
              {
                nome: t("Cliente"),
                celula: (l) => {
                  const cliente = l.contact_label?.trim() || l.title;
                  return (
                    <span className="flex min-w-0 items-center gap-2.5">
                      <FotoDoContato
                        contato={{ id: l.contact_id ?? l.id, avatar_updated_at: l.contact_id && l.contact_has_avatar ? "1" : null }}
                        nome={cliente}
                      />
                      <span className="min-w-0">
                        <b className="font-semibold wrap-anywhere">{cliente}</b>
                        {cliente !== l.title && <small className="block text-sm text-text-muted">{l.title}</small>}
                      </span>
                    </span>
                  );
                },
              },
              {
                nome: t("Como terminou"),
                celula: (l) => {
                  const etapa = data.stages.find((s) => s.id === l.stage_id)?.name;
                  if (l.status === "won") return <Selo tom="ok">{etapa ?? t("Ganho")}</Selo>;
                  if (l.status === "lost") return <Selo>{t("Perdido")}</Selo>;
                  return <Selo tom="equipe">{etapa ? t("Aberto em {etapa}").replace("{etapa}", etapa) : t("Aberto")}</Selo>;
                },
              },
              {
                nome: t("Valor"),
                numero: true,
                celula: (l) =>
                  l.value_cents == null
                    ? t("Sem valor")
                    : formatValorDoNegocio(l.value_cents, l.currency ?? MOEDA_PADRAO, { semCentavos: true }),
              },
              { nome: t("Última atividade"), celula: (l) => escrita(l.last_activity_at ?? l.updated_at) },
            ]}
          />
        )}
      </div>

      {excluindo && (
        <TirarFunil
          modo="excluir"
          funil={{ id: pipelineId, name: nome }}
          destinos={destinos}
          aoFechar={() => setExcluindo(false)}
          aoMudar={() => router.push("/app/kanban/arquivados")}
        />
      )}
    </>
  );
}

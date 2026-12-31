"use client";

import { useState } from "react";

import { TransferirNegocios } from "@/app/app/kanban/_transferir-negocios";
import { CAMPO, Campo } from "@/components/tela/Campo";
import { Liga } from "@/components/tela/SecaoDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useActiveOrg } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import {
  useArquivarFunil,
  useCriarFunil,
  useEditarFunil,
  type FunilDaResposta,
  type PatchDeFunil,
} from "@/hooks/pipelines/usePipelines";
import { ApiError } from "@/lib/api/types";

export interface ListasDeFunis {
  pipelines: FunilDaResposta[];
  arquivados: FunilDaResposta[];
}

export interface FunilDaJanela {
  id: string;
  name: string;
  is_default?: boolean;
  is_client_pipeline?: boolean;
}

/** A recusa da rota, inteira: é ela que diz qual formulário ou automação está no caminho. */
export function textoDoErroDoFunil(e: unknown, t: (texto: string) => string): string {
  if (e instanceof ApiError) return t(e.message);
  if (e instanceof Error && e.message) return e.message;
  return t("Não consegui completar essa ação. Tente de novo.");
}

/** O funil de clientes só vale com uma das regras de "é cliente" ligada. */
export function useClientesLigado(): boolean {
  const org = useActiveOrg();
  return org?.cliente_pela_agenda === true || org?.cliente_pela_venda === true;
}

function Erro({ texto, testId }: { texto: string | null; testId?: string }) {
  return texto ? (
    <p role="alert" data-testid={testId} className="font-semibold text-error-fg">
      {texto}
    </p>
  ) : null;
}

/** "Novo funil": o nome e, se quiser, já como padrão. As etapas se ajustam depois. */
export function NovoFunil({
  aoFechar,
  aoMudar,
}: {
  aoFechar: () => void;
  aoMudar: (listas: ListasDeFunis) => void;
}) {
  const t = useT();
  const criar = useCriarFunil();
  const editar = useEditarFunil();
  const [nome, setNome] = useState("");
  const [padrao, setPadrao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const ocupado = criar.isPending || editar.isPending;

  async function salvar() {
    if (!nome.trim() || ocupado) return;
    setErro(null);
    try {
      const antes = await criar.mutateAsync(nome.trim());
      let listas: ListasDeFunis = antes.data;
      if (padrao) {
        // O recém-criado é o último da lista que a rota devolve.
        const novo = [...listas.pipelines].sort((a, b) => a.position - b.position).at(-1);
        if (novo) listas = (await editar.mutateAsync({ id: novo.id, patch: { is_default: true } })).data;
      }
      aoMudar(listas);
      aoFechar();
    } catch (e) {
      setErro(textoDoErroDoFunil(e, t));
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !ocupado && aoFechar()}>
      <DialogContent data-testid="janela-novo-funil">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("Novo funil")}</DialogTitle>
            <DialogDescription>{t("Você ajusta as etapas depois.")}</DialogDescription>
          </DialogHeader>
          <Campo nome={t("Nome")} para="funil-nome">
            <input
              id="funil-nome"
              data-testid="nome-novo-funil"
              className={CAMPO}
              value={nome}
              maxLength={80}
              placeholder={t("Ex.: Consultas, Obras, Matrículas")}
              onChange={(e) => setNome(e.target.value)}
            />
          </Campo>
          <Liga id="funil-novo-padrao" nome={t("Usar como funil padrão")} marcado={padrao} aoMudar={setPadrao}>
            {t("Quem escrever pela primeira vez entra nele.")}
          </Liga>
          <Erro texto={erro} testId="erro-geral" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={aoFechar} disabled={ocupado}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" data-testid="salvar-novo-funil" disabled={!nome.trim() || ocupado}>
              {ocupado ? t("Criando…") : t("Criar funil")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** "Renomear funil": o nome, se é o padrão e, com a regra ligada, se é o de clientes. */
export function RenomearFunil({
  funil,
  aoFechar,
  aoMudar,
}: {
  funil: FunilDaJanela;
  aoFechar: () => void;
  aoMudar: (listas: ListasDeFunis) => void;
}) {
  const t = useT();
  const editar = useEditarFunil();
  const clientesLigado = useClientesLigado();
  const [nome, setNome] = useState(funil.name);
  const [padrao, setPadrao] = useState(!!funil.is_default);
  const [clientes, setClientes] = useState(!!funil.is_client_pipeline);
  const [erro, setErro] = useState<string | null>(null);

  function salvar() {
    const limpo = nome.trim();
    if (!limpo || editar.isPending) return;
    const patch: PatchDeFunil = {
      ...(limpo !== funil.name ? { name: limpo } : {}),
      ...(padrao && !funil.is_default ? { is_default: true } : {}),
      ...(clientesLigado && clientes !== !!funil.is_client_pipeline ? { is_client_pipeline: clientes } : {}),
    };
    if (Object.keys(patch).length === 0) return aoFechar();
    setErro(null);
    editar.mutate(
      { id: funil.id, patch },
      {
        onSuccess: (r) => {
          aoMudar(r.data);
          aoFechar();
        },
        onError: (e) => setErro(textoDoErroDoFunil(e, t)),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !editar.isPending && aoFechar()}>
      <DialogContent aria-describedby={undefined} data-testid="janela-renomear-funil">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            salvar();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("Renomear funil")}</DialogTitle>
          </DialogHeader>
          <Campo nome={t("Nome")} para="funil-nome">
            <input
              id="funil-nome"
              data-testid={`nome-${funil.id}`}
              className={CAMPO}
              value={nome}
              maxLength={80}
              onChange={(e) => setNome(e.target.value)}
            />
          </Campo>
          {/* Sempre há um padrão: para tirar deste, é outro que vira o padrão. */}
          <Liga
            id="funil-padrao"
            nome={t("Funil padrão")}
            marcado={padrao}
            desligado={!!funil.is_default}
            aoMudar={setPadrao}
          >
            {funil.is_default
              ? t("Quem escreve pela primeira vez entra aqui. Para trocar, ligue esta opção em outro funil.")
              : t("Quem escreve pela primeira vez entra aqui.")}
          </Liga>
          {clientesLigado && (
            <Liga id="funil-clientes" nome={t("Funil de clientes")} marcado={clientes} aoMudar={setClientes}>
              {t("Recebe quem já teve horário marcado.")}
            </Liga>
          )}
          <Erro texto={erro} testId={`erro-${funil.id}`} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={aoFechar} disabled={editar.isPending}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" data-testid={`salvar-nome-${funil.id}`} disabled={!nome.trim() || editar.isPending}>
              {editar.isPending ? t("Salvando…") : t("Salvar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Arquivar X?" e "Excluir X de vez?": a mesma janela, porque a pergunta sobre os
 * negócios que ficam é a mesma. Quem confere se pode é a rota; a recusa dela aparece aqui.
 */
export function TirarFunil({
  funil,
  modo,
  destinos,
  aoFechar,
  aoMudar,
}: {
  funil: FunilDaJanela;
  modo: "arquivar" | "excluir";
  /** Os outros funis vivos, para onde os negócios podem ir. */
  destinos: { id: string; name: string }[];
  aoFechar: () => void;
  aoMudar: (listas: ListasDeFunis) => void;
}) {
  const t = useT();
  const arquivar = useArquivarFunil();
  const [erro, setErro] = useState<string | null>(null);
  const excluir = modo === "excluir";

  function confirmar() {
    if (arquivar.isPending) return;
    setErro(null);
    arquivar.mutate(
      { id: funil.id, definitivo: excluir },
      {
        onSuccess: (r) => {
          aoMudar(r.data);
          aoFechar();
        },
        onError: (e) => setErro(textoDoErroDoFunil(e, t)),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !arquivar.isPending && aoFechar()}>
      <DialogContent data-testid={`${modo}-painel-${funil.id}`}>
        <DialogHeader>
          <DialogTitle>
            {(excluir ? t("Excluir {funil} de vez?") : t("Arquivar {funil}?")).replace("{funil}", funil.name)}
          </DialogTitle>
          <DialogDescription>
            {excluir
              ? t("O funil e as etapas somem. Não dá para desfazer.")
              : t("Ele sai da lista e não recebe negócio novo.")}
          </DialogDescription>
        </DialogHeader>
        {!excluir && (
          <p>{t("Os negócios continuam guardados. Você pode tirar do arquivo quando quiser.")}</p>
        )}
        <TransferirNegocios
          funilId={funil.id}
          funilNome={funil.name}
          destinos={destinos}
          onConcluir={({ restantes }) => {
            // Excluir só segue com o funil vazio; arquivar aceita os encerrados que ficam.
            if (!excluir || restantes === 0) confirmar();
          }}
        />
        <Erro texto={erro} testId={`${modo}-erro-${funil.id}`} />
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={arquivar.isPending}>
            {t("Cancelar")}
          </Button>
          <Button
            variant={excluir ? "destructive" : "default"}
            onClick={confirmar}
            disabled={arquivar.isPending}
            data-testid={excluir ? `excluir-confirmar-${funil.id}` : `arquivar-confirmar-${funil.id}`}
          >
            {excluir ? t("Excluir de vez") : t("Arquivar funil")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

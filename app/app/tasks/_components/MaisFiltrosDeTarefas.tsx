"use client";

import { useState } from "react";

import { CAMPO, Campo } from "@/components/tela/Campo";
import { FILTRO, FILTRO_LIGADO } from "@/components/tela/FiltrosDaTela";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import type { FiltroDeResponsavel } from "@/lib/tarefas/filtro-de-responsavel";
import type { SituacaoDaTarefa } from "@/lib/tarefas/tipos";
import { cn } from "@/lib/utils";

/** "aberto" não é uma situação do banco: é o que ainda pede ação. "vencida" é o aberto que passou do prazo. */
export type FiltroDeSituacao = "aberto" | "vencida" | SituacaoDaTarefa;

interface Opcao {
  valor: string;
  nome: string;
}

/** Responsável, situação, setor e funil: o que não cabe nos filtros prontos. */
export function MaisFiltrosDeTarefas({
  responsavel,
  aoMudarResponsavel,
  pessoas,
  situacao,
  aoMudarSituacao,
  setor,
  aoMudarSetor,
  setores,
  funil,
  aoMudarFunil,
  funis,
}: {
  responsavel: FiltroDeResponsavel;
  aoMudarResponsavel: (valor: FiltroDeResponsavel) => void;
  /** Os colegas. Vazio para quem só pode ver as próprias tarefas. */
  pessoas: readonly Opcao[];
  situacao: FiltroDeSituacao;
  /** Ausente no quadro: ali as colunas são as situações. */
  aoMudarSituacao?: (valor: FiltroDeSituacao) => void;
  setor: string;
  aoMudarSetor: (valor: string) => void;
  setores: readonly Opcao[];
  funil: string;
  aoMudarFunil: (valor: string) => void;
  funis: readonly Opcao[];
}) {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  // Só conta o que os filtros prontos não mostram.
  const ligados =
    (responsavel !== "todos" && responsavel !== "eu" ? 1 : 0) +
    (aoMudarSituacao && ["pending", "in_progress", "cancelled"].includes(situacao) ? 1 : 0) +
    (setor !== "todos" ? 1 : 0) +
    (funil !== "todos" ? 1 : 0);

  function limpar() {
    if (responsavel !== "todos" && responsavel !== "eu") aoMudarResponsavel("todos");
    aoMudarSituacao?.("aberto");
    aoMudarSetor("todos");
    aoMudarFunil("todos");
  }

  return (
    <>
      <button
        type="button"
        data-testid="mais-filtros-de-tarefas"
        onClick={() => setAberto(true)}
        className={cn(FILTRO, ligados > 0 && FILTRO_LIGADO)}
      >
        {t("Mais filtros")}
        {ligados > 0 && <span className="tabular-nums"> {ligados}</span>}
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("Filtrar tarefas")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <Campo nome={t("Responsável")} para="filtro-responsavel">
              <select
                id="filtro-responsavel"
                data-testid="tarefas-filtro-responsavel"
                className={CAMPO}
                value={responsavel}
                onChange={(e) => aoMudarResponsavel(e.target.value as FiltroDeResponsavel)}
              >
                <option value="todos">{t("Todos")}</option>
                <option value="eu">{t("Você")}</option>
                <option value="ninguem">{t("Sem responsável")}</option>
                {pessoas.map((p) => (
                  <option key={p.valor} value={p.valor}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </Campo>
            {aoMudarSituacao ? (
              <Campo nome={t("Situação")} para="filtro-situacao">
                <select
                  id="filtro-situacao"
                  data-testid="tarefas-filtro-situacao"
                  className={CAMPO}
                  value={situacao}
                  onChange={(e) => aoMudarSituacao(e.target.value as FiltroDeSituacao)}
                >
                  <option value="aberto">{t("Em aberto")}</option>
                  <option value="vencida">{t("Vencidas")}</option>
                  <option value="pending">{t("Ainda não começou")}</option>
                  <option value="in_progress">{t("Em andamento")}</option>
                  <option value="done">{t("Feitas")}</option>
                  <option value="cancelled">{t("Canceladas")}</option>
                </select>
              </Campo>
            ) : null}
            {setores.length > 0 ? (
              <Campo nome={t("Setor")} para="filtro-setor">
                <select
                  id="filtro-setor"
                  data-testid="tarefas-filtro-setor"
                  className={CAMPO}
                  value={setor}
                  onChange={(e) => aoMudarSetor(e.target.value)}
                >
                  <option value="todos">{t("Todos os setores")}</option>
                  {setores.map((s) => (
                    <option key={s.valor} value={s.valor}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}
            {/* Com um funil só não há o que escolher. */}
            {funis.length > 1 ? (
              <Campo nome={t("Funil")} para="filtro-funil">
                <select
                  id="filtro-funil"
                  data-testid="tarefas-filtro-funil"
                  className={CAMPO}
                  value={funil}
                  onChange={(e) => aoMudarFunil(e.target.value)}
                >
                  <option value="todos">{t("Todos os funis")}</option>
                  {funis.map((f) => (
                    <option key={f.valor} value={f.valor}>
                      {f.nome}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={limpar}>
              {t("Limpar filtros")}
            </Button>
            <Button onClick={() => setAberto(false)}>{t("Ver tarefas")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

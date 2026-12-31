"use client";
import { useState } from "react";

import { CAMPO, Campo, Segmento } from "@/components/tela/Campo";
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
import { useCamposDeContatoDaOrg } from "@/hooks/contacts/useCamposDeContatoDaOrg";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useT } from "@/hooks/i18n/useT";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

interface Props {
  /** Quantos contatos estão marcados. Zero = a barra fica, com as ações desligadas. */
  quantidade: number;
  pendente: boolean;
  onAdicionarEtiqueta: (tag: string) => void;
  onRemoverEtiqueta: (tag: string) => void;
  /**
   * Ausente = "Trocar responsável" não aparece. A rota de carteira é de gestor,
   * mais alta que o piso da barra: oferecê-la a um atendente só daria 403.
   */
  onMudarResponsavel?: (donoUserId: string) => void;
  onPreencherCampo: (chave: string, valor: string) => void;
  /** Ausente = "Salvar na agenda do celular" não aparece (#5011). */
  onSalvarNaAgenda?: () => void;
  onLimpar: () => void;
}

const OUTRO_CAMPO = "__outro__";
const LINK_DA_BARRA =
  "min-h-11 rounded-sm font-semibold text-[#aee9ff] underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-hidden md:min-h-8";

/**
 * As ações sobre vários contatos (#2484, F3): etiqueta, responsável, campo e o
 * arquivo para a agenda do celular (#5011). Só o que tem caminho por contato
 * único; quem lê a organização e confere cada item é a rota.
 */
export function BarraDeContatosEmLote({
  quantidade,
  pendente,
  onAdicionarEtiqueta,
  onRemoverEtiqueta,
  onMudarResponsavel,
  onPreencherCampo,
  onSalvarNaAgenda,
  onLimpar,
}: Props) {
  const t = useT();
  const [janela, setJanela] = useState<null | "etiqueta" | "responsavel" | "campo">(null);
  const [operacao, setOperacao] = useState<"add" | "remove">("add");
  const [tag, setTag] = useState("");
  const [destino, setDestino] = useState("");
  const [campo, setCampo] = useState("");
  const [chaveLivre, setChaveLivre] = useState("");
  const [valor, setValor] = useState("");

  const orgId = useActiveOrg()?.orgId ?? null;
  const etiquetas = useContactTagVocabulary(janela === "etiqueta" ? orgId : null).data ?? [];
  const membros = useAssignableMembers(janela === "responsavel");
  const campos = useCamposDeContatoDaOrg(janela === "campo").data ?? [];
  const lista = membros.data ?? [];

  const parada = pendente || quantidade === 0;
  const outroCampo = campos.length === 0 || campo === OUTRO_CAMPO;
  const chave = (outroCampo ? chaveLivre : campo).trim();
  const contatos = (um: string, varios: string) =>
    quantidade === 1 ? um : varios.replace("{n}", String(quantidade));

  const fechar = () => {
    setJanela(null);
    setOperacao("add");
    setTag("");
    setDestino("");
    setCampo("");
    setChaveLivre("");
    setValor("");
  };
  const aplicarEtiqueta = () => {
    const limpa = tag.trim();
    if (!limpa) return;
    if (operacao === "add") onAdicionarEtiqueta(limpa);
    else onRemoverEtiqueta(limpa);
    fechar();
  };
  const aplicarResponsavel = () => {
    if (!destino || !onMudarResponsavel) return;
    onMudarResponsavel(destino);
    fechar();
  };
  const aplicarCampo = () => {
    if (!chave) return;
    onPreencherCampo(chave, valor);
    fechar();
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label={t("Ações em lote")}
        data-testid="barra-de-contatos-em-lote"
        className="flex flex-wrap items-center gap-x-3 gap-y-3 rounded-[4px_20px_4px_20px] bg-[#0a1648] px-5 py-3 text-white max-md:px-4"
      >
        <b aria-live="polite" className="font-semibold max-md:flex-1">
          {contatos(t("1 selecionado"), t("{n} selecionados"))}
        </b>
        <div className="flex flex-1 flex-wrap gap-2.5 max-md:order-3 max-md:basis-full max-md:flex-col">
          <Button disabled={parada} onClick={() => setJanela("etiqueta")} data-testid="lote-etiquetar">
            {t("Etiquetar")}
          </Button>
          {onMudarResponsavel && (
            <Button
              variant="outline"
              disabled={parada}
              onClick={() => setJanela("responsavel")}
              data-testid="lote-mudar-responsavel"
            >
              {t("Trocar responsável")}
            </Button>
          )}
          <Button variant="outline" disabled={parada} onClick={() => setJanela("campo")} data-testid="lote-preencher-campo">
            {t("Preencher campo")}
          </Button>
          {onSalvarNaAgenda && (
            <Button variant="outline" disabled={parada} onClick={onSalvarNaAgenda} data-testid="lote-salvar-na-agenda">
              {t("Salvar na agenda do celular")}
            </Button>
          )}
        </div>
        <button type="button" className={LINK_DA_BARRA} onClick={onLimpar} data-testid="lote-limpar">
          {t("Limpar")}
        </button>
      </div>

      <Dialog open={janela === "etiqueta"} onOpenChange={(v) => !v && fechar()}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{contatos(t("Etiquetar 1 contato"), t("Etiquetar {n} contatos"))}</DialogTitle>
          </DialogHeader>
          <form
            id="lote-etiqueta"
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              aplicarEtiqueta();
            }}
          >
            <Segmento
              nome={t("O que fazer")}
              testId="lote-operacao"
              valor={operacao}
              aoMudar={setOperacao}
              opcoes={[
                { valor: "add", nome: t("Adicionar") },
                { valor: "remove", nome: t("Tirar") },
              ]}
            />
            <Campo nome={t("Etiqueta")} para="lote-tag">
              <input
                id="lote-tag"
                list="lote-etiquetas"
                autoComplete="off"
                maxLength={40}
                className={CAMPO}
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                data-testid="lote-tag-input"
              />
              <datalist id="lote-etiquetas">
                {etiquetas.map((e) => (
                  <option key={e} value={e} />
                ))}
              </datalist>
            </Campo>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={fechar}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" form="lote-etiqueta" disabled={pendente || !tag.trim()} data-testid="lote-tag-confirmar">
              {t("Aplicar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={janela === "responsavel"} onOpenChange={(v) => !v && fechar()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Trocar responsável")}</DialogTitle>
            <DialogDescription>{t("Quem passa a cuidar destes contatos.")}</DialogDescription>
          </DialogHeader>
          <Campo nome={t("Para quem")} para="lote-responsavel">
            <select
              id="lote-responsavel"
              className={CAMPO}
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              data-testid="lote-responsavel"
            >
              <option value="">{t("Escolha uma pessoa")}</option>
              {lista.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {rotuloDoMembro(m, t)}
                </option>
              ))}
            </select>
          </Campo>
          {!membros.isLoading && lista.length === 0 && (
            <p className="text-sm text-text-muted">{t("Nenhum atendente disponível.")}</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={fechar}>
              {t("Cancelar")}
            </Button>
            <Button onClick={aplicarResponsavel} disabled={pendente || !destino} data-testid="lote-responsavel-confirmar">
              {t("Trocar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={janela === "campo"} onOpenChange={(v) => !v && fechar()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {contatos(t("Preencher um campo em 1 contato"), t("Preencher um campo em {n} contatos"))}
            </DialogTitle>
            <DialogDescription>{t("Os outros campos não mudam.")}</DialogDescription>
          </DialogHeader>
          <form
            id="lote-campo"
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              aplicarCampo();
            }}
          >
            {campos.length > 0 && (
              <Campo nome={t("Campo")} para="lote-campo-escolha">
                <select id="lote-campo-escolha" className={CAMPO} value={campo} onChange={(e) => setCampo(e.target.value)}>
                  <option value="">{t("Escolha o campo")}</option>
                  {campos.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                  <option value={OUTRO_CAMPO}>{t("Outro campo")}</option>
                </select>
              </Campo>
            )}
            {outroCampo && (
              <Campo nome={campos.length > 0 ? t("Nome do campo") : t("Campo")} para="lote-campo-chave">
                <input
                  id="lote-campo-chave"
                  maxLength={80}
                  className={CAMPO}
                  value={chaveLivre}
                  onChange={(e) => setChaveLivre(e.target.value)}
                  data-testid="lote-campo-chave"
                />
              </Campo>
            )}
            <Campo nome={t("Valor")} para="lote-campo-valor">
              <input
                id="lote-campo-valor"
                maxLength={500}
                className={CAMPO}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                data-testid="lote-campo-valor"
              />
            </Campo>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={fechar}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" form="lote-campo" disabled={pendente || !chave} data-testid="lote-campo-confirmar">
              {t("Preencher")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

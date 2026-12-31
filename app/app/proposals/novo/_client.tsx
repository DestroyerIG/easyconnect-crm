"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CAMPO, Campo, MaisOpcoes } from "@/components/tela/Campo";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMoedaDaOrgAtiva } from "@/hooks/auth/AuthProvider";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import type { NegocioParaProposta } from "@/lib/propostas/buscar-negocios";

import { CampoDePagamento } from "../_components/CampoDePagamento";
import { CampoDoNegocio } from "../_components/CampoDoNegocio";
import { itemEmBranco, itemSemDescricao, linhasParaGravar, type ItemEditavel } from "../_components/itens";
import { ItensDaProposta } from "../_components/ItensDaProposta";
import { JanelaDescartar } from "../_components/JanelasDaProposta";
import { MaisDaProposta } from "../_components/MaisDaProposta";
import { PapelDaProposta } from "../_components/PapelDaProposta";
import { Recado } from "../_components/Recado";

interface NewProposalClientProps {
  initialLeads: NegocioParaProposta[];
  /** O negócio da ficha de onde a pessoa veio, mesmo fora da lista inicial. */
  preselectedLead: NegocioParaProposta | null;
  /** `YYYY-MM-DD`, já na validade e no fuso da organização. */
  validadePadrao: string;
  /** As condições que a empresa já deixou prontas. */
  condicoesPadrao?: string | null;
  /** Gestor: escolhe o modelo, envia e descarta rascunho, como nas rotas. */
  podeDescartar: boolean;
  podeConfigurarTelefones?: boolean;
}

interface Modelo {
  slug: string;
  nome: string;
  oculto?: boolean;
}

interface RascunhoAberto {
  id: string;
  created_at?: string;
  drafted_by_agent_id?: string | null;
}

export function NewProposalClient({
  initialLeads,
  preselectedLead,
  validadePadrao,
  condicoesPadrao = null,
  podeDescartar,
  podeConfigurarTelefones = false,
}: NewProposalClientProps) {
  const t = useT();
  const router = useRouter();
  const dataEscrita = useDataEscrita();
  const moeda = useMoedaDaOrgAtiva() ?? "BRL";

  const [negocio, setNegocio] = useState<NegocioParaProposta | null>(preselectedLead);
  const [situacaoResponsavel, setSituacaoResponsavel] = useState<string | null>(null);
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [modelo, setModelo] = useState("");
  /** `null` = a pessoa não mexeu, e o título segue o nome do negócio. */
  const [tituloEscrito, setTituloEscrito] = useState<string | null>(null);
  const [itens, setItens] = useState<ItemEditavel[]>(() => [itemEmBranco([])]);
  const [pagamento, setPagamento] = useState<string | null>(null);
  const [validade, setValidade] = useState(validadePadrao);
  const [condicoes, setCondicoes] = useState(condicoesPadrao ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [descartando, setDescartando] = useState(false);
  const [rascunho, setRascunho] = useState<{ aberto: RascunhoAberto; enviar: boolean } | null>(null);

  const leadId = negocio?.id ?? "";
  const cliente = negocio ? rotuloDoContato(negocio.contact) : null;
  const tituloDoNegocio = negocio
    ? (negocio.title?.trim() || t("Proposta para {cliente}").replace("{cliente}", () => cliente ?? "")).slice(0, 200)
    : "";
  const titulo = tituloEscrito ?? tituloDoNegocio;
  const semNegocios = initialLeads.length === 0 && !preselectedLead;

  useEffect(() => {
    if (!leadId) return;
    const controller = new AbortController();
    apiClient
      .get<ApiSuccess<{ situacao: string }>>(`/api/v1/proposals/negocios/${leadId}/responsavel`, { signal: controller.signal })
      .then((res) => !controller.signal.aborted && setSituacaoResponsavel(res.data.situacao))
      .catch(() => !controller.signal.aborted && setSituacaoResponsavel(null));
    return () => controller.abort();
  }, [leadId]);

  useEffect(() => {
    if (!podeDescartar) return;
    const controller = new AbortController();
    apiClient
      .get<ApiSuccess<Modelo[]>>("/api/v1/settings/proposal-templates", { signal: controller.signal })
      .then((res) => !controller.signal.aborted && setModelos((res.data ?? []).filter((m) => !m.oculto)))
      .catch(() => {
        // sem a lista, o modelo é escolhido no rascunho
      });
    return () => controller.abort();
  }, [podeDescartar]);

  const paraGravar = linhasParaGravar(itens);
  const mexeu =
    paraGravar.length > 0 ||
    tituloEscrito !== null ||
    pagamento !== null ||
    modelo !== "" ||
    condicoes !== (condicoesPadrao ?? "") ||
    validade !== validadePadrao ||
    negocio?.id !== preselectedLead?.id;

  async function criar(enviar: boolean) {
    setErro(null);
    if (!leadId) return setErro(t("Escolha o cliente da proposta."));
    if (!titulo.trim()) return setErro(t("Escreva o título da proposta."));
    const semNome = itemSemDescricao(paraGravar);
    if (semNome) return setErro(t("Preencha a descrição do item {n}.").replace("{n}", String(semNome)));

    setOcupado(true);
    let id: string;
    try {
      const res = await apiClient.post<ApiSuccess<{ id: string }>>("/api/v1/proposals", {
        lead_id: leadId,
        titulo: titulo.trim(),
        valid_until: validade || undefined,
        // Com condições prontas da empresa, apagar o texto é decisão de quem escreve.
        condicoes: condicoes.trim() || (condicoesPadrao ? "" : undefined),
        pagamento: pagamento?.trim() || undefined,
        itens: paraGravar.map(({ product_id, descricao, quantidade, preco_unitario_cents, desconto_cents, position }) => ({
          product_id,
          descricao,
          quantidade,
          preco_unitario_cents,
          desconto_cents,
          position,
        })),
      });
      id = res.data.id;
    } catch (err) {
      setOcupado(false);
      const aberto = err instanceof ApiError && err.status === 409 ? err.details?.rascunho_aberto_id : undefined;
      if (typeof aberto === "string") {
        setRascunho({ aberto: { id: aberto }, enviar });
        // Quem começou e quando é um detalhe da janela: sem ele, ela funciona igual.
        apiClient
          .get<ApiSuccess<RascunhoAberto>>(`/api/v1/proposals/${aberto}`)
          .then((res) => setRascunho((r) => r && { ...r, aberto: { ...res.data, id: aberto } }))
          .catch(() => undefined);
        return;
      }
      showApiError(err);
      return;
    }
    if (modelo) {
      try {
        await apiClient.patch(`/api/v1/proposals/${id}/modelo`, { template_slug: modelo });
      } catch (err) {
        // O rascunho já existe: a pessoa escolhe o modelo nele.
        showApiError(err);
      }
    }
    router.push(`/app/proposals/${id}${enviar ? "?enviar=1" : ""}`);
  }

  async function descartarECriar() {
    if (!rascunho) return;
    setOcupado(true);
    try {
      await apiClient.delete(`/api/v1/proposals/${rascunho.aberto.id}`);
    } catch (err) {
      setOcupado(false);
      showApiError(err);
      return;
    }
    setRascunho(null);
    await criar(rascunho.enviar);
  }

  const sair = () => router.push("/app/proposals");
  const comecou = rascunho?.aberto.created_at
    ? (rascunho.aberto.drafted_by_agent_id ? t("Foi começado pela IA em {data}.") : t("Foi começado em {data}.")).replace(
        "{data}",
        dataEscrita(new Date(rascunho.aberto.created_at)),
      )
    : null;

  return (
    <div className="grid gap-5 max-md:gap-4">
      <TopoDaTela
        titulo={t("Nova proposta")}
        frase={t("Escolha o cliente e os itens. O documento se monta ao lado.")}
        voltar={{ href: "/app/proposals", nome: t("Propostas") }}
      >
        <Button variant="outline" disabled={ocupado} onClick={() => (mexeu ? setDescartando(true) : sair())}>
          {t("Descartar")}
        </Button>
        <Button variant="outline" disabled={ocupado || semNegocios} onClick={() => void criar(false)}>
          {ocupado ? t("Salvando…") : t("Salvar rascunho")}
        </Button>
        {podeDescartar && (
          <Button disabled={ocupado || semNegocios || !modelo} onClick={() => void criar(true)}>
            {t("Enviar no WhatsApp")}
          </Button>
        )}
        <MaisDaProposta rotulo={t("Mais opções de propostas")} />
      </TopoDaTela>

      {erro ? (
        <Recado tom="espera" papel="alert">
          {erro}
        </Recado>
      ) : null}
      {semNegocios ? (
        <Recado papel="alert">
          <p className="font-semibold">{t("Nenhum negócio com cliente ainda")}</p>
          <p>
            {t("A proposta nasce de um negócio do funil com um cliente ligado. Crie o negócio e volte aqui.")}{" "}
            <Link href="/app/kanban" className="font-semibold underline underline-offset-4">
              {t("Abrir os funis")}
            </Link>
          </p>
        </Recado>
      ) : null}

      <div className="grid items-start gap-7 max-lg:gap-[18px] lg:grid-cols-2">
        <QuadroDaTela>
          <div className="grid gap-4">
            <div>
              <CampoDoNegocio
                iniciais={initialLeads}
                escolhido={negocio}
                desligado={ocupado || semNegocios}
                aoEscolher={(n) => {
                  setSituacaoResponsavel(null);
                  setNegocio(n);
                }}
              />
              {situacaoResponsavel === "sem_whatsapp" ? (
                <p role="status" className="mt-1.5 text-sm text-text-muted">
                  {t("O responsável pelo negócio está sem WhatsApp cadastrado. Se o modelo usar esse número, será necessário preenchê-lo antes do envio.")}{" "}
                  {podeConfigurarTelefones ? (
                    <Link className="font-semibold text-cta-forte underline underline-offset-4" href="/app/ai/cases/avisos">
                      {t("Cadastrar telefone da equipe")}
                    </Link>
                  ) : (
                    t("Peça a uma pessoa administradora para cadastrá-lo.")
                  )}
                </p>
              ) : null}
            </div>

            {podeDescartar ? (
              <Campo nome={t("Modelo")} para="modelo-da-proposta" ajuda={modelo ? null : t("Escolha um modelo para poder enviar.")}>
                <select
                  id="modelo-da-proposta"
                  className={CAMPO}
                  value={modelo}
                  disabled={ocupado}
                  onChange={(e) => setModelo(e.target.value)}
                >
                  <option value="">{t("Escolher depois")}</option>
                  {modelos.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {t(m.nome)}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}

            <ItensDaProposta itens={itens} moeda={moeda} desligado={ocupado} aoMudar={setItens} />
            <CampoDePagamento valor={pagamento} desligado={ocupado} aoMudar={setPagamento} />

            <Campo nome={t("Válida até")} para="validade-da-proposta">
              <input
                id="validade-da-proposta"
                type="date"
                className={CAMPO}
                value={validade}
                disabled={ocupado}
                onChange={(e) => setValidade(e.target.value)}
              />
            </Campo>
            <Campo nome={t("Condições")} para="condicoes-da-proposta">
              <textarea
                id="condicoes-da-proposta"
                rows={3}
                className={CAMPO}
                value={condicoes}
                maxLength={4000}
                disabled={ocupado}
                placeholder={t("Ex.: Remarcação sem custo com 24 horas de antecedência.")}
                onChange={(e) => setCondicoes(e.target.value)}
              />
            </Campo>
            <MaisOpcoes>
              <Campo
                nome={t("Título da proposta")}
                para="titulo-da-proposta"
                ajuda={t("É o nome que aparece para o cliente e na lista.")}
              >
                <input
                  id="titulo-da-proposta"
                  className={CAMPO}
                  value={titulo}
                  maxLength={200}
                  disabled={ocupado}
                  onChange={(e) => setTituloEscrito(e.target.value)}
                />
              </Campo>
            </MaisOpcoes>
          </div>
        </QuadroDaTela>

        <PapelDaProposta
          titulo={titulo}
          cliente={cliente}
          numero={null}
          validade={validade || null}
          itens={itens}
          moeda={moeda}
          condicoes={condicoes}
        />
      </div>

      {descartando && <JanelaDescartar aoFechar={() => setDescartando(false)} aoDescartar={sair} />}

      <Dialog open={rascunho !== null} onOpenChange={(v) => !v && !ocupado && setRascunho(null)}>
        <DialogContent data-testid="rascunho-existente">
          <DialogHeader>
            <DialogTitle>
              {cliente
                ? t("{nome} já tem um rascunho").replace("{nome}", () => cliente.split(/\s+/)[0]!)
                : t("Este negócio já tem um rascunho")}
            </DialogTitle>
            <DialogDescription>{comecou ?? t("Cada negócio tem um rascunho por vez.")}</DialogDescription>
          </DialogHeader>
          <p>
            {podeDescartar
              ? t("Você pode continuar de onde ele parou ou começar outro.")
              : t("Continue o rascunho que já existe. Descartar é com um gestor.")}
          </p>
          <DialogFooter>
            {podeDescartar ? (
              <Button variant="outline" disabled={ocupado} onClick={() => void descartarECriar()}>
                {t("Descartar e criar outro")}
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setRascunho(null)}>
                {t("Cancelar")}
              </Button>
            )}
            <Button disabled={ocupado} onClick={() => router.push(`/app/proposals/${rascunho!.aberto.id}`)}>
              {t("Abrir rascunho")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

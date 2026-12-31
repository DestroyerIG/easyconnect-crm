"use client";
/**
 * A fila de encaixe: quem quer ser avisado, a resposta à oferta e os prazos.
 *
 * Os prazos nascem em branco de propósito (doc 208): não há valor sugerido, e o
 * recurso só liga depois de a organização escolher os três.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import Link from "next/link";

import { VinculoDaMarcacao } from "@/components/agenda/VinculoDaMarcacao";
import { horaFalada } from "@/components/agenda/hora";
import { iniciaisDe } from "@/components/agenda/paleta";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CAMPO, Campo, Segmento } from "@/components/tela/Campo";
import { Liga } from "@/components/tela/SecaoDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { BOTAO_MAIS, TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePessoasDaAgenda } from "@/hooks/agenda/usePessoasDaAgenda";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { dataDeParede } from "@/lib/agenda/fuso";
import { janelasDoPeriodo, periodoDasJanelas, type PeriodoDaEspera } from "@/lib/agenda/periodo-da-espera";
import { apiClient } from "@/lib/api/client";
import type { ScheduleWindow } from "@/lib/schemas/routing";
import { fusoUtilizavel } from "@/lib/tempo/fusos";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { DotsThree } from "@/lib/ui/icons";

type Config = {
  ativa: boolean;
  prazo_maximo_minutos: number;
  margem_antes_minutos: number;
  prazo_minimo_minutos: number;
};

type Inscricao = {
  id: string;
  contact_id: string;
  owner_user_id: string | null;
  contato: string | null;
  servico: string | null;
  status: "waiting" | "offered";
  janelas: ScheduleWindow[] | null;
  created_at: string;
  oferta_expira_em: string | null;
};

type Estado = { config: Config | null; fila: Inscricao[] };
type Tipo = { id: string; name: string };
type Resposta = "aceitar" | "recusar" | "sair";

const CHAVE = ["agenda", "lista-de-espera"];
const CAMPOS_DE_PRAZO = ["prazo_maximo_minutos", "margem_antes_minutos", "prazo_minimo_minutos"] as const;

const ACAO =
  "min-h-11 font-semibold text-cta-forte underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:text-text-subtle disabled:no-underline md:min-h-9";

function DialogoDosPrazos({ config, aoFechar }: { config: Config | null; aoFechar: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  // Quem abre isto com o recurso desligado veio para ligá-lo.
  const [ativa, setAtiva] = useState(config?.ativa || !config);
  const [prazos, setPrazos] = useState<Record<(typeof CAMPOS_DE_PRAZO)[number], string>>({
    prazo_maximo_minutos: config ? String(config.prazo_maximo_minutos) : "",
    margem_antes_minutos: config ? String(config.margem_antes_minutos) : "",
    prazo_minimo_minutos: config ? String(config.prazo_minimo_minutos) : "",
  });
  const faltaPrazo = CAMPOS_DE_PRAZO.some((campo) => prazos[campo] === "");
  const textos = {
    prazo_maximo_minutos: [t("Tempo para responder, em minutos"), t("Sem resposta até lá, a vaga vai para a próxima pessoa.")],
    margem_antes_minutos: [t("Folga antes do horário, em minutos"), t("A oferta termina sempre com esta folga antes do início.")],
    prazo_minimo_minutos: [t("Tempo mínimo para oferecer, em minutos"), t("Com menos tempo que isto, a vaga nem é oferecida.")],
  };

  const salvar = useMutation({
    mutationFn: () =>
      apiClient.patch("/api/v1/agenda/lista-de-espera", {
        ativa,
        prazo_maximo_minutos: Number(prazos.prazo_maximo_minutos),
        margem_antes_minutos: Number(prazos.margem_antes_minutos),
        prazo_minimo_minutos: Number(prazos.prazo_minimo_minutos),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CHAVE });
      aoFechar();
    },
    onError: (erro) => showApiError(erro),
  });

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Prazos da oferta")}</DialogTitle>
          <DialogDescription>{t("Quanto tempo cada pessoa tem para aceitar a vaga. Escolha os três.")}</DialogDescription>
        </DialogHeader>
        <form
          id="prazos-da-espera"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!faltaPrazo) salvar.mutate();
          }}
        >
          {CAMPOS_DE_PRAZO.map((campo) => (
            <Campo key={campo} nome={textos[campo][0]!} para={campo} ajuda={textos[campo][1]}>
              <input
                id={campo}
                type="number"
                inputMode="numeric"
                min={campo === "margem_antes_minutos" ? 0 : 1}
                max={1440}
                className={CAMPO}
                value={prazos[campo]}
                onChange={(e) => setPrazos({ ...prazos, [campo]: e.target.value })}
              />
            </Campo>
          ))}
          <Liga id="lista_de_espera_ativa" nome={t("Lista de espera ligada")} marcado={ativa} aoMudar={setAtiva}>
            {t("Desligada, ninguém novo entra na fila e nenhuma vaga é oferecida.")}
          </Liga>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
          <Button type="submit" form="prazos-da-espera" disabled={faltaPrazo || salvar.isPending}>
            {salvar.isPending ? t("Salvando…") : t("Salvar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogoDeAdicionar({ aoFechar }: { aoFechar: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [contatoId, setContatoId] = useState("");
  const [escolhido, setEscolhido] = useState("");
  const [donoId, setDonoId] = useState("");
  const [periodo, setPeriodo] = useState<PeriodoDaEspera>("qualquer");
  const [consentimento, setConsentimento] = useState(false);
  const pessoas = usePessoasDaAgenda();
  const { data: tipos } = useQuery({
    queryKey: ["agenda", "tipos"],
    queryFn: async () => (await apiClient.get<{ data: Tipo[] }>("/api/v1/agenda/tipos")).data,
  });
  const tipoId = escolhido || (tipos?.[0]?.id ?? "");

  const inscrever = useMutation({
    mutationFn: () =>
      apiClient.post("/api/v1/agenda/lista-de-espera", {
        contact_id: contatoId,
        event_type_id: tipoId,
        owner_user_id: donoId || null,
        janelas: janelasDoPeriodo(periodo),
        consentimento: true,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CHAVE });
      aoFechar();
    },
    onError: (erro) => showApiError(erro),
  });
  const pronto = Boolean(contatoId && tipoId && consentimento) && !inscrever.isPending;

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Adicionar à lista de espera")}</DialogTitle>
          <DialogDescription>{t("A IA avisa quando abrir uma vaga.")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <VinculoDaMarcacao soCliente contactId={contatoId} conversationId="" onChange={setContatoId} />
          <Campo nome={t("O que")} para="espera_tipo">
            <select id="espera_tipo" className={CAMPO} value={tipoId} onChange={(e) => setEscolhido(e.target.value)}>
              {(tipos ?? []).map((tipo) => (
                <option key={tipo.id} value={tipo.id}>
                  {tipo.name}
                </option>
              ))}
            </select>
          </Campo>
          <Campo nome={t("Com quem")} para="espera_dono">
            <select id="espera_dono" className={CAMPO} value={donoId} onChange={(e) => setDonoId(e.target.value)}>
              <option value="">{t("Qualquer pessoa")}</option>
              {(pessoas.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Segmento
            nome={t("Período")}
            valor={periodo}
            aoMudar={setPeriodo}
            opcoes={[
              { valor: "qualquer", nome: t("Qualquer hora") },
              { valor: "manha", nome: t("Manhã") },
              { valor: "tarde", nome: t("Tarde") },
              { valor: "noite", nome: t("Noite") },
            ]}
          />
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              className="size-5 flex-none accent-cta"
              checked={consentimento}
              onChange={(e) => setConsentimento(e.target.checked)}
            />
            {t("A pessoa aceitou ser avisada quando abrir uma vaga")}
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
          <Button onClick={() => inscrever.mutate()} disabled={!pronto}>
            {inscrever.isPending ? t("Adicionando…") : t("Adicionar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ListaDeEspera({
  fuso,
  podeConfigurar,
  podeOperar,
}: {
  fuso: string | null;
  podeConfigurar: boolean;
  podeOperar: boolean;
}) {
  const t = useT();
  const locale = useLocaleDeData();
  const qc = useQueryClient();
  const [aberto, setAberto] = useState<"adicionar" | "prazos" | null>(null);
  const pessoas = usePessoasDaAgenda();
  const { data, isError } = useQuery({
    queryKey: CHAVE,
    queryFn: async () => (await apiClient.get<{ data: Estado }>("/api/v1/agenda/lista-de-espera")).data,
  });
  const responder = useMutation({
    mutationFn: ({ id, acao }: { id: string; acao: Resposta }) =>
      apiClient.post(`/api/v1/agenda/lista-de-espera/${id}`, { acao }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: CHAVE }),
    onError: (erro) => showApiError(erro),
  });

  const ativa = data?.config?.ativa === true;
  const fila = data?.fila ?? [];
  const proximo = fila.find((i) => i.status === "waiting")?.id;
  const parede = (iso: string) => dataDeParede(new Date(iso), fusoUtilizavel(fuso));

  const situacao = (i: Inscricao) => {
    if (i.status === "offered") {
      const ate = i.oferta_expira_em ? horaFalada(format(parede(i.oferta_expira_em), "HH:mm"), t) : null;
      const prazo = ate ? t("Responde até {hora}").replace("{hora}", ate) : null;
      return (
        <div className="grid justify-items-start gap-1 max-md:justify-items-end">
          <Selo tom="ia">{t("IA avisou, aguardando")}</Selo>
          {prazo ? <span className="text-[13.5px] text-text-muted">{prazo}</span> : null}
        </div>
      );
    }
    return <Selo>{i.id === proximo ? t("Próximo da fila") : t("Na fila")}</Selo>;
  };

  const quer = (i: Inscricao) => {
    const periodo = periodoDasJanelas(i.janelas ?? []);
    const quando = {
      qualquer: t("qualquer hora"),
      manha: t("manhãs"),
      tarde: t("tardes"),
      noite: t("noites"),
    };
    const dono = pessoas.data?.find((p) => p.id === i.owner_user_id)?.nome;
    return (
      <>
        <span className="block">
          {[dono ?? (i.owner_user_id ? null : t("Qualquer pessoa")), periodo ? quando[periodo] : t("horários combinados")]
            .filter(Boolean)
            .join(", ")}
        </span>
        {i.servico ? <span className="block text-[13.5px] text-text-muted">{i.servico}</span> : null}
      </>
    );
  };

  const acoes = (i: Inscricao) => {
    if (!podeOperar) return null;
    const botao = (acao: Resposta, nome: string) => (
      <button type="button" className={ACAO} disabled={responder.isPending} onClick={() => responder.mutate({ id: i.id, acao })}>
        {nome}
      </button>
    );
    return (
      <div className="flex flex-wrap gap-x-4 md:justify-end">
        {i.status === "offered" ? botao("aceitar", t("Aceitou")) : null}
        {i.status === "offered" ? botao("recusar", t("Recusou")) : null}
        {botao("sair", t("Tirar da fila"))}
      </div>
    );
  };

  return (
    <div className="grid gap-5">
      <TopoDaTela
        titulo={t("Lista de espera")}
        frase={t("Quem quer ser avisado quando abrir um horário. A IA chama na ordem.")}
      >
        {ativa && podeOperar ? <Button onClick={() => setAberto("adicionar")}>{t("Adicionar pessoa")}</Button> : null}
        {ativa && podeConfigurar ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" data-so-icone className={BOTAO_MAIS} aria-label={t("Mais opções")}>
                <DotsThree size={22} weight="bold" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setAberto("prazos")}>{t("Prazos da oferta")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </TopoDaTela>

      {isError ? (
        <p role="alert" className="quina border border-border bg-surface p-6">
          {t("Não foi possível carregar a fila. Atualize a página.")}
        </p>
      ) : null}
      {!data && !isError ? <p className="text-text-muted">{t("Carregando…")}</p> : null}

      {data && !ativa ? (
        <section className="quina grid justify-items-start gap-3 border border-border bg-surface p-6 shadow-sm">
          <div>
            <h2 className="mb-1 font-display text-[23px] leading-[1.15] font-semibold">{t("A lista de espera está desligada")}</h2>
            <p className="max-w-[68ch] text-text-muted">
              {podeConfigurar
                ? t("Escolha quanto tempo cada pessoa tem para aceitar a vaga. Depois disso ela já pode ser usada.")
                : t("Quem gerencia a equipe escolhe os prazos e liga a lista aqui.")}
            </p>
          </div>
          {podeConfigurar ? <Button onClick={() => setAberto("prazos")}>{t("Escolher os prazos")}</Button> : null}
        </section>
      ) : null}

      {ativa && fila.length === 0 ? (
        <p className="quina border border-border bg-surface p-6 text-text-muted">
          {t("Ninguém na fila. Quando alguém quiser um horário que não tem vaga, adicione aqui.")}
        </p>
      ) : null}

      {fila.length > 0 ? (
        <TabelaDaTela
          rotulo={t("Lista de espera")}
          linhas={fila}
          chave={(i) => i.id}
          colunas={[
            {
              nome: t("Pessoa"),
              celula: (i) => {
                const nome = i.contato ?? t("Contato");
                return (
                  <Link
                    href={`/app/contacts/${i.contact_id}`}
                    className="flex items-center gap-3 font-semibold underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                  >
                    <span
                      aria-hidden
                      style={estiloDoAvatar(i.contact_id)}
                      className="grid size-[34px] flex-none place-items-center rounded-[50%_50%_50%_12px] text-xs font-semibold"
                    >
                      {iniciaisDe(nome)}
                    </span>
                    {nome}
                  </Link>
                );
              },
            },
            { nome: t("Situação"), celula: situacao },
            { nome: t("Quer"), celula: quer },
            { nome: t("Na fila desde"), celula: (i) => format(parede(i.created_at), t("d 'de' MMMM"), { locale }) },
            { nome: t("Ações"), soLeitor: true, celula: acoes },
          ]}
        />
      ) : null}

      {aberto === "adicionar" ? <DialogoDeAdicionar aoFechar={() => setAberto(null)} /> : null}
      {aberto === "prazos" ? <DialogoDosPrazos config={data?.config ?? null} aoFechar={() => setAberto(null)} /> : null}
    </div>
  );
}

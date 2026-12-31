"use client";

import { useState } from "react";

import { CAMPO, Campo, MaisOpcoes, NOME_DO_CAMPO, Segmento } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import {
  estaEncerrada,
  periodicidadeDaRegra,
  proximoEstadoAoAlternar,
  type EdicaoDaTarefa,
  type NegocioParaTarefa,
  type NovaTarefa,
  type PeriodicidadeDaSerie,
  type PrioridadeDaTarefa,
  type SituacaoDaTarefa,
  type Tarefa,
} from "@/lib/tarefas/tipos";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";
import { cn } from "@/lib/utils";

import { BuscaDeNegocio } from "./BuscaDeNegocio";

type Props = {
  aberto: boolean;
  aoMudarAbertura: (aberto: boolean) => void;
  /** `YYYY-MM-DD` vindo do clique numa célula do calendário. */
  prazoSugerido?: string;
  aoSalvar: (entrada: NovaTarefa) => Promise<unknown>;
  leadId?: string | null;
  contactId?: string | null;
  /**
   * A demanda do atendimento a que a tarefa nova fica presa (#2818). Quem cria
   * de dentro do inbox passa a demanda vigente da conversa: a tarefa nasce no
   * assunto que a originou, e volta para a lista de quem precisa cumpri-la.
   */
  demandaId?: string | null;
  /**
   * Quem nasce como responsável numa tarefa NOVA. O dossiê do negócio passa o
   * próprio usuário: quem anota "ligar sexta" no card quase sempre é quem vai
   * ligar. Ausente = ninguém, como antes.
   */
  responsavelPadrao?: string | null;
  /** Perguntar de qual negócio é a tarefa nova. Quem já sabe (a ficha, a conversa) não pergunta. */
  escolherNegocio?: boolean;
  /** Com ela, a janela de editar ganha o botão de excluir. Quem recebe pede a confirmação. */
  aoExcluir?: (tarefa: Tarefa) => void;
} & (
  | { tarefa?: null; aoEditar?: never }
  | { tarefa: Tarefa | null; aoEditar: (id: string, patch: EdicaoDaTarefa) => Promise<unknown> }
);

/** O valor do "ninguém" na escolha de quem faz. */
const NINGUEM = "__ninguem__";

/**
 * O valor do "não repete" na régua da repetição (#4595).
 *
 * Não é `PeriodicidadeDaSerie`: "não repete" não é uma periodicidade, é a
 * AUSÊNCIA de série. Misturar as duas faria a tela gravar `recurrence` com um
 * tipo que o banco não conhece.
 */
const NAO_REPETE = "nenhuma";
type EscolhaDaRepeticao = PeriodicidadeDaSerie | typeof NAO_REPETE;

/**
 * Um dia da semana no seletor da série (#4595).
 *
 * O rótulo chega JÁ traduzido — `t()` é de quem conhece o idioma, e um
 * `t(rotulo)` aqui seria chave montada em runtime, que o gate de espanhol
 * recusa. Este componente só desenha; a regra de marcar/desmarcar fica no
 * formulário, que é quem conhece o estado.
 */
function BotaoDeDia({
  rotulo,
  marcado,
  aoClicar,
}: {
  rotulo: string;
  marcado: boolean;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={marcado}
      onClick={aoClicar}
      className={cn(
        "min-h-9 rounded-[3px_11px_3px_11px] px-3 font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11",
        marcado ? "bg-cta text-cta-foreground" : "bg-accent-50 text-text-muted hover:text-text dark:bg-accent-soft",
      )}
    >
      {rotulo}
    </button>
  );
}

/**
 * ISO → os dois campos que a pessoa preenche, no fuso DELA.
 *
 * ⚠️ `toISOString().slice(0,10)` para a data era o do original, e ele lê o dia
 * em UTC: 31/12 às 21h em Brasília voltava como 01/01. A pessoa abriria para
 * editar e veria outro dia.
 */
function separaPrazo(iso: string | null | undefined): { dia: string; hora: string } {
  if (!iso) return { dia: "", hora: "09:00" };
  const d = new Date(iso);
  const dois = (n: number) => String(n).padStart(2, "0");
  return {
    dia: `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`,
    hora: `${dois(d.getHours())}:${dois(d.getMinutes())}`,
  };
}

export function FormularioDeTarefa({
  aberto,
  aoMudarAbertura,
  tarefa,
  prazoSugerido,
  aoSalvar,
  aoEditar,
  leadId,
  contactId,
  demandaId,
  responsavelPadrao,
  escolherNegocio = false,
  aoExcluir,
}: Props) {
  const t = useT();
  const usuario = useUser();
  const editando = Boolean(tarefa);
  // As opções vêm da MESMA régua que a rota usa para aceitar o responsável
  // (`lib/tarefas/responsavel.ts`): o que a lista oferece, o servidor grava.
  const membros = useAssignableMembers(aberto);

  // ⚠️ O ESTADO NASCE DAS PROPS, e não de um `useEffect` que dá setState no
  // corpo — que era o do original e o que o `react-hooks/set-state-in-effect`
  // acusa. Quem garante que o formulário reflete a tarefa certa é a `key` que o
  // pai passa: ela muda a cada abertura, então o componente REMONTA e o
  // inicializador roda de novo. Efeito para sincronizar props com estado é
  // render em cascata e uma janela em que a tela mostra a tarefa anterior.
  const prazoInicial = separaPrazo(tarefa?.due_date);
  const [titulo, setTitulo] = useState(tarefa?.title ?? "");
  const [descricao, setDescricao] = useState(tarefa?.description ?? "");
  const [dia, setDia] = useState(tarefa?.due_date ? prazoInicial.dia : (prazoSugerido ?? ""));
  const [hora, setHora] = useState(prazoInicial.hora);
  const [prioridade, setPrioridade] = useState<PrioridadeDaTarefa>(tarefa?.priority ?? "medium");
  const [situacao, setSituacao] = useState<SituacaoDaTarefa>(tarefa?.status ?? "pending");
  const responsavelInicial = (editando ? tarefa?.assigned_to : responsavelPadrao) ?? NINGUEM;
  const [responsavel, setResponsavel] = useState<string>(responsavelInicial);
  const [negocio, setNegocio] = useState<NegocioParaTarefa | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // ═══ A TAREFA QUE SE REPETE (#4595) ═══
  //
  // `diasDaSerie` é dia da semana LOCAL (domingo = 0, a mesma régua do banco) e
  // a HORA da série é o campo "Horário" acima: a pessoa já escolheu a hora da
  // tarefa, e pedir a mesma hora outra vez seria um campo a mais para errar.
  const regraDaTarefa = tarefa?.recurrence ?? null;
  const repeticaoInicial = regraDaTarefa?.ativa ? periodicidadeDaRegra(regraDaTarefa) : NAO_REPETE;
  const [repeticao, setRepeticao] = useState<EscolhaDaRepeticao>(repeticaoInicial);
  const [diasDaSerie, setDiasDaSerie] = useState<number[]>(regraDaTarefa?.dias ?? []);
  const [diaDoMes, setDiaDoMes] = useState<number>(regraDaTarefa?.dia_do_mes ?? 1);

  function alternarDia(dia: number) {
    setDiasDaSerie((atuais) =>
      atuais.includes(dia) ? atuais.filter((d) => d !== dia) : [...atuais, dia].sort((a, b) => a - b),
    );
  }

  /** `novaSituacao` é o "Marcar como feita": salva o que foi mexido e conclui no mesmo pedido. */
  async function enviar(novaSituacao: SituacaoDaTarefa = situacao) {
    if (!titulo.trim()) {
      setErro(t("Escreva um título para a tarefa."));
      return;
    }
    // Prazo é OPCIONAL — a coluna é nullable de propósito (migration 0210).
    // Sem dia não há hora que valha, e uma hora solta viraria "hoje às 9h" sem
    // ninguém ter pedido.
    const prazo = dia ? new Date(`${dia}T${hora || "00:00"}:00`).toISOString() : null;

    // Série sem dia escolhido não gera nada — recusar aqui é melhor que gravar
    // uma tarefa que a pessoa acredita que vai voltar na semana que vem.
    if (repeticao === "semanal" && diasDaSerie.length === 0) {
      setErro(t("Escolha ao menos um dia da semana para a tarefa se repetir."));
      return;
    }
    if (repeticao === "mensal" && (diaDoMes < 1 || diaDoMes > 31)) {
      setErro(t("Escolha um dia do mês entre 1 e 31."));
      return;
    }

    let recurrence: NovaTarefa["recurrence"];
    if (repeticao === NAO_REPETE) {
      if (regraDaTarefa?.ativa) recurrence = null;
    } else {
      // The deadline input uses the operator's clock. The series stores the
      // organization's wall hour, which can differ even for the same instant.
      const horaEscolhida = Number((hora || "09:00").slice(0, 2));
      const horaMudou = horaEscolhida !== Number(prazoInicial.hora.slice(0, 2));
      if (
        repeticao !== repeticaoInicial ||
        horaMudou ||
        (repeticao === "semanal" && diasDaSerie.join() !== regraDaTarefa?.dias.join()) ||
        (repeticao === "mensal" && diaDoMes !== regraDaTarefa?.dia_do_mes)
      ) {
        recurrence = {
          tipo: repeticao,
          dias: repeticao === "semanal" ? diasDaSerie : [],
          dia_do_mes: repeticao === "mensal" ? diaDoMes : null,
          hora: regraDaTarefa?.ativa && !horaMudou ? regraDaTarefa.hora : horaEscolhida,
          ativa: true,
        };
      }
    }

    setSalvando(true);
    setErro(null);
    try {
      const assignedTo = responsavel === NINGUEM ? null : responsavel;
      if (tarefa) {
        // Only send edits. Another operator may already have completed the task.
        // Compare the displayed deadline so a minute-only input never rounds
        // an untouched instant and rearms its reminder.
        const patch: EdicaoDaTarefa = {};
        if (titulo.trim() !== tarefa.title.trim()) patch.title = titulo.trim();
        if (descricao.trim() !== (tarefa.description ?? "").trim()) {
          patch.description = descricao.trim() || null;
        }
        if (dia !== prazoInicial.dia || (dia && hora !== prazoInicial.hora)) patch.due_date = prazo;
        if (prioridade !== tarefa.priority) patch.priority = prioridade;
        if (novaSituacao !== tarefa.status) patch.status = novaSituacao;
        if (recurrence !== undefined) patch.recurrence = recurrence;
        if (responsavel !== responsavelInicial) patch.assigned_to = assignedTo;
        if (Object.keys(patch).length) await aoEditar(tarefa.id, patch);
      } else {
        await aoSalvar({
          title: titulo.trim(),
          description: descricao.trim() || null,
          due_date: prazo,
          priority: prioridade,
          status: situacao,
          ...(recurrence !== undefined ? { recurrence } : {}),
          lead_id: leadId ?? negocio?.id ?? null,
          contact_id: contactId ?? negocio?.contact_id ?? null,
          demanda_id: demandaId ?? null,
          assigned_to: assignedTo,
        });
      }
      aoMudarAbertura(false);
    } catch (falha) {
      // A mensagem do servidor quando ela existe: ela nomeia o campo recusado.
      setErro(falha instanceof Error ? falha.message : t("Não foi possível salvar a tarefa."));
    } finally {
      setSalvando(false);
    }
  }

  const clienteDaTarefa = tarefa?.lead?.contact ?? tarefa?.contact;
  const deQuem = clienteDaTarefa ? rotuloDoContato(clienteDaTarefa, t) : tarefa?.lead?.title;
  const frase = !tarefa
    ? t("O que foi combinado, com prazo e responsável.")
    : !deQuem
      ? null
      : (tarefa.lead ? t("Do negócio de {nome}.") : t("Da conversa com {nome}.")).replace("{nome}", () => deQuem);

  return (
    <Dialog open={aberto} onOpenChange={aoMudarAbertura}>
      <DialogContent {...(frase ? {} : { "aria-describedby": undefined })}>
        <DialogHeader>
          <DialogTitle>{tarefa ? tarefa.title : t("Nova tarefa")}</DialogTitle>
          {frase ? <DialogDescription>{frase}</DialogDescription> : null}
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void enviar();
          }}
          className="grid gap-4"
        >
          <Campo nome={t("O que precisa ser feito")} para="tarefa-titulo">
            <input
              id="tarefa-titulo"
              className={CAMPO}
              value={titulo}
              maxLength={255}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder={t("Ex.: ligar para fechar a proposta")}
              autoFocus={!editando}
            />
          </Campo>

          <Campo nome={t("Detalhes")} para="tarefa-descricao">
            <textarea
              id="tarefa-descricao"
              // Começa com a altura de um campo e cresce com o texto.
              rows={1}
              className={cn(CAMPO, "field-sizing-content max-h-40 resize-none")}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder={t("O que você vai querer lembrar")}
            />
          </Campo>

          {/* A hora só aparece quando há o que marcar: um dia ou uma repetição. */}
          <div className={cn("grid gap-3", (dia || repeticao !== NAO_REPETE) && "grid-cols-2")}>
            <Campo nome={t("Prazo")} para="tarefa-dia">
              <input id="tarefa-dia" type="date" className={CAMPO} value={dia} onChange={(e) => setDia(e.target.value)} />
            </Campo>
            {dia || repeticao !== NAO_REPETE ? (
              <Campo nome={t("Horário")} para="tarefa-hora">
                <input
                  id="tarefa-hora"
                  type="time"
                  className={CAMPO}
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                />
              </Campo>
            ) : null}
          </div>

          {/* ═══ A TAREFA QUE SE REPETE (#4595) ═══
              A hora da série é o campo "Horário" acima. Os dias são os do relógio
              da EMPRESA (o servidor converte), e nenhum dia marcado é recusado no
              envio. O TIPO vai gravado, não inferido: "todo dia" e "toda semana
              nos sete dias" produzem as mesmas datas. */}
          <Campo
            nome={t("Repetir")}
            para="tarefa-repetir"
            ajuda={
              repeticao === "diaria"
                ? t("A tarefa volta todo dia nesse horário, no fuso da empresa.")
                : repeticao === "semanal"
                  ? t("A tarefa volta nos dias escolhidos, nesse horário, no fuso da empresa.")
                  : repeticao === "mensal"
                    ? t("A tarefa volta todo mês nesse dia e horário, no fuso da empresa.")
                    : undefined
            }
          >
            <select
              id="tarefa-repetir"
              className={CAMPO}
              value={repeticao}
              onChange={(e) => setRepeticao(e.target.value as EscolhaDaRepeticao)}
            >
              <option value={NAO_REPETE}>{t("Não repete")}</option>
              <option value="diaria">{t("Todo dia")}</option>
              <option value="semanal">{t("Toda semana")}</option>
              <option value="mensal">{t("Todo mês")}</option>
            </select>
          </Campo>
          {repeticao === "semanal" ? (
            <div role="group" aria-labelledby="tarefa-dias">
              <span id="tarefa-dias" className={NOME_DO_CAMPO}>
                {t("Em quais dias")}
              </span>
              <div className="flex flex-wrap gap-1.5">
                <BotaoDeDia rotulo={t("Dom")} marcado={diasDaSerie.includes(0)} aoClicar={() => alternarDia(0)} />
                <BotaoDeDia rotulo={t("Seg")} marcado={diasDaSerie.includes(1)} aoClicar={() => alternarDia(1)} />
                <BotaoDeDia rotulo={t("Ter")} marcado={diasDaSerie.includes(2)} aoClicar={() => alternarDia(2)} />
                <BotaoDeDia rotulo={t("Qua")} marcado={diasDaSerie.includes(3)} aoClicar={() => alternarDia(3)} />
                <BotaoDeDia rotulo={t("Qui")} marcado={diasDaSerie.includes(4)} aoClicar={() => alternarDia(4)} />
                <BotaoDeDia rotulo={t("Sex")} marcado={diasDaSerie.includes(5)} aoClicar={() => alternarDia(5)} />
                <BotaoDeDia rotulo={t("Sáb")} marcado={diasDaSerie.includes(6)} aoClicar={() => alternarDia(6)} />
              </div>
            </div>
          ) : null}
          {repeticao === "mensal" ? (
            <Campo nome={t("Dia do mês")} para="tarefa-dia-do-mes">
              <input
                id="tarefa-dia-do-mes"
                type="number"
                min={1}
                max={31}
                className={CAMPO}
                value={String(diaDoMes)}
                onChange={(e) => setDiaDoMes(Number(e.target.value))}
              />
            </Campo>
          ) : null}

          <Segmento
            nome={t("Prioridade")}
            valor={prioridade}
            aoMudar={setPrioridade}
            opcoes={[
              { valor: "medium", nome: t("Média") },
              { valor: "low", nome: t("Baixa") },
              { valor: "high", nome: t("Alta") },
              { valor: "urgent", nome: t("Urgente") },
            ]}
          />

          <Campo nome={t("Quem faz")} para="tarefa-responsavel">
            <select
              id="tarefa-responsavel"
              className={CAMPO}
              value={responsavel}
              onChange={(e) => setResponsavel(e.target.value)}
            >
              <option value={NINGUEM}>{t("Ninguém ainda")}</option>
              {(membros.data ?? []).map((membro) => (
                <option key={membro.user_id} value={membro.user_id}>
                  {membro.user_id === usuario.id ? t("Você") : rotuloDoMembro(membro, t)}
                </option>
              ))}
              {/* O responsável de hoje pode não estar mais na lista (saiu da
                  equipe): ele continua como opção, e quem abre vê que a tarefa
                  tem dono. */}
              {responsavelInicial !== NINGUEM &&
              !(membros.data ?? []).some((m) => m.user_id === responsavelInicial) ? (
                <option value={responsavelInicial}>
                  {responsavelInicial === usuario.id
                    ? t("Você")
                    : membros.isSuccess
                      ? t("Fora da equipe")
                      : t("Carregando…")}
                </option>
              ) : null}
            </select>
          </Campo>

          {!editando && escolherNegocio ? (
            <BuscaDeNegocio id="tarefa-negocio" opcional escolhido={negocio} aoEscolher={setNegocio} />
          ) : null}

          <MaisOpcoes>
            <Campo nome={t("Situação")} para="tarefa-situacao">
              <select
                id="tarefa-situacao"
                className={CAMPO}
                value={situacao}
                onChange={(e) => setSituacao(e.target.value as SituacaoDaTarefa)}
              >
                <option value="pending">{t("Ainda não começou")}</option>
                <option value="in_progress">{t("Em andamento")}</option>
                <option value="done">{t("Feita")}</option>
                <option value="cancelled">{t("Cancelada")}</option>
              </select>
            </Campo>
          </MaisOpcoes>

          {erro ? (
            <p role="alert" className="text-error-fg">
              {erro}
            </p>
          ) : null}

          <DialogFooter>
            {tarefa ? (
              <>
                {aoExcluir ? (
                  <Button type="button" variant="outline" disabled={salvando} onClick={() => aoExcluir(tarefa)}>
                    {t("Excluir")}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  disabled={salvando}
                  onClick={() => void enviar(proximoEstadoAoAlternar(tarefa.status))}
                >
                  {estaEncerrada(tarefa) ? t("Reabrir a tarefa") : t("Marcar como feita")}
                </Button>
                <Button type="submit" disabled={salvando}>
                  {salvando ? t("Salvando…") : t("Salvar")}
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="outline" disabled={salvando} onClick={() => aoMudarAbertura(false)}>
                  {t("Cancelar")}
                </Button>
                <Button type="submit" disabled={salvando}>
                  {salvando ? t("Criando…") : t("Criar tarefa")}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

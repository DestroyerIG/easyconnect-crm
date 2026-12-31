"use client";
/**
 * "AVISO DE AGENDAMENTO" — a tela que liga o aviso, escolhe para onde ele vai
 * e prova que ele sai.
 *
 * O desenho é o da tela do aviso de caso
 * (`app/app/ai/cases/avisos/_components/AvisoNoWhatsApp.tsx`):
 *
 * - **o formulário renasce por `key`** quando o servidor confirma a gravação,
 *   e não por `useEffect` (o ESLint acusa `setState` em cascata);
 * - **`aviso_numero_de_cliente` é uma pergunta**, mostrada com a consequência
 *   e reenviada com a confirmação;
 * - **o teste manda de verdade**, com o preço escrito antes do clique.
 *
 * O que é próprio desta tela é a opção "usar o mesmo número do aviso de caso",
 * que vem marcada quando o aviso de caso já tem número. Ela é uma REFERÊNCIA:
 * trocar o número do aviso de caso troca também o destino destes avisos.
 *
 * O seletor filtra por CAPACIDADE (`aceitaMensagemLivre`), nunca por provedor —
 * `pnpm lint:channels` reprova nome de provedor fora de `lib/channels/`.
 */
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { CAMPO, Campo } from "@/components/tela/Campo";
import { Liga, SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { Selo } from "@/components/tela/Selo";
import { TabelaDaTela } from "@/components/tela/TabelaDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAvisoDeAgendamento,
  useGruposDaConexao,
  useSalvarAvisoDeAgendamento,
  useTestarAvisoDeAgendamento,
} from "@/hooks/agenda/useAvisoDeAgendamento";
import { useTelefoneExemplo } from "@/hooks/contacts/useTelefoneExemplo";
import { useT } from "@/hooks/i18n/useT";
import {
  SEM_GRUPO,
  conexaoQueEnviaDoRascunho,
  mudarRascunhoDoAviso,
  numeroPareceDeForaDoBrasil,
  oQueFaltaParaLigar,
  type RascunhoDoAvisoDeAgendamento,
} from "@/lib/agenda/rascunho-do-aviso-de-agendamento";
import type { EstadoDaTelaDoAvisoDeAgendamento } from "@/lib/agenda/tela-do-aviso-de-agendamento";
import {
  FRASE_DO_STATUS_DE_AGENDAMENTO,
  type StatusDaEntregaDeAgendamento,
} from "@/lib/agenda/vocabulario-do-aviso-de-agendamento";
import { ApiError } from "@/lib/api/types";
import { normalizarTelefoneDeAviso, telefoneDeAvisoValido } from "@/lib/escalacao/estado-do-aviso";
import { FRASE_DO_ERRO_DO_AVISO } from "@/lib/escalacao/vocabulario-do-aviso";

const FRASE_DO_ESPACAMENTO =
  "Este número mandou uma mensagem agora há pouco. O WhatsApp exige um intervalo entre elas — tente de novo em alguns segundos.";

const TITULO_DO_EVENTO: Record<string, string> = {
  "appointment.created": "Novo agendamento",
  "appointment.rescheduled": "Remarcado",
  "appointment.cancelled": "Cancelado",
};

/** O título de uma entrega na lista — o lembrete antes do horário (9326) não tem evento. */
function tituloDaEntrega(tipo: string, evento: string | null): string {
  if (tipo === "resumo") return "Resumo do dia";
  if (tipo === "lembrete") return "Lembrete antes do horário";
  return TITULO_DO_EVENTO[evento ?? ""] ?? "Aviso";
}

type Rascunho = RascunhoDoAvisoDeAgendamento;

function rascunhoDoEstado(estado: EstadoDaTelaDoAvisoDeAgendamento): Rascunho {
  if (!estado.config) {
    return {
      usaNumeroDoCaso: estado.aviso_de_caso !== null,
      canal: "",
      telefone: "",
      grupo: SEM_GRUPO,
      ligado: false,
      lembrarAntes: false,
      resumoSoComAgendamento: false,
    };
  }
  return {
    usaNumeroDoCaso: estado.config.usa_numero_do_aviso_de_caso,
    canal: estado.config.channel_session_id ?? "",
    telefone: estado.config.telefone ?? "",
    grupo: estado.config.grupo ?? SEM_GRUPO,
    ligado: estado.config.ligado,
    lembrarAntes: estado.config.lembrar_antes === true,
    resumoSoComAgendamento: estado.config.resumo_so_com_agendamento === true,
  };
}

/** O topo da tela. O botão de salvar só existe quando há o que salvar. */
function Topo({ children }: { children?: ReactNode }) {
  const t = useT();
  return (
    <TopoDaTela titulo={t("Avisos de horário")} frase={t("Receba no WhatsApp cada mudança e um resumo do dia.")}>
      {children}
    </TopoDaTela>
  );
}

export function AvisoDeAgendamento() {
  const t = useT();
  const { data: estado, isLoading, error } = useAvisoDeAgendamento();

  if (isLoading) {
    return (
      <div className="grid gap-3.5">
        <Topo />
        <Skeleton className="quina h-64 w-full" />
        <Skeleton className="quina h-32 w-full" />
      </div>
    );
  }

  if (error || !estado) {
    return (
      <div className="grid gap-5">
        <Topo />
        <p role="alert" className="quina border border-border bg-surface p-6">
          {t(
            "Não foi possível abrir esta tela agora. Atualize a página; se continuar, avise quem instalou o sistema.",
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3.5">
      <FormularioDoAviso key={estado.config?.atualizado_em ?? "sem-configuracao"} estado={estado} />
      <EntregasDoAviso estado={estado} />
    </div>
  );
}

function FormularioDoAviso({ estado }: { estado: EstadoDaTelaDoAvisoDeAgendamento }) {
  const t = useT();
  const salvar = useSalvarAvisoDeAgendamento();
  const testar = useTestarAvisoDeAgendamento();
  const telefoneExemplo = useTelefoneExemplo();
  const [rascunho, setRascunho] = useState<Rascunho>(() => rascunhoDoEstado(estado));
  const [confirmarContato, setConfirmarContato] = useState<string | null>(null);

  const oferecidas = estado.conexoes.filter((c) => c.aceitaMensagemLivre);
  const temAvisoDeCaso = estado.aviso_de_caso !== null;
  const usaCaso = rascunho.usaNumeroDoCaso && temAvisoDeCaso;
  const telefoneOk = telefoneDeAvisoValido(rascunho.telefone);
  const falta = oQueFaltaParaLigar({
    usaNumeroDoCaso: usaCaso,
    conexaoOferecida: oferecidas.some((c) => c.id === rascunho.canal),
    telefoneOk,
  });
  const destinoOk = falta === null;
  const podeSalvar = destinoOk && !salvar.isPending;
  const jaSalvo = estado.config !== null;
  const conexaoDoCaso = estado.conexoes.find((c) => c.id === estado.aviso_de_caso?.channel_session_id);
  const conexaoQueEnvia = conexaoQueEnviaDoRascunho(rascunho, estado.aviso_de_caso);
  const grupos = useGruposDaConexao(conexaoQueEnvia);
  // Trocar a conexão que envia zera o grupo: ele era da conexão anterior (R1, issue #1).
  const mudar = (mudanca: Partial<Rascunho>) =>
    setRascunho((r) => mudarRascunhoDoAviso(r, mudanca, estado.aviso_de_caso));

  async function enviar(confirma: boolean) {
    try {
      await salvar.mutateAsync({
        usa_numero_do_aviso_de_caso: usaCaso,
        ...(usaCaso ? {} : { channel_session_id: rascunho.canal, telefone: rascunho.telefone }),
        grupo: rascunho.grupo === SEM_GRUPO ? null : rascunho.grupo,
        ligado: rascunho.ligado,
        lembrar_antes: rascunho.ligado ? rascunho.lembrarAntes === true : false,
        // Desligar os avisos não apaga esta escolha: ela volta como estava
        // quando os avisos forem religados.
        resumo_so_com_agendamento: rascunho.resumoSoComAgendamento === true,
        ...(confirma ? { confirma_contato: true } : {}),
      });
      setConfirmarContato(null);
      toast.success(t("Aviso salvo."));
    } catch (erro) {
      if (erro instanceof ApiError && erro.code === "aviso_numero_de_cliente") {
        setConfirmarContato(erro.message);
        return;
      }
      toast.error(erro instanceof ApiError ? erro.message : t("Não foi possível salvar o aviso. Tente de novo."));
    }
  }

  const fraseDoMotivo = (codigo: string | undefined) =>
    codigo === "espacamento"
      ? t(FRASE_DO_ESPACAMENTO)
      : codigo && codigo in FRASE_DO_ERRO_DO_AVISO
        ? t(FRASE_DO_ERRO_DO_AVISO[codigo as keyof typeof FRASE_DO_ERRO_DO_AVISO])
        : t("O aviso de teste não saiu.");

  async function mandarTeste() {
    try {
      const r = await testar.mutateAsync();
      if (r.enviado) {
        toast.success(
          r.grupo?.enviado
            ? t("Aviso de teste enviado ao número e ao grupo. Confira o WhatsApp.")
            : t("Aviso de teste enviado. Confira o WhatsApp desse número."),
        );
      } else {
        toast.error(fraseDoMotivo(r.codigo));
        if (r.grupo?.enviado) toast.success(t("Aviso de teste enviado ao grupo. Confira o WhatsApp."));
      }
      if (r.grupo && !r.grupo.enviado) {
        toast.error(`${t("O teste não chegou ao grupo.")} ${fraseDoMotivo(r.grupo.codigo)}`);
      }
    } catch (erro) {
      toast.error(erro instanceof ApiError ? erro.message : t("Não foi possível mandar o teste agora."));
    }
  }

  const mudou = JSON.stringify(rascunho) !== JSON.stringify(rascunhoDoEstado(estado));
  const descartar = () => {
    setRascunho(rascunhoDoEstado(estado));
    setConfirmarContato(null);
  };

  return (
    <>
      <div className="mb-1.5">
        <Topo>
          {mudou ? (
            <Button variant="outline" onClick={descartar} disabled={salvar.isPending}>
              {t("Descartar")}
            </Button>
          ) : null}
          <Button onClick={() => void enviar(false)} disabled={!podeSalvar}>
            {salvar.isPending ? t("Salvando…") : t("Salvar alterações")}
          </Button>
        </Topo>
      </div>

      {confirmarContato ? (
        <div
          role="alert"
          className="quina grid gap-3 border border-error/40 bg-surface p-5 shadow-sm"
          data-testid="confirmar-numero-de-cliente"
        >
          <div>
            <p className="font-semibold">{confirmarContato}</p>
            <p className="text-text-muted">
              {t("Esse número passa a ser só da equipe: o que ele mandar deixa de virar atendimento.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="destructive" onClick={() => void enviar(true)}>
              {t("Usar mesmo assim")}
            </Button>
            <Button variant="outline" onClick={() => setConfirmarContato(null)}>
              {t("Escolher outro número")}
            </Button>
          </div>
        </div>
      ) : null}

      <SecaoDaTela
        titulo={t("Quando avisar")}
        frase={t("Das 22h às 7h nada é enviado. O que for marcado nesse horário aparece no resumo das 7h.")}
      >
        <Liga
          id="ligado"
          nome={t("Receber avisos de agendamento no WhatsApp")}
          marcado={rascunho.ligado}
          desligado={!destinoOk}
          aoMudar={(v) => setRascunho((r) => ({ ...r, ligado: v }))}
        >
          {falta ? (
            <span className="text-espera-texto" data-testid="o-que-falta-para-ligar">
              {falta === "conexao_e_numero"
                ? t("Para ligar, escolha a conexão que envia e preencha o número que recebe os avisos.")
                : falta === "conexao"
                  ? t("Para ligar, escolha a conexão que envia os avisos.")
                  : t("Para ligar, preencha o número completo que recebe os avisos.")}
            </span>
          ) : (
            t("Assim que um horário for marcado, remarcado ou cancelado, com o cliente, o serviço e quem atende.")
          )}
        </Liga>
        <Liga
          id="lembrar-antes"
          testId="lembrar-antes-do-horario"
          nome={t("Também me lembrar antes de cada horário")}
          marcado={rascunho.ligado && rascunho.lembrarAntes === true}
          desligado={!rascunho.ligado}
          aoMudar={(v) => setRascunho((r) => ({ ...r, lembrarAntes: v }))}
        >
          {t(
            "Junto com o lembrete do cliente, com o link quando a reunião for pelo Google Meet.",
          )}
        </Liga>
        <Liga
          id="resumo-so-com-agendamento"
          testId="resumo-so-com-agendamento"
          nome={t("Enviar o resumo do dia só quando houver agendamento")}
          marcado={rascunho.ligado && rascunho.resumoSoComAgendamento === true}
          desligado={!rascunho.ligado}
          aoMudar={(v) => setRascunho((r) => ({ ...r, resumoSoComAgendamento: v }))}
        >
          {t(
            "Sem horário no dia e sem mudança durante a noite, o resumo das 7h não sai.",
          )}
        </Liga>
      </SecaoDaTela>

      <SecaoDaTela titulo={t("Quem recebe")} frase={t("Um número e, se quiser, um grupo da equipe.")}>
        <div>
          <label className="flex min-h-11 items-center gap-3 font-semibold md:min-h-0">
            <input
              type="checkbox"
              className="size-5 flex-none accent-cta"
              checked={usaCaso}
              disabled={!temAvisoDeCaso || salvar.isPending}
              onChange={(e) => mudar({ usaNumeroDoCaso: e.target.checked })}
            />
            {t("Usar o mesmo número do aviso de caso")}
          </label>
          <p className="mt-1 text-[14.5px] text-text-muted" data-testid="numero-do-caso">
            {temAvisoDeCaso
              ? `${t("Os avisos vão para")} ${estado.aviso_de_caso?.destino_mascarado}${
                  conexaoDoCaso ? `, ${t("enviados por")} ${conexaoDoCaso.nome}` : ""
                }. ${t("Se você trocar esse número no aviso de caso, estes avisos acompanham.")}`
              : t("O aviso de caso ainda não tem número. Escolha abaixo um número só para a agenda.")}
          </p>
        </div>

        {!usaCaso ? (
          <>
            <Campo
              nome={t("Número")}
              para="telefone"
              ajuda={
                <>
                  {t("Comece pelo código do país. Um celular do Brasil fica assim: +55, DDD e o número.")}
                  {rascunho.telefone !== "" && !telefoneOk ? (
                    <span className="block text-error-fg" data-testid="telefone-invalido">
                      {t("Esse número ainda não está completo.")}
                    </span>
                  ) : null}
                  {numeroPareceDeForaDoBrasil(rascunho.telefone, telefoneExemplo) ? (
                    <span className="block text-espera-texto" data-testid="telefone-fora-do-brasil">
                      {t("Esse número não começa com +55. Ele é de fora do Brasil? Se for, pode seguir; se não, comece por +55 e o DDD.")}
                    </span>
                  ) : null}
                </>
              }
            >
              <input
                id="telefone"
                inputMode="tel"
                className={CAMPO}
                placeholder={telefoneExemplo}
                value={rascunho.telefone}
                onChange={(e) => setRascunho((r) => ({ ...r, telefone: normalizarTelefoneDeAviso(e.target.value) }))}
                aria-invalid={rascunho.telefone !== "" && !telefoneOk}
              />
            </Campo>
            <Campo
              nome={t("Conexão que envia os avisos")}
              para="conexao"
              ajuda={
                oferecidas.length === 0
                  ? t("Nenhum número conectado consegue mandar estes avisos. Conecte um WhatsApp em Conexões.")
                  : t("Só aparecem aqui os números que conseguem mandar uma mensagem a qualquer hora.")
              }
            >
              <Select value={rascunho.canal} onValueChange={(v) => mudar({ canal: v })} disabled={oferecidas.length === 0}>
                <SelectTrigger id="conexao" className={CAMPO}>
                  <SelectValue placeholder={t("Escolha um número conectado")} />
                </SelectTrigger>
                <SelectContent>
                  {oferecidas.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
          </>
        ) : null}

        <Campo
          nome={t("Grupo do WhatsApp que também recebe os avisos")}
          para="grupo"
          opcional
          ajuda={
            grupos.isError
              ? t("Não foi possível listar os grupos desta conexão agora. Confira se ela está conectada.")
              : t("A equipe vê no grupo os mesmos avisos e o resumo das 7h, sem ninguém repassar.")
          }
        >
          <Select
            value={rascunho.grupo}
            onValueChange={(v) => setRascunho((r) => ({ ...r, grupo: v }))}
            disabled={!conexaoQueEnvia || grupos.isLoading}
          >
            <SelectTrigger id="grupo" className={CAMPO} data-testid="grupo-do-aviso">
              <SelectValue placeholder={t("Nenhum grupo")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_GRUPO}>{t("Nenhum grupo")}</SelectItem>
              {(grupos.data ?? [])
                .filter((g) => g.presente || g.chatId === rascunho.grupo)
                .map((g) => (
                  <SelectItem key={g.chatId} value={g.chatId}>
                    {g.subject ?? g.chatId}
                  </SelectItem>
                ))}
              {rascunho.grupo !== SEM_GRUPO &&
              rascunho.grupo === estado.config?.grupo &&
              !grupos.data?.some((g) => g.chatId === rascunho.grupo) ? (
                <SelectItem value={rascunho.grupo}>{t("Grupo salvo")}</SelectItem>
              ) : null}
            </SelectContent>
          </Select>
        </Campo>

        <div>
          <Button variant="outline" onClick={() => void mandarTeste()} disabled={!jaSalvo || testar.isPending}>
            {testar.isPending ? t("Enviando…") : t("Enviar teste")}
          </Button>
          {testar.data?.enviado || testar.data?.grupo?.enviado ? (
            <p className="mt-2 font-semibold" data-testid="teste-enviado-para">
              {[
                testar.data.enviado ? `${t("Enviado para")} ${testar.data.destinoMascarado ?? ""}` : null,
                testar.data.grupo?.enviado
                  ? `${testar.data.enviado ? t("e para o grupo") : t("Enviado para o grupo")} ${
                      grupos.data?.find((g) => g.chatId === estado.config?.grupo)?.subject ?? ""
                    }`
                  : null,
              ]
                .filter(Boolean)
                .join(" ")
                .trim()}
            </p>
          ) : null}
          <p className="mt-2 text-[14.5px] text-text-muted">
            {t("O teste manda uma mensagem de verdade e conta no limite diário desse número. Salve antes de testar.")}
          </p>
        </div>
      </SecaoDaTela>
    </>
  );
}

/** No relógio da empresa; fuso inválido cai no do navegador em vez de quebrar a lista. */
function dataEHora(instante: Date, fuso: string): string {
  try {
    return instante.toLocaleString(undefined, { timeZone: fuso, dateStyle: "short", timeStyle: "short" });
  } catch {
    return instante.toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
  }
}

function EntregasDoAviso({ estado }: { estado: EstadoDaTelaDoAvisoDeAgendamento }) {
  const t = useT();
  return (
    <section className="mt-3 grid gap-3" data-testid="entregas-do-aviso-de-agendamento">
      <h2 className="font-display text-[23px] leading-[1.15] font-semibold">{t("Últimos avisos")}</h2>
      {estado.entregas.length === 0 ? (
        <p className="quina border border-border bg-surface p-6 text-text-muted">
          {t("Nenhum aviso ainda. Quando um horário for marcado com o aviso ligado, ele aparece aqui.")}
        </p>
      ) : (
        <TabelaDaTela
          rotulo={t("Últimos avisos")}
          linhas={estado.entregas}
          chave={(e) => e.id}
          colunas={[
            { nome: t("Aviso"), celula: (e) => <b className="font-semibold">{t(tituloDaEntrega(e.tipo, e.evento))}</b> },
            {
              nome: t("Situação"),
              celula: (e) => {
                const erro =
                  e.erro_codigo && e.erro_codigo in FRASE_DO_ERRO_DO_AVISO
                    ? t(FRASE_DO_ERRO_DO_AVISO[e.erro_codigo as keyof typeof FRASE_DO_ERRO_DO_AVISO])
                    : null;
                return (
                  <>
                    <Selo tom={erro ? "espera" : e.enviado_em ? "ok" : "neutro"}>
                      {t(FRASE_DO_STATUS_DE_AGENDAMENTO[e.status as StatusDaEntregaDeAgendamento] ?? "Aviso")}
                    </Selo>
                    {erro ? <span className="mt-1 block text-[13.5px] text-text-muted">{erro}</span> : null}
                  </>
                );
              },
            },
            { nome: t("Para"), celula: (e) => e.destino_mascarado ?? null },
            { nome: t("Quando"), celula: (e) => dataEHora(new Date(e.enviado_em ?? e.created_at), estado.fuso) },
          ]}
        />
      )}
    </section>
  );
}

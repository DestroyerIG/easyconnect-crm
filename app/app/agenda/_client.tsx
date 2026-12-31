"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { EntradaDaAgenda } from "@/components/agenda/EntradaDaAgenda";
import { dataEHora } from "@/components/agenda/hora";
import { EnderecoDaMarcacao } from "@/components/agenda/EnderecoDaMarcacao";
import { VinculoDaMarcacao } from "@/components/agenda/VinculoDaMarcacao";
import { QuemConduz } from "@/components/agenda/QuemConduz";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import { useT } from "@/hooks/i18n/useT";

import { addDays, addMonths, format, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import * as React from "react";

import { AvisoDaConexaoGoogle } from "./_components/AvisoDaConexaoGoogle";
import { CAMPO, Campo, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { CabecalhoDaAgenda, type JanelaDaAgenda } from "./_components/CabecalhoDaAgenda";
import { JanelasDaAgenda } from "./_components/JanelasDaAgenda";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";

import { AgendaInterativa } from "@/components/agenda/AgendaInterativa";
import { PainelDoDia } from "@/components/agenda/PainelDoDia";
import type { MudancaDoHorario } from "@/lib/agenda/mudancas-do-historico";
import { HistoricoDaAgenda } from "@/components/agenda/HistoricoDaAgenda";
import type { Agendamento, HorarioLivre, VisaoDaAgenda } from "@/components/agenda/tipos";
import { EmptyAgenda } from "@/components/empty";
import { rotuloDoLocal } from "@/lib/agenda/locais";
import {
  MAXIMO_DE_CONVIDADOS_DA_EQUIPE,
  equipeParaSalvar,
  estaNaAgendaDe,
} from "@/lib/agenda/convidados-da-equipe";
import { duracaoEscolhidaValida } from "@/lib/agenda/duracao-escolhida";
import { erroComNomeDoResponsavel } from "@/lib/agenda/erro-de-responsavel";
import { ancoraAoFecharPainel } from "@/lib/agenda/ancora-depois-de-marcar";
import { ancoraLocalDoDia } from "@/lib/agenda/semana-semente";
import { dataDeParede, diaLocalISO, partesNoFuso } from "@/lib/agenda/fuso";
import { ApiError } from "@/lib/api/types";
import { janelaDoMesVisivel } from "@/lib/agenda/janela-do-mes-visivel";
import type { EscolhaDaCamada } from "@/lib/agenda/preferencia-da-camada";
import { definirCamadaDatasDosNegocios } from "@/app/actions/settings/definirCamadaDatasDosNegocios";
import { quadroDisponivel } from "@/lib/agenda/quadro-por-profissional";
import {
  diasDoRecorte,
  recorteDaGrade as recorteDaGradeDe,
  recorteDoHistorico,
} from "@/lib/agenda/recorte-da-grade";
import { resolverResponsavelDoPainel } from "@/lib/agenda/responsavel-do-painel";
import { useVinculoDaMarcacao } from "@/lib/agenda/vinculo-da-marcacao";
import { Button } from "@/components/ui/button";
import { PainelDeMarcacao } from "@/components/agenda/PainelDeMarcacao";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listaDeAntecedencias } from "@/lib/agenda/resumo-do-lembrete";
import { OrientacaoDaAgendaExterna } from "@/components/agenda/OrientacaoDaAgendaExterna";
import type { AgendaExterna } from "@/lib/agenda/agenda-externa";
import { useAgendamentos } from "@/hooks/agenda/useAgendamentos";
import { useFechamentosDaGrade } from "@/hooks/agenda/useFechamentosDaGrade";
import { useBloqueiosDaGrade } from "@/hooks/agenda/useBloqueiosDaGrade";
import { useHorariosLivres } from "@/hooks/agenda/useHorariosLivres";
import { useMarcarAgendamento } from "@/hooks/agenda/useMarcarAgendamento";
import {
  useCancelarAgendamento,
  useRegistrarDesfecho,
  useRemarcarAgendamento,
} from "@/hooks/agenda/useRemarcarAgendamento";
import { usePessoasDaAgenda } from "@/hooks/agenda/usePessoasDaAgenda";
import { CaretLeft, CaretRight } from "@/lib/ui/icons";
import type { FunilComDatas } from "@/lib/agenda/datas-dos-negocios";
import { cn } from "@/lib/utils";

const BOTAO_DE_PERIODO =
  "grid size-10 flex-none place-items-center rounded-[4px_14px_4px_14px] bg-accent-50 dark:bg-accent-soft text-cta-forte hover:bg-cta-leve max-md:size-11 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

const VISOES: Array<{ id: VisaoDaAgenda; rotulo: string }> = [
  { id: "semana", rotulo: "Semana" },
  { id: "dia", rotulo: "Dia" },
  { id: "mes", rotulo: "Mês" },
  // Uma coluna por pessoa, um dia por vez (#4186). Só com mais de uma pessoa.
  { id: "quadro", rotulo: "Por pessoa" },
];

/**
 * A tela da Agenda.
 *
 * ⚠️ SEM DADO NENHUM até a frente 1 (API + motor) integrar. A tela cai no
 * estado vazio de propósito, e a razão é de SEGURANÇA PERCEBIDA, não de
 * pureza:
 *
 * dado falso PLAUSÍVEL numa tela real de produto multi-tenant é
 * indistinguível de VAZAMENTO. "Ana Prado", "Marina Alves", "Visita ao imóvel"
 * são nomes brasileiros críveis nos nichos que este produto atende — e o
 * relato que chega de quem vê isso não é "tem dado de teste na tela", é
 * "estou vendo paciente de outra clínica na minha agenda". O time então queima
 * horas caçando um furo de RLS que não existe. Achado do QAVivo, decisão 18.
 *
 * Repare na inversão, porque ela é o ponto: os MESMOS nomes são ACERTO na
 * vitrine (`/vitrine-agenda`), onde tornam o desenho julgável, e o pior
 * formato possível aqui. Mesmo dado, valor oposto conforme onde está pendurado.
 *
 * E o vazio é mais VERDADEIRO: numa instalação nova a agenda está vazia mesmo.
 * De quebra exercita o estado vazio, que é onde mora a primeira impressão.
 *
 * `data-fonte` declara isso no DOM para ser verificável de fora — e
 * `tests/unit/telas-sem-dado-de-mentira.test.ts` impede que alguém religue os
 * imports sem querer.
 */
export function AgendaClient({
  tituloDaAgenda,
  fusoDaAgenda,
  fusoDeApresentacao,
  hojeNaOrganizacao,
  usuarioId,
  googleConfigurado,
  outlook,
  contaConectada,
  enderecoDeRetorno,
  faltaNoGoogle,
  linkDeConfiguracaoDoGoogle,
  tiposIniciais,
  agendamentosIniciais,
  podeMarcar,
  agendaExterna = null,
  podeAbrirFeegow = false,
  podeConfigurar = false,
  funisComDatas,
  escolhaDaCamada,
  diasDeAtendimento,
  modo = "agenda",
  mudancas,
}: {
  /** Dias da semana (0 = domingo) em que a empresa atende; a semana mostra só eles. */
  diasDeAtendimento?: number[];
  /**
   * "historico" é a página própria do Histórico (protótipo #/agenda/historico):
   * a mesma tela, com os mesmos painéis de remarcar e cancelar, mas sem a
   * grade e a coluna — só a lista do histórico e as turmas coletivas.
   */
  modo?: "agenda" | "historico";
  /** Só no Histórico: quem mudou cada horário por último, e de quando. */
  mudancas?: Record<string, MudancaDoHorario>;
  tituloDaAgenda?: string | null;
  /**
   * O fuso RESOLVIDO da organização (`fusoUtilizavel(activeOrg.timezone)`,
   * calculado em `page.tsx`). É a régua da grade: sem ele a agenda desenha
   * hora de parede no relógio do navegador (issue #1362).
   */
  fusoDaAgenda: string;
  fusoDeApresentacao: string | null;
  /**
   * A data de HOJE no fuso da ORGANIZAÇÃO, resolvida pelo servidor
   * (`yyyy-MM-dd`). É a mesma que gerou a semente de compromissos.
   */
  hojeNaOrganizacao: string;
  /** Id de quem está logado — a única fonte para o rótulo "Você". */
  usuarioId: string;
  googleConfigurado: boolean;
  outlook?: { configurado: boolean; conta: string | null; precisaReconectar: boolean };
  contaConectada?: string | null;
  enderecoDeRetorno?: string;
  faltaNoGoogle: string[];
  /** Preenchido só para quem administra a instalação — ver `page.tsx`. */
  linkDeConfiguracaoDoGoogle?: string;
  /** Tipos ativos, resolvidos no servidor: não há rota que os liste ainda. */
  tiposIniciais: Array<{
    id: string;
    nome: string;
    duracaoMin: number;
    donoId: string | null;
    /**
     * QUEM ATENDE ESTE TIPO (#5291) — ids de `calendar_service_professionals`,
     * servidos por `page.tsx` na primeira pintura.
     *
     * Opcional de propósito: tipo sem ninguém configurado chega com lista vazia
     * (ou sem a chave), e aí o Quadro desenha a organização inteira — que é o
     * comportamento de antes. Ler vazio como "ninguém atende" apagaria o quadro
     * de toda instalação anterior ao serviço.
     */
    profissionais?: string[];
    servicoColetivo?: boolean;
    /**
     * Qualquer serviço (`service_enabled`), individual ou coletivo. Nele a
     * duração é da agenda publicada, e a rota recusa `duration_minutes` com
     * `agenda_duracao_do_servico` — por isso a tela não oferece nem envia.
     */
    servico?: boolean;
    localKind: string | null;
    localDetalhes: string | null;
    /**
     * Os degraus do lembrete AO CLIENTE, em minutos, do mais cedo ao mais perto
     * (`degrausDoLembrete`). Vazio ou ausente = o tipo não avisa o cliente.
     */
    lembreteMin?: number[];
  }>;
  /** A semana corrente, resolvida no servidor: `GET /agendamentos` não existe. */
  agendamentosIniciais: Agendamento[];
  /**
   * Quem está logado pode MARCAR — o mesmo piso da rota (`requireRole("agent")`
   * em `app/api/v1/agenda/agendamentos/route.ts`).
   *
   * É a MESMA porta, com o MESMO piso, em todos os gestos de escrita desta tela:
   * o botão "Novo agendamento", o clique num bloco livre da grade, o encaixe
   * ("Outro horário") do painel e o "Marcar compromisso" que chega por
   * `?contato=`. Oferecer qualquer uma delas a quem só lê é oferecer um 403 —
   * com a recusa chegando DEPOIS do gesto, que é o defeito que este nome veio
   * fechar. Esconder aqui é cortesia: quem decide segue sendo a rota.
   */
  podeMarcar: boolean;
  agendaExterna?: AgendaExterna | null;
  podeAbrirFeegow?: boolean;
  /** Gerente ou acima: o menu leva aos Tipos de horário. */
  podeConfigurar?: boolean;
  /**
   * Os funis que declaram campo de data do negócio — a matéria-prima da camada
   * "Datas dos negócios" (#3221), resolvida no servidor.
   *
   * Opcional e não obrigatória de propósito: instalação que não usa campo de
   * data não tem o que oferecer, e a ausência da prop é o mesmo que a lista
   * vazia — a camada não aparece e a tela fica idêntica à de antes.
   */
  funisComDatas?: FunilComDatas[];
  /**
   * A escolha da camada "Datas dos negócios" que a pessoa deixou (#4436).
   *
   * Lida no servidor do `raw_user_meta_data` dela e já saneada contra
   * `funisComDatas` — funil arquivado e campo que sumiu chegam como padrão.
   * Ausente é o mesmo que "nunca escolheu": a camada desligada.
   */
  escolhaDaCamada?: EscolhaDaCamada;
}) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const router = useRouter();
  const pediuParaMarcar = useSearchParams().get("marcar") !== null;
  const [marcando, setMarcando] = React.useState(
    // "Colocar alguém", na tela de Turmas, chega aqui com a janela já pedida.
    () => podeMarcar && pediuParaMarcar,
  );
  // A volta do Outlook traz o resultado na URL, e quem o mostra é o cartão da conexão.
  const voltaDoOutlook = useSearchParams().get("outlook") !== null;
  const [janela, setJanela] = React.useState<JanelaDaAgenda | null>(voltaDoOutlook ? "conexoes" : null);
  // O compromisso criado NESTA abertura do painel. Serve para levar a grade até
  // ele quando o painel fechar por qualquer caminho — ver `ancoraAoFecharPainel`.
  const [marcadoEm, setMarcadoEm] = React.useState<string | null>(null);
  /** Depois de marcar, a janela mostra só o resumo, sem os campos. */
  const [mostrandoMarcado, setMostrandoMarcado] = React.useState(false);
  // QUEM SERÁ ATENDIDO. A regra inteira — e por que ela não é "limpar ao
  // fechar" — está em `lib/agenda/vinculo-da-marcacao.ts`. Em uma frase: o
  // painel abre com o vínculo que a ROTA carrega (`?contato=…&conversa=…`, o
  // link "Marcar compromisso" do Inbox), e o que a pessoa escolhe dentro dele
  // vive só enquanto ele está aberto.
  const {
    vinculo,
    registrarRota: registrarVinculoDaRota,
    reiniciar: reiniciarVinculo,
    escolher: escolherVinculo,
  } = useVinculoDaMarcacao();
  const contactId = vinculo.contact;
  const conversationId = vinculo.conversation;
  const onContext = React.useCallback(
    (contact: string, conversation: string) => {
      // Só abre sozinho quando a rota TROUXE um cliente: a chamada sem cliente
      // é a que avisa que a página deixou de ter contexto, e ela não é um
      // pedido para marcar nada.
      const trouxeCliente = registrarVinculoDaRota({ contact, conversation });
      // TERCEIRA PORTA da mesma escrita: o "Marcar compromisso" do Inbox chega
      // por aqui e abriria o painel. Para quem só lê, o vínculo até pode ser
      // registrado — é estado inerte, sem superfície — mas o painel NÃO abre:
      // abri-lo seria a mesma promessa que o botão e a grade fariam, com o 403
      // chegando no fim do gesto.
      if (podeMarcar && trouxeCliente) setMarcando(true);
    },
    [podeMarcar, registrarVinculoDaRota],
  );
  /**
   * OS CONVIDADOS DA EQUIPE (#4006).
   *
   * Ids de pessoas DESTA organização, além do responsável e do e-mail digitado.
   * É o que resolve o caso da issue: a SDR marca, o closer é o responsável, e o
   * gestor (ou um especialista) também precisa entrar — hoje ele não vê o
   * compromisso em lugar nenhum.
   *
   * A lista sai de `usePessoasDaAgenda`, a MESMA fonte da barra de pessoas: não
   * há uma segunda lista de "quem existe nesta organização" para divergir.
   *
   * Declaradas ANTES de `abrirMarcacao` porque ele zera as duas ao abrir um
   * painel novo: ler um `setState` declarado depois é erro de lint (e o valor
   * lido seria o da renderização anterior).
   */
  const [convidadosDaEquipe, setConvidadosDaEquipe] = React.useState<string[]>([]);
  /**
   * A EQUIPE QUE O COMPROMISSO JÁ TINHA quando o painel abriu (#4006).
   *
   * Só existe para o diff do PATCH: remarcar manda `starts_at` sempre, e se a
   * lista fosse junto por omissão o compromisso perderia a equipe inteira com
   * um 200 na resposta. `equipeParaSalvar` compara com esta foto e devolve
   * `undefined` quando ninguém foi mexido — e `[]` quando a pessoa tirou todo
   * mundo, que é edição legítima e tem de chegar ao banco.
   *
   * Na marcação nova nasce vazia: não há anterior com que comparar, e a lista
   * escolhida é a própria diferença.
   */
  const [equipeAoAbrir, setEquipeAoAbrir] = React.useState<string[]>([]);
  /** Responsáveis ADICIONAIS escolhidos na marcação nova (#3067). */
  const [responsaveis, setResponsaveis] = React.useState<string[]>([]);
  /** Abrir o painel do zero: o vínculo volta a ser o da rota, nunca o da vez anterior. */
  const abrirMarcacao = React.useCallback(() => {
    reiniciarVinculo();
    // A equipe também volta ao zero: sem isto, os convidados de um compromisso
    // remarcado antes continuariam marcados numa marcação NOVA — e seriam
    // convidados sem ninguém ter escolhido (#4006).
    setConvidadosDaEquipe([]);
    setEquipeAoAbrir([]);
    setResponsaveis([]);
    setMarcando(true);
  }, [reiniciarVinculo]);
  /**
   * GRAVAR A ESCOLHA DA CAMADA "DATAS DOS NEGÓCIOS" (#4436).
   *
   * `useCallback` sem dependências, e não uma função nova a cada render: a
   * camada grava num EFEITO que tem `aoEscolher` nas dependências, e uma função
   * nova a cada repintura da Agenda regravaria a mesma escolha em toda
   * navegação de semana.
   *
   * Falha de gravação NÃO interrompe a escolha na tela: a camada continua como
   * a pessoa a deixou nesta visita, e o próximo gesto grava de novo. Erro de
   * preferência não pode virar bloqueio de uso da Agenda.
   */
  const gravarEscolhaDaCamada = React.useCallback((escolha: EscolhaDaCamada) => {
    void definirCamadaDatasDosNegocios(escolha);
  }, []);
  // O horário que veio de um CLIQUE NA GRADE. Preenchido, o painel abre já em
  // "confirmando" naquele instante; vazio, ele abre pedindo o dia, como sempre.
  const [horarioEscolhido, setHorarioEscolhido] = React.useState<HorarioLivre | null>(null);
  // REMARCAR reusa o painel de marcação: escolher horário novo é o MESMO gesto
  // de escolher o primeiro, e uma segunda tela para a mesma pergunta seria duas
  // coisas para manter em sincronia. Quando `remarcandoId` está preenchido, a
  // confirmação vira PATCH em vez de POST.
  const [remarcandoId, setRemarcandoId] = React.useState<string | null>(null);
  // O TIPO DO COMPROMISSO REMARCADO (prova de tela do #4507). Remarcar é sobre
  // AQUELE compromisso: painel, horários, campo de duração e PATCH seguem o tipo
  // dele, não o que estiver selecionado na grade — com "Atendimento" na grade,
  // remarcar uma "Aula Coletiva" mandava `duration_minutes` e levava 422
  // `agenda_duracao_do_servico`. Só é lido com `remarcandoId` preenchido, e
  // `onRemarcar` grava os dois juntos, então não precisa ser limpo ao fechar.
  const [tipoDaRemarcacaoId, setTipoDaRemarcacaoId] = React.useState<string | null>(null);
  // CANCELAR pede motivo, e o motivo é obrigatório na rota. Não é burocracia: é
  // o que a equipe lê ao ver o horário vago.
  const [cancelandoId, setCancelandoId] = React.useState<string | null>(null);
  const [motivo, setMotivo] = React.useState("");
  // O CONVIDADO, opcional. O e-mail da ficha do cliente já vai no convite
  // do Google quando existe. Este campo é a outra pessoa (acompanhante).
  // Vazio = só o cliente (se tiver e-mail) ou só a agenda do atendente.
  const [emailConvidado, setEmailConvidado] = React.useState("");
  const alternarConvidadoDaEquipe = (id: string) =>
    setConvidadosDaEquipe((antes) =>
      antes.includes(id) ? antes.filter((x) => x !== id) : [...antes, id],
    );
  const emailConvidadoLimpo = emailConvidado.trim();
  // A MESMA pergunta que a rota faz, feita aqui só para não gastar um 422 com
  // uma letra faltando no domínio. A rota continua sendo a dona da recusa — esta
  // checagem é conveniência, não autoridade, e por isso é deliberadamente frouxa
  // (o e-mail de verdade se prova entregando, não com regex).
  const emailConvidadoInvalido =
    emailConvidadoLimpo.length > 0 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailConvidadoLimpo);
  // `null` = ainda não mexeu: o campo mostra o local do TIPO. String (mesmo
  // vazia) = a pessoa editou, e o tipo novo não pode devolver o que ela apagou.
  const [enderecoEditado, setEnderecoEditado] = React.useState<string | null>(null);
  const [observacao, setObservacao] = React.useState("");
  /**
   * O TÍTULO LIVRE DO COMPROMISSO (#3766) — a agenda também serve para
   * atendimento externo, e "OS 1234" ou "Atendimento fulano" é o que quem olha
   * a grade precisa ler.
   *
   * ⚠️ A COLUNA JÁ EXISTIA (`calendar_appointments.title`), e a rota já a
   * aceitava: o que faltava era o CAMPO. Vazio manda `undefined`, e aí a
   * decisão de hoje continua valendo — `title: input.title ?? tipo.name`, num
   * lugar só (`app/api/v1/agenda/agendamentos/_handler.ts:508`). É de propósito
   * que a tela NÃO repita o nome do tipo: duas cópias da mesma regra divergem
   * na primeira vez que alguém mudar uma delas.
   */
  const [tituloLivre, setTituloLivre] = React.useState("");
  const marcar = useMarcarAgendamento();
  const remarcar = useRemarcarAgendamento();
  const cancelar = useCancelarAgendamento();
  const desfecho = useRegistrarDesfecho();
  // ⚠️ ERA `tiposIniciais[0] ?? null` — uma constante, sem seletor em lugar
  // nenhum. `page.tsx` ordena os tipos por NOME, então a tela marcava sempre o
  // primeiro em ordem alfabética e não havia como marcar outro: numa org com
  // "Atendimento", "Consulta", "Reunião", só "Atendimento" era alcançável pela
  // tela. As categorias existiam no banco, no seed e na API — e a tela oferecia
  // uma. Achado escrevendo a spec de marcar, não lendo o código.
  // ⚠️ E O TIPO ESCOLHIDO ERA SÓ ESTADO DO REACT — o outro lado do mesmo achado.
  // A escolha na grade ia para um `useState` sem URL, sem armazenamento e sem
  // leitor de query nenhuma: no F5 ela morria e a grade voltava ao primeiro tipo
  // em ordem alfabética (#1657). Quem estava olhando "Avaliação" recarregava e
  // via "Atendimento" — e, sem jornada publicada para o primeiro, a tela inteira
  // dizia "a jornada de atendimento ainda não foi publicada". Evidência na
  // issue: as runs 36061761510 e 36164033754, que acharam o defeito pelo aviso
  // nascendo entre duas leituras de bounding box no e2e do arraste (#1656).
  //
  // O tipo passa a viver na URL (`?tipo=`), no mesmo formato do `?id=` da Inbox
  // (#1629). LER no inicializador, e não num efeito: o servidor pinta a página
  // com a MESMA query que o cliente lê, então primeira pintura e recarregamento
  // concordam — sem um piscar voltando ao primeiro tipo. `?tipo=` de um tipo já
  // desativado cai no `?? tiposIniciais[0]` da linha seguinte, que é o
  // comportamento de sempre para quem não escolheu nada.
  const busca = useSearchParams();
  const caminho = usePathname();
  const [tipoId, setTipoId] = React.useState<string | null>(
    () => busca.get("tipo") ?? tiposIniciais[0]?.id ?? null,
  );
  const tipoSelecionado = tiposIniciais.find((t) => t.id === tipoId) ?? tiposIniciais[0] ?? null;
  // ponytail: tipo inativo (fora de `tiposIniciais`) cai no selecionado, como antes.
  const tipo =
    (remarcandoId ? tiposIniciais.find((t) => t.id === tipoDaRemarcacaoId) : undefined) ??
    tipoSelecionado;
  /**
   * SERVIÇO EXIGE CLIENTE — e a tela precisava dizer isso (#5661).
   *
   * `fn_calendar_service_book` recusa com `service_contact_not_found` quando o
   * corpo chega sem contato (`baseline.sql`, `if contact is null …`). Num tipo
   * comum isso não existe: "Compromisso pessoal, sem cliente" é estado legítimo.
   *
   * No serviço, a tela abria o campo vazio, aceitava o horário e só descobria a
   * recusa no Confirmar — com a frase genérica. Medido no fio: quem DIGITOU um
   * nome sem clicar em "Criar" via o nome no campo, sem contato nenhum
   * selecionado, e a reserva falhava sem explicar.
   *
   * A recusa local NÃO substitui a do banco (que continua sendo a autoridade):
   * ela evita o caminho em que a pessoa escolhe o horário para ouvir "faltou o
   * cliente". Remarcar fica de fora: ali o contato já é do compromisso, e o
   * PATCH não passa pelo `book`.
   */
  const servicoSemCliente = Boolean(tipo?.servico) && !remarcandoId && !contactId;
  /**
   * "MARCAR E AVISAR" SÓ QUANDO AVISA DE VERDADE (fidelidade 22/12). O protótipo
   * diz "O cliente recebe a confirmação e um lembrete no dia anterior." e o botão
   * "Marcar e avisar". No app, o que chega ao cliente depois de marcar é o
   * LEMBRETE do tipo (`reminder_*`), e só quando há cliente vinculado — não há
   * envio de confirmação ao marcar. Então a frase diz o que o tipo faz, com a
   * antecedência configurada, e some quando nada sai.
   */
  const degrausQueAvisam = !remarcandoId && contactId ? (tipo?.lembreteMin ?? []) : [];
  const fraseDoAviso =
    degrausQueAvisam.length > 0
      ? `${degrausQueAvisam.length > 1 ? t("O cliente recebe lembretes") : t("O cliente recebe um lembrete")} ${listaDeAntecedencias(degrausQueAvisam, t)} ${t("antes do horário.")}`
      : null;
  const fraseServicoSemCliente = t(
    "Este é um serviço: a reserva precisa de um cliente salvo. Escolha na lista ou crie o contato — um nome digitado e não salvo não conta.",
  );
  /**
   * ESCOLHER O TIPO GRAVA NA URL — a outra metade do `useState` acima.
   *
   * `window.history.replaceState` e não `router.replace`, pela razão medida na
   * Inbox (#1629): a History API troca a query SEM pedir um novo Server
   * Component a cada clique — e esta rota tem cinco consultas de servidor atrás
   * dela (`page.tsx`), que rodariam a cada troca de tipo. `replace` e não
   * `push`: trocar de tipo não é uma navegação nova, e com `push` o "voltar"
   * do navegador acumularia um passo por clique.
   */
  const escolherTipo = React.useCallback(
    (id: string) => {
      setTipoId(id);
      const parametros = new URLSearchParams(busca.toString());
      if (id) parametros.set("tipo", id);
      else parametros.delete("tipo");
      const query = parametros.toString();
      window.history.replaceState(null, "", query ? `${caminho}?${query}` : caminho);
    },
    [busca, caminho],
  );
  const endereco = enderecoEditado ?? tipo?.localDetalhes ?? "";
  const [visaoEscolhida, setVisao] = React.useState<VisaoDaAgenda>("semana");
  // O desenho do celular (protótipo `mobile-novo`) só monta em tela estreita;
  // no servidor e no jsdom vale o do computador, que não muda.
  const celular = useTelaDeCelular();
  const [isolada, setIsolada] = React.useState<string | null>(null);
  /**
   * QUEM ATENDE a marcação aberta por um clique no QUADRO (#4186).
   *
   * No quadro, a linha clicada diz o profissional — e ele nem sempre é o
   * isolado no filtro (com "Todos", ninguém está isolado). Sem isto o painel
   * abria com o dono do tipo, oferecia a jornada dele e gravava na agenda dele:
   * o mesmo defeito que o #4219 fechou para o filtro, reaberto pelo quadro.
   * Vale só para a marcação aberta pelo quadro; qualquer outra porta o zera.
   */
  const [profissionalDoClique, setProfissionalDoClique] = React.useState<string | null>(null);
  const donoDaMarcacao = profissionalDoClique ?? isolada;
  // Fechou o painel, o profissional do clique morre junto: a próxima marcação
  // (pelo botão, pela grade, pela conversa) volta a seguir o filtro.
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- zerar ao fechar É o ponto: o painel fecha por vários caminhos e todos precisam esquecer a linha clicada.
    if (!marcando) setProfissionalDoClique(null);
  }, [marcando]);
  /**
   * A ÂNCORA NASCE DO RELÓGIO DA ORGANIZAÇÃO, não do navegador.
   *
   * Era `useState(() => new Date())`. O servidor desenha a semana no fuso da
   * organização (decisão do dono em #1350) e o cliente recalculava no fuso do
   * NAVEGADOR: das 21h de sábado à meia-noite em São Paulo, com servidor em UTC,
   * os dois discordavam e a tela piscava a semana seguinte — e, para quem abre o
   * CRM fora do fuso da empresa, discordava sempre.
   *
   * O que atravessa a fronteira é a DATA (`hojeNaOrganizacao`), nunca o
   * instante: `domingo 00:00` em São Paulo é `sábado 22:00` em UTC-5, e
   * `startOfWeek` sobre esse instante, em hora local, cairia na semana anterior.
   * `ancoraLocalDoDia` transforma a data numa `Date` local ao meio-dia — a doze
   * horas de qualquer borda de horário de verão.
   */
  const [ancora, setAncora] = React.useState(() => ancoraLocalDoDia(hojeNaOrganizacao));

  // AS PESSOAS SÃO REAIS, e vêm da lista MÍNIMA da agenda — `/api/v1/agenda/pessoas`
  // (`ROTA_DA_LISTA_DE_PESSOAS`, `lib/agenda/lista-de-pessoas.ts`), papel mínimo
  // `agent` e só id/nome. Com a trilha de cor derivada do `user_id`.
  //
  // ⚠️ ESTA LINHA DIZIA `/api/v1/team`, E A FRASE MENTIA. Ela descrevia o estado
  // de antes do item 1 da issue 896, quando a agenda pedia a equipe à rota de
  // administração — que é `manager+` e devolve e-mail e último acesso — e o
  // Atendente levava 403 só por abrir a tela (virava aviso de falta de
  // permissão sobre uma grade que continuava lá). A rota mínima consertou isso;
  // a prosa ficou. Medido nesta rodada:
  //   grep -rn "api/v1/team" app/app/agenda/ | grep -v "\(//\|\*\)"  → vazio
  // É por isso que a frase foi reescrita em vez de apagada: quem lê o código
  // para entender o 403 do Atendente precisa saber que ele JÁ não existe, e um
  // comentário que afirma o contrário é o defeito de novo.
  const { data: pessoas = [] } = usePessoasDaAgenda();

  /**
   * O QUADRO, COM TIPO ESCOLHIDO, SÓ DESENHA QUEM ATENDE AQUELE TIPO (#5291).
   *
   * `pessoas` é a lista da ORGANIZAÇÃO inteira — `/api/v1/agenda/pessoas` é o
   * piso `agent`, e numa empresa com vendas e pós-venda no mesmo CNPJ ela traz
   * vendedor, gerente e administrador. Desenhar todos no Quadro da oficina é o
   * defeito que a issue relata: quem não tem agenda de serviço ocupava linha.
   *
   * A regra: o tipo escolhido em "Horários livres de" diz quem está habilitado
   * (`calendar_service_professionals`). Lista VAZIA não restringe — organização
   * anterior ao serviço não tem linha naquela tabela e continua vendo o quadro
   * de sempre. Só o Quadro usa esta lista; a grade de Dia/Semana/Mês continua
   * com as colunas de todo mundo, e o filtro de pessoas (`isolada`) continua
   * mandando por cima dela.
   */
  const habilitadosNoTipo = React.useMemo(() => {
    const ids = tipoSelecionado?.profissionais ?? [];
    return ids.length > 0 ? new Set(ids) : null;
  }, [tipoSelecionado]);
  const pessoasDoQuadro = React.useMemo(
    () => (habilitadosNoTipo ? pessoas.filter((p) => habilitadosNoTipo.has(p.id)) : pessoas),
    [pessoas, habilitadosNoTipo],
  );

  // O QUADRO SÓ APARECE COM DOIS OU MAIS PROFISSIONAIS COM AGENDA (doc 307). A
  // conta sai da MESMA lista do filtro de pessoas — e, com um tipo escolhido,
  // da lista FILTRADA por ele: um consultor só habilitado no tipo faria do
  // quadro a visão Dia deitada, que é o que o doc 307 recusa. Se a escolha
  // "quadro" ficar órfã — a equipe encolheu com a tela aberta, o tipo mudou, ou
  // a lista ainda não chegou —, a tela mostra a visão padrão em vez de um
  // quadro de uma linha só. A escolha não é apagada: quando a lista volta a ter
  // dois, o quadro volta sozinho.
  const temQuadro = quadroDisponivel(pessoasDoQuadro.length);
  const visao: VisaoDaAgenda =
    visaoEscolhida === "quadro" && !temQuadro ? "semana" : visaoEscolhida;

  // A JANELA ACOMPANHA O MÊS QUE O PAINEL MOSTRA.
  //
  // ⚠️ Isto era `hoje + 30 dias`, fixo na abertura. O mês visível era estado
  // LOCAL do painel, a consulta não ia junto, e "Próximo mês" desligava assim
  // que acabavam os dias já pedidos — daqui a dois meses o calendário parava
  // e a ocupação do Google acusava período sem cobertura, mesmo com a janela
  // de agendamento do tipo (60 dias por padrão, até 365) ainda valendo.
  //
  // A estabilidade continua: a chave do React Query só muda quando o mês, o
  // tipo ou a abertura mudam — nunca a cada render. `new Date()` aqui corre
  // uma vez por essas mudanças, não no corpo.
  /**
   * A DURAÇÃO ESCOLHIDA NA MARCAÇÃO (issue #3709) — `null` = a do serviço.
   *
   * Vive AQUI, e não no painel, porque é ela que entra na chave da consulta de
   * horários: quem oferece os slots é a rota. O painel é quem a escolhe e a
   * anuncia (`onDuracaoMudar`), inclusive ao abrir — é assim que os dois lados
   * nunca discordam sobre "para quanto tempo" a lista foi calculada.
   */
  const [duracaoEscolhida, setDuracaoEscolhida] = React.useState<number | null>(null);
  // Trocar o serviço volta ao padrão DELE: a duração escolhida era do outro, e
  // não deve nem por um render viajar na consulta do serviço novo.
  React.useEffect(() => {
    setDuracaoEscolhida(null);
  }, [tipoId]);
  // Mesmo relógio da grade: o mini-calendário abre no mês da ORGANIZAÇÃO.
  const [mesDoPainel, setMesDoPainel] = React.useState(() =>
    startOfMonth(ancoraLocalDoDia(hojeNaOrganizacao)),
  );
  const onMesVisivel = React.useCallback((mes: Date) => {
    const proximo = startOfMonth(mes);
    setMesDoPainel((atual) => (atual.getTime() === proximo.getTime() ? atual : proximo));
  }, []);
  // Reabrir o painel ou trocar o tipo pede `agora` novo. O relógio não entra
  // na chave do React Query por milissegundo — só quando estes mudam.
  const agoraDaAbertura = React.useMemo(
    () => new Date(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `new Date()` é o ponto: o valor só pode mudar quando a abertura ou o tipo mudam.
    [marcando, tipo?.id],
  );
  const janelaDeBusca = React.useMemo(() => {
    const { de, ate } = janelaDoMesVisivel(mesDoPainel, agoraDaAbertura);
    return { de: de.toISOString(), ate: ate.toISOString() };
  }, [mesDoPainel, agoraDaAbertura]);

  // A consulta de horários mora MAIS ABAIXO (#3709): ela precisa da duração do
  // compromisso que está sendo remarcado, que só existe depois da lista de
  // agendamentos. Movê-la para lá é o que permite a lista e o PATCH concordarem.

  // OS AGENDAMENTOS SÃO REAIS, e agora TAMBÉM se atualizam sem recarregar.
  //
  // ⚠️ O comentário que estava aqui dizia que `GET /api/v1/agenda/agendamentos`
  // "ainda não existe (a rota tem POST, PATCH e DELETE)". Era verdade quando foi
  // escrito e VENCEU: `grep -n "^export async function" app/api/v1/agenda/agendamentos/route.ts`
  // devolve GET:95. A prosa descrevia um estado, o estado mudou, e a frase ficou
  // — junto com o `useAgendamentos`, que existia inteiro e não era montado por
  // ninguém (1 ocorrência no repo: a própria definição).
  //
  // A prop do RSC segue sendo a PRIMEIRA pintura (sem piscar, sem spinner) e o
  // hook assume dali: `useMarcarAgendamento` já invalida `["agenda"]`, então
  // marcar pela tela repinta a grade sozinho.
  // O recorte acompanha o que a grade DESENHA — mesma visão, mesma âncora.
  // Instante ISO, nunca o filtro `dia`: o cabeçalho do hook mede por que
  // (`dia=` corta em UTC e some com o compromisso das 22h no fuso de São Paulo).
  // A conta mora em `lib/agenda/recorte-da-grade.ts`, junto com a do desenho:
  // a visão Mês desenha seis semanas, e buscar só o mês deixava vazios os dias
  // do mês vizinho que ela mostra.
  //
  // Na página do Histórico não há grade nem navegação de semana: a busca é a
  // do `recorteDoHistorico` (desta semana até oito semanas à frente), senão a lista só
  // enxergava a semana corrente e Remarcar/Cancelar não alcançavam o resto.
  const recorteDaGrade = React.useMemo(() => {
    const { de, ate } =
      modo === "historico"
        ? recorteDoHistorico(ancoraLocalDoDia(hojeNaOrganizacao))
        : recorteDaGradeDe(visao, ancora);
    return { de: de.toISOString(), ate: ate.toISOString() };
  }, [modo, hojeNaOrganizacao, visao, ancora]);

  // A JANELA DA CAMADA "Datas dos negócios" (#3221): os dias que a grade
  // desenha, na mesma leitura das colunas dela. A âncora já é o dia da
  // organização; converter de novo deslocaria um dia para quem abre a Agenda de
  // outro fuso.
  const janelaDaCamada = React.useMemo(() => diasDoRecorte(visao, ancora), [visao, ancora]);

  // A janela que o SERVIDOR pintou. Sem esta comparação, navegar para outra
  // semana mostraria os compromissos DESTA por um instante — o fallback estaria
  // respondendo a uma pergunta que ninguém fez. Cair para lista vazia é pior de
  // aparência e melhor de verdade: a grade fica vazia por um piscar, em vez de
  // mostrar compromisso no dia errado.
  // ⚠️ `useState` com inicializador, e NÃO `useRef(...).current`.
  //
  // A intenção é a mesma — congelar a janela da primeira pintura —, mas ler
  // `.current` durante o render é violação de regra do React, e o `pnpm lint`
  // reprova com "Cannot access refs during render". Foi o CI que me disse: eu
  // tinha rodado typecheck e vitest e NÃO tinha rodado lint. O `verify` cai nos
  // três, e eu só olhei dois.
  //
  // `useState(() => x)[0]` faz o mesmo congelamento sem tocar em ref no render.
  const [recorteDoServidor] = React.useState(() => recorteDaGrade);
  const naJanelaDoServidor =
    recorteDaGrade.de === recorteDoServidor.de && recorteDaGrade.ate === recorteDoServidor.ate;

  const { data: agendamentosVivos } = useAgendamentos(recorteDaGrade);
  const todos: Agendamento[] =
    agendamentosVivos ?? (naJanelaDoServidor ? agendamentosIniciais : []);

  const agendamentos = React.useMemo(
    () => (isolada === null ? todos : todos.filter((a) => estaNaAgendaDe(a, isolada))),
    [isolada, todos],
  );

  // No Histórico, "Quem mudou" vem do servidor: quando um horário muda aqui, ele é lido de novo.
  const revisoes = modo === "historico" ? agendamentos.map((a) => `${a.id}:${a.revision}`).join() : "";
  const revisoesLidas = React.useRef(revisoes);
  React.useEffect(() => {
    if (revisoesLidas.current === revisoes) return;
    revisoesLidas.current = revisoes;
    router.refresh();
  }, [revisoes, router]);

  /**
   * A DURAÇÃO DO COMPROMISSO QUE ESTÁ SENDO REMARCADO (#3709).
   *
   * Remarcar move o bloco e PRESERVA o comprimento (`_handler.ts` passou a ler
   * `ends_at - starts_at`). A lista ao lado tem de ser calculada para o MESMO
   * comprimento, senão ela oferece um horário que o PATCH recusa: um atendimento
   * de 90 minutos num serviço de 30 veria slots de 30 e levaria 422 em cima do
   * primeiro clique. `null` = não sei (linha sem fim, fora da faixa), e aí vale
   * o padrão do serviço, como antes.
   */
  const duracaoDoCompromisso = React.useMemo(() => {
    if (!remarcandoId) return null;
    const alvo = agendamentos.find((a) => a.id === remarcandoId);
    if (!alvo) return null;
    const minutos = Math.round(
      (new Date(alvo.termina).getTime() - new Date(alvo.comeca).getTime()) / 60_000,
    );
    return duracaoEscolhidaValida(minutos) ? minutos : null;
  }, [remarcandoId, agendamentos]);

  // Os horários vêm da rota real — a mesma que a IA usa, então tela e agente
  // oferecem exatamente os mesmos horários. Só consulta quando o painel abre.
  // `isError` junto, e não só `data`: sem ele a tela MENTE por default. O
  // `publicouHorarios={horarios?.publicou_horarios ?? true}` abaixo transforma
  // "a consulta falhou" em "publicou, só não tem vaga" — dias travados e aviso
  // nenhum, que é exatamente o que uma instalação fresca produz (a rota devolve
  // 422 porque ninguém está em `attendant_availability`).
  const { data: disponibilidade, isError: horariosFalharam } = useHorariosLivres(
    !agendaExterna && marcando && tipo
      ? {
          event_type_id: tipo.id,
          // O PROFISSIONAL ISOLADO MANDA NA CONSULTA (#4186). Sem isto, isolar a
          // Ana mostrava os blocos dela e oferecia os horários da jornada do dono
          // do tipo — e o POST, que também passa a levar o dono, seria recusado
          // pelo motor por um horário que ele nunca ofereceu.
          owner_user_id: donoDaMarcacao ?? undefined,
          de: janelaDeBusca.de,
          ate: janelaDeBusca.ate,
          // A DURAÇÃO ENTRA NA CONSULTA (#3709): quem decide o que está livre é
          // o motor, no servidor, e ele precisa saber quanto tempo cada slot
          // exige. É SEMPRE a duração escolhida no painel, marcando ou
          // remarcando (#4450): ao remarcar, o painel já a anuncia com o
          // comprimento do bloco como padrão, e quem digita outro número tem de
          // ver a lista recalculada para ELE — é esse número que o PATCH leva.
          // Sem isso a lista e a escrita discordariam sobre o mesmo horário.
          duracao_minutos: tipo.servico
            ? undefined
            : (duracaoEscolhida ?? duracaoDoCompromisso ?? tipo.duracaoMin),
        }
      : null,
  );
  const horarios = disponibilidade && "slots" in disponibilidade ? disponibilidade : undefined;
  const agendaExternaDoPainel =
    agendaExterna ??
    (disponibilidade && "agendaExterna" in disponibilidade ? disponibilidade.agendaExterna : null);

  const horariosPorDia = React.useMemo(() => {
    const mapa: Record<string, Array<{ instante: string; rotulo: string }>> = {};
    for (const s of horarios?.slots ?? []) {
      const d = new Date(s.inicio);
      // A CHAVE E O RÓTULO SAEM DO FUSO DA ORGANIZAÇÃO: o slot das 09:00 da
      // clínica é daquele dia e daquela hora PARA ELA, não para quem está
      // olhando (issue #1362). O lookup em `PainelDeMarcacao` continua batendo,
      // porque ele indexa pela data de calendário da mesma âncora.
      const chave = diaLocalISO(d, fusoDaAgenda);
      const p = partesNoFuso(d, fusoDaAgenda);
      const dois = (n: number) => String(n).padStart(2, "0");
      (mapa[chave] ??= []).push({
        instante: s.inicio,
        rotulo: `${dois(p.hora)}:${dois(p.minuto)}`,
      });
    }
    return mapa;
  }, [horarios, fusoDaAgenda]);

  // A GRADE não mostra cancelado — ele fica só na aba "Cancelados" do
  // histórico, que lê `agendamentos` (cheio) e o separa sozinha em `separar()`.
  // Mesma fonte, dois recortes: a grade responde "o que está de pé", o
  // histórico responde "o que aconteceu", cancelado incluso.
  //
  // A grade também precisa saber de quem a duração é a do SERVIÇO (#4450): a
  // borda de baixo do card não aparece ali, porque a rota recusa
  // `duration_minutes` com `agenda_duracao_do_servico`. A lista de tipos desta
  // tela já diz quais são serviço; a vaga de ocorrência vem marcada da rota.
  const tiposDeServico = React.useMemo(
    () => new Set(tiposIniciais.filter((t) => t.servico).map((t) => t.id)),
    [tiposIniciais],
  );
  // O que ocupa, SEM o filtro de profissional: com o Bruno isolado, a borda de
  // um card em que ele é convidado confere a agenda da RESPONSÁVEL (#4450).
  const ocupacaoDaGrade = React.useMemo(
    () =>
      (agendamentosVivos ?? (naJanelaDoServidor ? agendamentosIniciais : [])).filter(
        (a) => a.situacao !== "cancelled",
      ),
    [agendamentosVivos, naJanelaDoServidor, agendamentosIniciais],
  );
  const agendamentosDaGrade = React.useMemo(
    () =>
      agendamentos
        .filter((a) => a.situacao !== "cancelled")
        .map((a) =>
          a.tipoId && tiposDeServico.has(a.tipoId) && !a.duracaoFixa
            ? { ...a, duracaoFixa: true }
            : a,
        ),
    [agendamentos, tiposDeServico],
  );

  // As faixas FECHADAS em "Dias fora da rotina" — e pela MESMA pessoa isolada que
  // os agendamentos: isolar a Ana e ver o fechamento do Bruno faria a grade dela
  // parecer fechada sem estar.
  const { data: fechamentosVivos } = useFechamentosDaGrade(recorteDaGrade, fusoDaAgenda);
  const fechamentosDaGrade = React.useMemo(
    () => (fechamentosVivos ?? []).filter((f) => isolada === null || f.responsavelId === isolada),
    [fechamentosVivos, isolada],
  );

  // O que trava um SERVIÇO sem travar a pessoa (#5852): bloqueio de serviço,
  // bloqueio de recurso (aparelho locado) e o ocupado das "Agendas que bloqueiam
  // este serviço". A leitura é a do MOTOR (`fn_agenda_bloqueios_do_servico`), e
  // ela NÃO passa pelo filtro de profissional: não tem dono, e o laser fora do ar
  // continua fora do ar para quem quer que esteja isolado na grade. Filtrar por
  // pessoa aqui esconderia justamente o que a issue pediu para mostrar.
  const { data: bloqueiosVivos } = useBloqueiosDaGrade(recorteDaGrade);

  /**
   * O que é ACIONÁVEL — o que a lista "Próximos" pode oferecer botão para fazer.
   *
   * Ocupação vinda do Google fica de fora: ela é bloco de terceiro, o id é de
   * `calendar_external_events`, e as rotas de remarcar/cancelar procuram em
   * `calendar_appointments`. Ver o comentário longo no `HistoricoDaAgenda`
   * abaixo, com o 404 medido.
   *
   * A GRADE recebe `agendamentosDaGrade` (tudo menos cancelado) — é lá que a ocupação
   * precisa aparecer, e é lá que ela já é desenhada inerte.
   */
  const agendamentosAcionaveis = React.useMemo(
    () => agendamentos.filter((a) => a.origem !== "google_sync"),
    [agendamentos],
  );

  const mudarPeriodo = (sentido: 1 | -1) =>
    setAncora((d) => (visao === "mes" ? addMonths(startOfMonth(d), sentido) : addDays(d, sentido * (visao === "semana" ? 7 : 1))));
  // O PADRÃO de formato também muda de idioma, não só o locale: em português
  // "d 'de' MMMM" tem a preposição escrita à mão dentro do padrão, e em
  // espanhol ela também é "de" — mas quem garante isso é a chave no dicionário,
  // não a coincidência. Passando o padrão por `t()`, um idioma que ordene a
  // data de outro jeito não precisa de código novo aqui.
  const periodo =
    visao === "mes"
      ? format(ancora, t("MMMM 'de' yyyy"), { locale: localeDaData })
      : visao === "semana"
        ? `${format(startOfWeek(ancora, { weekStartsOn: 0 }), t("d 'de' MMM"), { locale: localeDaData })} ${t("a")} ${format(addDays(startOfWeek(ancora, { weekStartsOn: 0 }), 6), t("d 'de' MMM"), { locale: localeDaData })}`
        : format(ancora, t("EEEE, d 'de' MMMM"), { locale: localeDaData });

  function abrirRemarcacao(id: string) {
    // A equipe que o compromisso JÁ tem entra no seletor: editar é ver o
    // que está lá, não uma tela em branco que desconvidaria todo mundo no
    // primeiro salvamento (#4006). A foto fica guardada para o diff.
    const alvo = agendamentos.find((a) => a.id === id);
    const equipe = alvo?.convidadosDaEquipe ?? [];
    setEquipeAoAbrir(equipe);
    setConvidadosDaEquipe(equipe);
    setTipoDaRemarcacaoId(alvo?.tipoId ?? null);
    setRemarcandoId(id);
    setMarcando(true);
  }

  // Abrir um compromisso — pelo card da grade ou pelo cartão "Hoje" da coluna.
  // Tocar num card abre o detalhe pelo MESMO parâmetro que `EntradaDaAgenda` lê.
  function abrirCompromisso(id: string) {
    const parametros = new URLSearchParams();
    if (tipoSelecionado) parametros.set("tipo", tipoSelecionado.id);
    parametros.set("compromisso", id);
    router.push(`/app/agenda?${parametros.toString()}`);
  }

  // O ponto embaixo do dia no minicalendário: só os compromissos que a tela já
  // carregou para a janela visível, no fuso da agenda.
  const diasComCompromisso = new Set(
    agendamentosDaGrade
      .filter((a) => a.origem !== "google_sync")
      .map((a) => diaLocalISO(new Date(a.comeca), fusoDaAgenda)),
  );

  // Fechar sem confirmar volta ao modo normal, senão o próximo "Marcar horário"
  // mudaria o compromisso anterior em silêncio.
  function fecharMarcacao() {
    setMarcando(false);
    setMostrandoMarcado(false);
    setRemarcandoId(null);
    setHorarioEscolhido(null);
    // Pelo mesmo motivo das duas linhas acima: um convidado digitado e
    // não usado reapareceria na PRÓXIMA marcação, que é de outro
    // cliente — convite para a pessoa errada, sem ninguém ter pedido.
    setEmailConvidado("");
    setEnderecoEditado(null);
    setObservacao("");
    // O título livre digitado e não usado é o mesmo caso do convidado:
    // reapareceria na marcação seguinte, que é de OUTRO atendimento —
    // e um título que não corresponde ao compromisso é pior que um
    // genérico, porque parece de propósito.
    setTituloLivre("");
    // E o próprio cliente, que é o pior dos quatro a sobrar: medido numa
    // instalação real em 2026-09-12, "Novo agendamento" abriu com um
    // contato JÁ selecionado, herdado de uma abertura anterior feita a
    // partir da conversa dele (`onContext` preenche os dois). Quem não
    // reparasse marcaria o compromisso no nome de outra pessoa — e o
    // campo parece preenchido de propósito, então não há o que estranhar.
    //
    // ⚠️ MAS NÃO É `setContactId("")`, e o `e2e` mediu a diferença:
    // limpar no fechamento apaga também o contexto que a CONVERSA
    // acabou de dar — `agenda-google-meet.spec.ts:196` e
    // `agenda-presenca-recuperacao.spec.ts:312` reprovaram com
    // `contact_id: null`, porque as duas fecham o painel só para
    // navegar a grade até a semana certa, como uma pessoa faz.
    //
    // `reiniciarVinculo()` devolve o vínculo da ROTA: vazio quando a
    // pessoa está na Agenda sem contexto (o defeito relatado), e o
    // cliente da conversa quando ela chegou pelo link do Inbox.
    reiniciarVinculo();
    // ⛔ E LEVAR A GRADE ATÉ O QUE ACABOU DE NASCER.
    //
    // "Ver na agenda" já fazia isto; fechar no X, clicar fora ou apertar
    // Esc, não — e a grade ficava na semana em que estava, sem o
    // compromisso recém-criado, que quase sempre é de outra semana.
    // ⚠️ O relato que puxou isto NÃO se confirmou (ver o módulo). O que
    // sustenta é a simetria com o caso do botão, esse sim relatado.
    const destino = ancoraAoFecharPainel(marcadoEm, startOfDay);
    if (destino) setAncora(destino);
    setMarcadoEm(null);
  }
  const cancelado = cancelandoId ? todos.find((a) => a.id === cancelandoId) : undefined;
  const quemPodeAtender = tipo?.profissionais?.length
    ? pessoas.filter((p) => tipo.profissionais?.includes(p.id))
    : pessoas;
  const remarcado = remarcandoId ? todos.find((a) => a.id === remarcandoId) : undefined;
  const nomeDoRemarcado = remarcado?.quemSeraAtendido ?? null;
  const horarioDoRemarcado = remarcado
    ? dataEHora(dataDeParede(new Date(remarcado.comeca), fusoDaAgenda), t, localeDaData)
    : null;

  return (
    <div
      data-testid="tela-agenda"
      data-fonte={agendamentosIniciais.length > 0 ? "api" : "api-sem-dado"}
      data-fuso={fusoDeApresentacao ?? "organizacao"}
      className="flex h-full flex-col gap-[18px]"
    >

      {/*
        Em Suspense porque `useSearchParams` obriga: sem a fronteira, o Next
        reprova o build da rota. Fallback nulo porque a ausência do aviso é o
        estado normal — quem chega pela navegação não tem query nenhuma.
      */}
      <React.Suspense fallback={null}>
        <AvisoDaConexaoGoogle />
        <EntradaDaAgenda
          onContext={onContext}
          onRemarcar={abrirRemarcacao}
          podeRemarcar={(id) => podeMarcar && agendamentos.some((a) => a.id === id)}
        />
      </React.Suspense>

      {modo === "historico" ? (
        <TopoDaTela titulo={t("Histórico da agenda")} frase={t("Tudo o que foi marcado, remarcado ou cancelado.")} />
      ) : (
      <CabecalhoDaAgenda
        titulo={tituloDaAgenda ?? t("Agenda")}
        podeMarcar={podeMarcar}
        temTipo={tipo !== null}
        temTurmas={tiposIniciais.some((opcao) => opcao.servicoColetivo)}
        temPessoas={pessoas.length > 1}
        temTipos={tiposIniciais.length > 1}
        temDatas={(funisComDatas ?? []).length > 0}
        podeConfigurar={podeConfigurar}
        aoMarcar={abrirMarcacao}
        aoAbrir={setJanela}
      />
      )}

      {modo === "agenda" && (
      <div className="flex flex-col gap-2 border-b border-border md:flex-row md:items-center md:justify-between md:gap-3.5">
        <nav
          aria-label={t("Visões da agenda")}
          data-testid="alternador-de-visao"
          className="flex gap-0.5 overflow-x-auto [scrollbar-width:none] max-md:-mx-4 max-md:border-b max-md:border-border max-md:px-2"
        >
          {VISOES.filter((v) => v.id !== "quadro" || temQuadro).map((v) => (
            <button
              key={v.id}
              type="button"
              data-testid={`visao-${v.id}`}
              aria-current={visao === v.id ? "page" : undefined}
              onClick={() => setVisao(v.id)}
              className={cn(
                "min-h-11 flex-none border-b-[3px] px-3.5 font-semibold max-md:px-2.5",
                "focus-visible:rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                visao === v.id
                  ? "border-cta-forte text-cta-forte"
                  : "border-transparent text-text-muted hover:text-text",
              )}
            >
              {t(v.rotulo)}
            </button>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-1.5 pb-1.5">
          {/* A semana e "Por pessoa" não têm título próprio com a data: ela fica aqui. */}
          {(visao === "semana" || (visao === "quadro" && !celular)) && (
            <span data-testid="periodo" className="mr-2 text-[15px] text-text-muted first-letter:uppercase max-md:sr-only">
              {periodo}
            </span>
          )}
          <button
            type="button"
            aria-label={t("Período anterior")}
            data-testid="periodo-anterior"
            className={BOTAO_DE_PERIODO}
            onClick={() => mudarPeriodo(-1)}
          >
            <CaretLeft size={18} weight="bold" aria-hidden />
          </button>
          {/* "Hoje" é o hoje DA ORGANIZAÇÃO, e não o do relógio do navegador. */}
          <Button
            variant="outline"
            className="h-10 max-md:h-11 max-md:flex-none"
            onClick={() => setAncora(ancoraLocalDoDia(hojeNaOrganizacao))}
          >
            {t("Hoje")}
          </Button>
          <button
            type="button"
            aria-label={t("Próximo período")}
            data-testid="periodo-seguinte"
            className={BOTAO_DE_PERIODO}
            onClick={() => mudarPeriodo(1)}
          >
            <CaretRight size={18} weight="bold" aria-hidden />
          </button>
        </div>
      </div>
      )}

      <JanelasDaAgenda
        aberta={janela}
        aoFechar={() => setJanela(null)}
        calendario={{
          ancora,
          hoje: ancoraLocalDoDia(hojeNaOrganizacao),
          diasComCompromisso,
          onEscolher: (dia) => setAncora(ancoraLocalDoDia(format(dia, "yyyy-MM-dd"))),
        }}
        pessoas={pessoas}
        isolada={isolada}
        aoIsolar={setIsolada}
        tipos={tiposIniciais}
        tipoId={tipoSelecionado?.id ?? null}
        aoEscolherTipo={escolherTipo}
        google={{
          configurado: googleConfigurado,
          falta: faltaNoGoogle,
          linkDeConfiguracao: linkDeConfiguracaoDoGoogle,
          contaConectada,
          enderecoDeRetorno,
        }}
        outlook={outlook}
        datas={{
          funis: funisComDatas ?? [],
          janela: janelaDaCamada,
          escolhaInicial: escolhaDaCamada,
          aoEscolher: gravarEscolhaDaCamada,
        }}
      />

      <Dialog
        open={marcando}
        onOpenChange={(aberto) => (aberto ? setMarcando(true) : fecharMarcacao())}
      >
        <DialogContent
          data-testid="modal-de-marcacao"
          className="w-[calc(100%-2rem)]"
          // O foco entra na JANELA, e não no primeiro campo: a lista de clientes
          // abre no foco e cobriria os campos de baixo assim que a janela abrisse.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {remarcandoId
                ? nomeDoRemarcado
                  ? t("Mudar o horário de {nome}").replace("{nome}", nomeDoRemarcado)
                  : t("Mudar o horário")
                : t("Marcar horário")}
            </DialogTitle>
            {remarcandoId && horarioDoRemarcado ? (
              <DialogDescription>
                {t("Está marcado para")} {horarioDoRemarcado}.
              </DialogDescription>
            ) : fraseDoAviso ? (
              <DialogDescription data-testid="frase-do-aviso-ao-cliente">{fraseDoAviso}</DialogDescription>
            ) : null}
          </DialogHeader>
          {!remarcandoId && !mostrandoMarcado && (
            <>
              <div>
                <VinculoDaMarcacao
                  contactId={contactId}
                  conversationId={conversationId}
                  onChange={(contact, conversation) => escolherVinculo({ contact, conversation })}
                />
                {/* O aviso mora ao lado do campo que precisa ser corrigido (#5661). */}
                {servicoSemCliente ? (
                  <p data-testid="servico-exige-cliente" role="status" className="quina-p mt-2 bg-warning-bg p-3">
                    {fraseServicoSemCliente}
                  </p>
                ) : null}
              </div>
              {tiposIniciais.length > 0 && (
                <Campo nome={t("O que")} para="tipo-do-horario">
                  <select
                    id="tipo-do-horario"
                    data-testid="tipos-de-agendamento"
                    className={CAMPO}
                    value={tipo?.id ?? ""}
                    onChange={(e) => {
                      escolherTipo(e.target.value);
                      // Tipo novo, lugar novo e pessoa nova: a sala e quem atende eram do anterior.
                      setEnderecoEditado(null);
                      setProfissionalDoClique(null);
                    }}
                  >
                    {tiposIniciais.map((opcao) => (
                      <option key={opcao.id} value={opcao.id}>
                        {opcao.nome}, {opcao.duracaoMin} min
                      </option>
                    ))}
                  </select>
                </Campo>
              )}
              {tipo && quemPodeAtender.length > 1 && (
                <Campo nome={t("Com quem")} para="quem-atende">
                  <select
                    id="quem-atende"
                    data-testid="quem-atende"
                    className={CAMPO}
                    value={donoDaMarcacao ?? tipo.donoId ?? ""}
                    onChange={(e) => setProfissionalDoClique(e.target.value)}
                  >
                    {!(donoDaMarcacao ?? tipo.donoId) && <option value="">{t("Escolha uma pessoa")}</option>}
                    {quemPodeAtender.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </Campo>
              )}
            </>
          )}
          {agendaExternaDoPainel && (
            <p
              role="status"
              className="quina-p bg-accent-50 dark:bg-accent-soft p-3.5"
            >
              <OrientacaoDaAgendaExterna
                agenda={agendaExternaDoPainel}
                podeAbrirFeegow={podeAbrirFeegow}
              />
            </p>
          )}
          {!agendaExternaDoPainel && tipo && (
            <div>
              <PainelDeMarcacao
                maisOpcoes={
                  <>
                    {!remarcandoId && (
                      <QuemConduz
                        pessoas={pessoas}
                        principalId={donoDaMarcacao ?? tipo.donoId ?? null}
                        selecionados={responsaveis}
                        onChange={setResponsaveis}
                        aviso={
                          tipo.servicoColetivo
                            ? t(
                                "Sessão coletiva: quem abre a sessão define a equipe; quem entra depois fica com a mesma.",
                              )
                            : undefined
                        }
                      />
                    )}
                    {!remarcandoId && <EnderecoDaMarcacao value={endereco} onChange={setEnderecoEditado} />}
                    {!remarcandoId && (
                      <Campo
                        nome={t("Título do compromisso")}
                        para="titulo-do-compromisso"
                        opcional
                        ajuda={
                          <span id="ajuda-do-titulo">
                            {t("O cliente também vê, no lembrete e no convite. Em branco, vale o nome do tipo de horário.")}
                          </span>
                        }
                      >
                        <input
                          id="titulo-do-compromisso"
                          data-testid="titulo-do-compromisso"
                          type="text"
                          autoComplete="off"
                          // O mesmo teto do schema da rota (`marcarSchema`).
                          maxLength={200}
                          value={tituloLivre}
                          onChange={(e) => setTituloLivre(e.target.value)}
                          className={CAMPO}
                          aria-describedby="ajuda-do-titulo"
                        />
                      </Campo>
                    )}
                    <Campo
                      nome={t("Convidar por e-mail")}
                      para="email-do-convidado"
                      opcional
                      ajuda={
                        <span id="ajuda-do-convidado" className={emailConvidadoInvalido ? "text-error-fg" : undefined}>
                          {emailConvidadoInvalido
                            ? t("Endereço inválido. Confira antes de marcar.")
                            : t("O cliente com e-mail na ficha já recebe o convite. Preencha só para chamar mais alguém.")}
                        </span>
                      }
                    >
                      <input
                        id="email-do-convidado"
                        data-testid="email-do-convidado"
                        type="email"
                        inputMode="email"
                        autoComplete="off"
                        value={emailConvidado}
                        onChange={(e) => setEmailConvidado(e.target.value)}
                        className={CAMPO}
                        placeholder={t("cliente@empresa.com")}
                        aria-invalid={emailConvidadoInvalido || undefined}
                        aria-describedby="ajuda-do-convidado"
                      />
                    </Campo>
                    {/* A EQUIPE CONVIDADA (#4006), também ao mudar o horário: o PATCH
                        leva só a diferença (`equipeParaSalvar`). Num serviço a rota
                        recusa `agenda_equipe_no_servico`, então o campo não aparece. */}
                    {!tipo.servico && (
                      <fieldset>
                        <legend className={NOME_DO_CAMPO}>
                          {t("Chamar alguém da equipe")} ({t("opcional")})
                        </legend>
                        <p className="text-sm text-text-muted">
                          {t("Quem atende já recebe o convite. Cada pessoa marcada vê o horário na própria agenda.")}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2" data-testid="convidados-da-equipe">
                          {pessoas.map((pessoa) => {
                            const marcada = convidadosDaEquipe.includes(pessoa.id);
                            const cheio = !marcada && convidadosDaEquipe.length >= MAXIMO_DE_CONVIDADOS_DA_EQUIPE;
                            return (
                              <label
                                key={pessoa.id}
                                className={cn(
                                  "inline-flex min-h-11 cursor-pointer items-center rounded-[3px_14px_3px_14px] px-3.5 font-semibold md:min-h-9",
                                  "has-focus-visible:ring-2 has-focus-visible:ring-ring",
                                  marcada ? "bg-cta text-cta-foreground" : "bg-accent-50 dark:bg-accent-soft hover:bg-cta-leve",
                                  cheio && "cursor-not-allowed opacity-50",
                                )}
                                title={cheio ? t("O convite cabe em até 20 pessoas da equipe.") : undefined}
                              >
                                <input
                                  type="checkbox"
                                  className="sr-only"
                                  checked={marcada}
                                  disabled={cheio}
                                  onChange={() => alternarConvidadoDaEquipe(pessoa.id)}
                                />
                                {pessoa.nome}
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    )}
                    {!remarcandoId && (
                      <Campo
                        nome={t("Anotação para a equipe")}
                        para="observacao-do-compromisso"
                        opcional
                        ajuda={<span id="ajuda-da-observacao">{t("Aparece na descrição do compromisso.")}</span>}
                      >
                        <textarea
                          id="observacao-do-compromisso"
                          data-testid="observacao-do-compromisso"
                          rows={2}
                          value={observacao}
                          onChange={(e) => setObservacao(e.target.value)}
                          className={cn(CAMPO, "resize-y")}
                          aria-describedby="ajuda-da-observacao"
                        />
                      </Campo>
                    )}
                  </>
                }
                remarcando={remarcandoId !== null}
                onCancelar={() => fecharMarcacao()}
                onMarcarOutro={() => setMostrandoMarcado(false)}
                // O mês que abre é o da organização, como a grade ao lado.
                ancora={ancoraLocalDoDia(hojeNaOrganizacao)}
                agora={new Date()}
                responsavel={
                  // O DONO DO TIPO, não o primeiro da lista. A tela dizia "com
                  // <primeira pessoa>" enquanto oferecia a jornada de outra — e
                  // marcava na agenda da primeira, que não tinha jornada.
                  //
                  // Com um profissional ISOLADO no filtro, é ele — a pergunta da
                  // tela é a agenda dele (#4186); `isoladaId` entra na frente.
                  //
                  // "Você" só quando o dono da agenda É quem está logado. A
                  // regra está em `lib/agenda/responsavel-do-painel.ts`: com a
                  // lista da equipe vazia (o 403 do item 1 da issue 896) este
                  // fallback dizia "Você" para a jornada de OUTRA pessoa.
                  resolverResponsavelDoPainel({
                    pessoas,
                    donoId: tipo.donoId,
                    usuarioId,
                    isoladaId: donoDaMarcacao,
                  })
                }
                tipo={tipo.nome}
                tipoId={tipo.id}
                duracaoMin={duracaoDoCompromisso ?? tipo.duracaoMin}
                /*
                  A DURAÇÃO É ESCOLHIDA AQUI — na marcação E na remarcação
                  (issues #3709 e #4450).

                  O padrão é `duracaoDoCompromisso` (o comprimento que o bloco
                  já tem) na remarcação e o molde do tipo na marcação; a pessoa
                  muda se este atendimento precisar de mais ou menos tempo, e o
                  PATCH leva o número junto.

                  Desligada num caso só: num SERVIÇO, quem manda no comprimento é
                  a agenda publicada (com capacidade e ocorrência) e a rota
                  recusa `agenda_duracao_do_servico`. Ali o campo seria um
                  caminho que não existe.
                */
                permiteEscolherDuracao={!tipo.servico}
                onDuracaoMudar={setDuracaoEscolhida}
                // O LOCAL e o FUSO de verdade, que a tela tinha e não passava.
                //
                // `PainelDeMarcacao` trazia `local = "Presencial · Sala 2"` e
                // `fuso = "America/Sao_Paulo"` como defaults de parâmetro, e
                // estas duas props nunca eram passadas: os defaults venciam em
                // 100% das marcações do produto. É o que o cabeçalho deste
                // arquivo proíbe — dado falso plausível numa tela multi-tenant é
                // indistinguível de vazamento.
                //
                // `fuso_da_regra` já vinha da rota e já era tipado pelo hook;
                // ninguém em tela o lia. Chutar São Paulo para quem atende em
                // Manaus é uma hora de diferença no horário oferecido ao cliente.
                local={rotuloDoLocal(tipo.localKind, endereco.trim() || tipo.localDetalhes)}
                fuso={horarios?.fuso_da_regra}
                horariosPorDia={horariosPorDia}
                publicouHorarios={horarios?.publicou_horarios ?? true}
                erroAoCarregar={horariosFalharam}
                fusoSuposto={horarios?.fuso_suposto ?? false}
                fontesDefasadas={horarios?.fontes_defasadas}
                googleCoberturaParcial={horarios?.google_cobertura_parcial}
                onMesVisivel={onMesVisivel}
                // `data` do React Query é da chave ATUAL (sem `placeholderData`),
                // então chegou = é do `mesDoPainel`. É o que deixa o painel saber
                // "este mês acabou" em vez de "ainda carregando".
                mesCarregado={horarios ? mesDoPainel : null}
                horarioInicial={horarioEscolhido ?? undefined}
                // O ENCAIXE é desta tela, e só dela: aqui quem marca é uma
                // pessoa da equipe com sessão, que é exatamente o ator a quem a
                // rota permite sair da grade. Vale também para REMARCAR, que é
                // este mesmo painel com PATCH — e a rota aplica a mesma regra lá.
                permiteEncaixe={podeMarcar}
                // ESTE é o fio que faltava. Sem ele o "Marcado ✓" era estado
                // local do React e nenhuma linha nascia no banco.
                onConfirmar={(instante, duracaoDoAtendimento) => {
                  // ⚠️ SEM `owner_user_id` — EXCETO quando há profissional isolado
                  // no filtro (#4186), e aí ele vai.
                  //
                  // Isto mandava `pessoas[0]?.id` — a PRIMEIRA pessoa da lista.
                  // Os horários oferecidos vêm de `useHorariosLivres`, que NÃO
                  // mandava dono, então a rota resolvia `tipo.default_owner_user_id`.
                  // A tela oferecia a agenda de um e marcava na de outro: medido
                  // nesta org, 5 pessoas e só o dono do tipo com jornada, e o POST
                  // devolvia `agenda_disponibilidade_invalida` ("expected object,
                  // received undefined") enquanto a tela dizia "Marcado ✓".
                  //
                  // Omitir é o que faz oferta e marcação resolverem o dono pela
                  // MESMA regra (`_handler.ts:96`), por construção e não por sorte.
                  // Isolar uma pessoa não quebra essa igualdade: a consulta de
                  // horários passou a levar `owner_user_id: isolada` junto (ver
                  // acima), então oferta e escrita continuam falando do MESMO
                  // profissional — o isolado. Sem isolamento, `isolada` é `null`
                  // e o campo fica FORA do corpo, como era.
                  //
                  // Remarcar é PATCH com o id; marcar é POST. A escolha do
                  // horário é o mesmo gesto, e por isso o mesmo painel.
                  // Recusa ANTES da rede: o painel já pintou "Marcado ✓" quando
                  // o 422 voltasse, e desfazer aquilo é pior do que não deixar
                  // sair. O campo já está vermelho e explicado quando isto corta.
                  if (emailConvidadoInvalido) {
                    return Promise.reject(new Error(t("e-mail do convidado inválido")));
                  }
                  // SERVIÇO SEM CLIENTE (#5661): recusa AQUI, com o motivo, em
                  // vez de gastar o POST para receber `service_contact_not_found`
                  // do banco — que é a autoridade, mas chegava como frase
                  // genérica. `ApiError` de propósito: é o tipo que o painel
                  // mostra ao lado do horário (`recusa-da-marcacao`); um `Error`
                  // cairia no "Não foi marcado. Tente de novo.", que esconde a
                  // causa de novo.
                  if (servicoSemCliente) {
                    return Promise.reject(
                      new ApiError(
                        422,
                        "service_contact_not_found",
                        undefined,
                        "",
                        fraseServicoSemCliente,
                      ),
                    );
                  }
                  // `|| undefined` e não a string vazia: campo em branco tem de
                  // ficar FORA do corpo, senão o PATCH leria "" como "apague o
                  // convidado" e desconvidaria alguém a cada remarcação.
                  const convidado = emailConvidadoLimpo || undefined;
                  if (remarcandoId) {
                    return remarcar
                      .mutateAsync({
                        id: remarcandoId,
                        revision: agendamentos.find((a) => a.id === remarcandoId)?.revision,
                        starts_at: instante,
                        // ⚠️ A DURAÇÃO VAI JUNTO (#4450). O PATCH a preservava
                        // e a tela a escondia: dava para remarcar, não para
                        // corrigir o tempo. Num serviço ela NÃO vai (é a agenda
                        // publicada que manda; a rota recusa).
                        duration_minutes: tipo.servico ? undefined : duracaoDoAtendimento,
                        guest_email: convidado,
                        // SÓ A DIFERENÇA (#4006): `undefined` não mexe na lista,
                        // `[]` tira todo mundo. Sem o diff, o `starts_at` que
                        // todo salvamento manda levaria a equipe junto, e
                        // remarcar desconvidaria quem só queria outro horário.
                        // Quem saiu da organização não aparece no seletor e
                        // não pode ser tirado à mão: ao editar, o id dele não
                        // é reenviado (a rota recusaria a lista com 422).
                        team_guest_user_ids: equipeParaSalvar(
                          equipeAoAbrir,
                          convidadosDaEquipe,
                          pessoas.map((pessoa) => pessoa.id),
                        ),
                      })
                      .then((r) => {
                        setRemarcandoId(null);
                        setMarcando(false);
                        setEmailConvidado("");
                        setConvidadosDaEquipe([]);
                        setEquipeAoAbrir([]);
                        setEnderecoEditado(null);
                        setObservacao("");
                        return r;
                      });
                  }
                  return marcar
                    .mutateAsync({
                      event_type_id: tipo.id,
                      // O profissional isolado no filtro (#4186) — `null` = todos,
                      // e aí o campo fica fora do corpo (o 422 de #3709).
                      owner_user_id: donoDaMarcacao ?? undefined,
                      contact_id: contactId || undefined,
                      conversation_id: conversationId || undefined,
                      starts_at: instante,
                      // ⚠️ A DURAÇÃO VAI JUNTO (issue #3709). A lista ao lado foi
                      // calculada para ela e a rota a confere como horário livre;
                      // mandar o horário sem ela marcaria 30 minutos num bloco
                      // que a pessoa pediu de 90 — o servidor devolveria 422 e a
                      // tela teria mostrado a lista certa para a pergunta errada.
                      // Num serviço ela NÃO vai: o comprimento é o da agenda
                      // publicada e a rota recusa qualquer duration_minutes ali.
                      duration_minutes: tipo.servico ? undefined : duracaoDoAtendimento,
                      guest_email: convidado,
                      // `undefined` (e não `[]`) quando ninguém foi marcado: é o
                      // que mantém o caminho de sempre idêntico, sem depender de
                      // a coluna ter default no banco. Num serviço também não
                      // vai: quem marcou e depois trocou para um serviço não vê
                      // mais os botões, e a rota recusaria a lista.
                      team_guest_user_ids:
                        convidadosDaEquipe.length && !tipo.servico ? convidadosDaEquipe : undefined,
                      // O principal nunca vai na lista (o banco recusa). Vazio fica
                      // FORA do corpo: é o caminho de sempre.
                      responsible_user_ids: (() => {
                        const principal = donoDaMarcacao ?? tipo.donoId ?? null;
                        const lista = responsaveis.filter((id) => id !== principal);
                        return lista.length ? lista : undefined;
                      })(),
                      location_details: endereco.trim(),
                      description: observacao.trim() || undefined,
                      // TÍTULO LIVRE (#3766): digitado, é ele o `title` da
                      // linha; vazio fica FORA do corpo e a rota grava o nome
                      // do tipo (`_handler.ts:508`). `|| undefined` e não `""`:
                      // a rota exige `min(1)` e string vazia seria 422 — a
                      // tela estaria recusando o caminho de sempre.
                      title: tituloLivre.trim() || undefined,
                    })
                    .then((r) => {
                      setEmailConvidado("");
                      setConvidadosDaEquipe([]);
                      setEnderecoEditado(null);
                      setObservacao("");
                      setTituloLivre("");
                      setResponsaveis([]);
                      // Guardado para o fechamento saber para onde levar a grade.
                      setMarcadoEm(instante);
                      setMostrandoMarcado(true);
                      return r;
                    })
                    .catch((err: unknown) => {
                      // O banco diz QUEM está ocupado; a frase na tela diz o nome.
                      throw erroComNomeDoResponsavel(
                        err,
                        pessoas,
                        t(
                          "{nome} não está disponível neste horário. Escolha outro horário ou retire essa pessoa de Quem conduz.",
                        ),
                      );
                    });
                }}
                // "VER NA AGENDA" — o botão que não fazia nada.
                //
                // Ele não tinha `onClick`: parecia ativo e o clique era mudo. E
                // fechar o painel sozinho não bastaria — o compromisso recém
                // marcado costuma ser de OUTRA semana (o do relato era 8 de
                // setembro), e a grade abre na semana corrente. Voltar para uma
                // grade que não mostra o que acabou de nascer é o mesmo "nada
                // acontece" com um passo a mais.
                //
                // Por isso a âncora vai junto: fecha o painel E leva a grade até
                // o dia do compromisso. `startOfDay` porque a âncora é o DIA de
                // referência da visão — mandar o instante exato funcionaria por
                // acidente na visão de semana e escolheria a hora errada na de
                // dia.
                onVerNaAgenda={(instante) => {
                  setAncora(startOfDay(new Date(instante)));
                  setMarcando(false);
                  setRemarcandoId(null);
                }}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* CANCELAR pede motivo, e o motivo é OBRIGATÓRIO na rota (mínimo 3).
          Não é burocracia: é o que a equipe lê ao ver o horário vago. "Cancelado"
          sem motivo faz alguém ligar para o cliente perguntando o que houve — ou,
          pior, não ligar. */}
      <Dialog
        open={cancelandoId !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setCancelandoId(null);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)]" data-testid="painel-de-cancelamento">
          <DialogHeader>
            <DialogTitle>
              {cancelado?.quemSeraAtendido
                ? t("Cancelar o horário de {nome}?").replace("{nome}", cancelado.quemSeraAtendido)
                : t("Cancelar este horário?")}
            </DialogTitle>
            <DialogDescription>
              {cancelado
                ? `${cancelado.titulo}, ${dataEHora(
                    dataDeParede(new Date(cancelado.comeca), fusoDaAgenda),
                    t,
                    localeDaData,
                  )}.`
                : t("Este horário não está mais na lista.")}
            </DialogDescription>
          </DialogHeader>
          <Campo nome={t("Motivo")} para="motivo-do-cancelamento" ajuda={t("A equipe lê este motivo na agenda.")}>
            <input
              id="motivo-do-cancelamento"
              data-testid="motivo-do-cancelamento"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className={CAMPO}
              placeholder={t("Ex.: pediu para remarcar")}
            />
          </Campo>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelandoId(null)}>
              {t("Voltar")}
            </Button>
            <Button
              variant="destructive"
              data-perigo=""
              data-testid="confirmar-cancelamento"
              disabled={motivo.trim().length < 3 || cancelar.isPending}
              onClick={() => {
                const id = cancelandoId;
                if (!id) return;
                void cancelar
                  .mutateAsync({
                    id,
                    revision: agendamentos.find((a) => a.id === id)?.revision,
                    reason: motivo.trim(),
                  })
                  .then(
                    () => setCancelandoId(null),
                    () => undefined,
                  );
              }}
            >
              {cancelar.isPending ? t("Cancelando…") : t("Cancelar horário")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {modo === "agenda" && (
        <>
      {isolada !== null && (
        <p className="quina-p flex items-center justify-between gap-3 bg-cta-leve px-4 py-2.5" data-testid="agenda-de-uma-pessoa">
          <span>
            {t("Mostrando só a agenda de")} <b className="font-semibold">{pessoas.find((p) => p.id === isolada)?.nome}</b>.
          </span>
          <button
            type="button"
            className="shrink-0 font-semibold text-cta-forte underline-offset-4 hover:underline"
            onClick={() => setIsolada(null)}
          >
            {t("Ver todas")}
          </button>
        </p>
      )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          {visao === "mes" && (
            <h2 data-testid="periodo" className="font-display text-2xl leading-tight font-semibold first-letter:uppercase">
              {periodo}
            </h2>
          )}
          {/* ⚠️ O VAZIO NÃO ESCONDE MAIS A GRADE, e o achado veio do CI.
              Isto era um ternário: com zero agendamentos, `EmptyAgenda` entrava NO
              LUGAR de `GradeDaAgenda`. Numa instalação nova — que é o estado de
              primeira impressão — a pessoa abria a Agenda e não via calendário
              NENHUM: sem semana, sem horários, e com o alternador de visão ligado a
              nada, que é controle decorativo.

              A mensagem continua, porque ela é boa: diz de ONDE vem o próximo
              agendamento em vez de constatar a ausência. Ela virou aviso ACIMA da
              grade, e a grade fica.

              Achado porque a cerca nova das três visões passou aqui (banco com
              dados de execuções anteriores) e reprovou no CI, onde o banco nasce
              limpo. O mesmo formato do defeito que `agenda-tela-do-produto` já
              tinha pago: verde por banco sujo. */}
          {agendamentos.length === 0 ? (
            <div className="rounded-lg border border-border bg-surface p-4">
              <EmptyAgenda />
            </div>
          ) : null}
          {/* O PAINEL DO DIA (#4029, saída 3) — leitura, só na visão de dia.
              Ele responde "quantas reservas, quantas pessoas esperadas e quantas
              confirmadas" por turma, num lugar só; confirmar/remarcar continuam no
              card da reserva. Só existe na visão de DIA porque o número é do dia:
              numa semana, "total do dia" seria uma linha por dia e o resumo deixaria
              de responder a pergunta que o painel existe para responder. */}
          {visao === "dia" && tiposIniciais.some((tipo) => tipo.servicoColetivo) ? (
            <PainelDoDia dia={diaLocalISO(ancora, fusoDaAgenda)} fuso={fusoDaAgenda} />
          ) : null}
          {/* A GRADE INTERATIVA — clicar num bloco livre marca ali, arrastar um card
              remarca. Toda a fiação (a consulta de horários da janela desenhada, a
              proposta de remarcação, o otimismo com volta atrás) mora em
              `AgendaInterativa`; aqui fica só o que esta tela já sabia. */}
          <AgendaInterativa
            fuso={fusoDaAgenda}
            agendaExterna={agendaExterna}
            podeAbrirFeegow={podeAbrirFeegow}
            visao={visao}
            ancora={ancora}
            agora={new Date()}
            pessoas={pessoas}
            pessoasDoQuadro={pessoasDoQuadro}
            agendamentos={agendamentosDaGrade}
            ocupacao={ocupacaoDaGrade}
            fechamentos={fechamentosDaGrade}
            bloqueios={bloqueiosVivos ?? []}
            recorte={recorteDaGrade}
            tipos={tiposIniciais.map((t) => ({ id: t.id, nome: t.nome, duracaoMin: t.duracaoMin }))}
            tipo={tipoSelecionado ? { id: tipoSelecionado.id, duracaoMin: tipoSelecionado.duracaoMin } : null}
            // O filtro governa também a disponibilidade que a grade pinta (#4186):
            // com a Ana isolada, os blocos "livres" são os da jornada dela.
            donoId={isolada}
            onEscolherTipo={escolherTipo}
            escolhaDeTipoFora
            diasDeAtendimento={diasDeAtendimento}
            // SEGUNDA PORTA: o clique num bloco livre da grade. Sem `onMarcarEm`, a
            // `AgendaInterativa` não monta a interação, e a grade volta a ser o que
            // ela é para quem só lê — uma leitura, sem bloco clicável.
            onMarcarEm={
              podeMarcar
                ? (instante) => {
                    setHorarioEscolhido({
                      instante,
                      // HH:mm no MESMO fuso em que a grade desenhou o clique: sem
                      // isto o resumo guardava a hora do NAVEGADOR e não batia com
                      // a célula que a pessoa acabou de escolher.
                      rotulo: format(dataDeParede(new Date(instante), fusoDaAgenda), "HH:mm"),
                    });
                    setRemarcandoId(null);
                    setProfissionalDoClique(null);
                    // `abrirMarcacao` e não `setMarcando(true)`: clicar num bloco
                    // livre abre uma marcação NOVA, e ela nasce com o vínculo da rota.
                    abrirMarcacao();
                  }
                : undefined
            }
            // A PORTA DO QUADRO (#4186): o mesmo clique num bloco livre, mas a linha
            // diz QUEM atende. O painel abre com essa pessoa, oferece a jornada dela
            // e grava na agenda dela — `donoDaMarcacao` leva isso à consulta, ao
            // rótulo do painel e ao POST.
            onMarcarComProfissional={
              podeMarcar
                ? (instante, pessoaId) => {
                    setHorarioEscolhido({
                      instante,
                      rotulo: format(dataDeParede(new Date(instante), fusoDaAgenda), "HH:mm"),
                    });
                    setRemarcandoId(null);
                    abrirMarcacao();
                    setProfissionalDoClique(pessoaId);
                  }
                : undefined
            }
            /* Tocar num card abre o detalhe. A prop já atravessava `AgendaInterativa`
               e `GradeDaAgenda` e chegava `undefined` aqui: o toque não fazia nada, e
               o detalhe só abria por `?compromisso=`, que apenas o Histórico e o Radar
               linkavam. Reusa o MESMO parâmetro que `EntradaDaAgenda` já lê — e `push`,
               não `replace`, porque é o que o Histórico faz com `<Link>` e é o que faz
               o botão voltar do celular fechar o detalhe. E o `?tipo=` vai JUNTO:
               sem ele, abrir um card trocava a URL por só `?compromisso=`, o fecho
               não achava tipo nenhum para manter e o F5 seguinte voltava ao
               primeiro (#1657). */
            onAbrirAgendamento={abrirCompromisso}
            onEscolherDia={(dia) => {
              setAncora(ancoraLocalDoDia(format(dia, "yyyy-MM-dd")));
              setVisao("dia");
            }}
            className="min-h-0 flex-1"
          />
        </div>

      {/*
        ⚠️ A LISTA DAQUI NÃO É A MESMA DA GRADE, e a diferença é uma linha.

        `GradeDaAgenda` conhece `origem` e desenha o bloco do Google inerte
        (`disabled`, sem arraste, rótulo "Ocupado"). `HistoricoDaAgenda` NÃO
        conhece origem: ela decide o botão por `disabled={!onRemarcar}`, que é
        uma prop do componente inteiro e não da linha. Passar a mesma lista aos
        dois faz a ocupação do Google chegar em "Próximos" com **Remarcar e
        Cancelar habilitados** — e cancelar responde 404, porque o id é de
        `calendar_external_events` e a rota procura em `calendar_appointments`.

        Medido pela tela em 2026-09-03, na triagem do PR #474:

          DELETE /api/v1/agenda/agendamentos
          → 404 {"error":{"code":"not_found","message":"Agendamento não encontrado."}}
          toast vermelho aos 1,5s, o painel continua aberto, a linha continua na
          lista, e `calendar_external_events.status` segue `confirmed`.

        É o "controle decorativo" que o comentário de `GradeDaAgenda` diz que
        esta base já pagou uma vez, replantado no componente irmão — e o #474 o
        tornou PERMANENTE: antes dele a linha só existia no primeiro frame da
        semana corrente (a semente do servidor) e sumia no primeiro refetch.

        Filtrar é o conserto certo, e não é escolha estética: bloco anônimo do
        Google não é um compromisso NOSSO. Não há o que remarcar, não há o que
        cancelar, e "Ocupado · 15:00–16:00" numa lista de próximos atendimentos
        não informa nada que a grade — que O DESENHA no horário — já não diga
        melhor. A ocupação continua inteira onde ela serve.
      */}
        </>
      )}

      {modo === "historico" && (
      <HistoricoDaAgenda
        mudancas={mudancas}
        agendamentos={agendamentosAcionaveis}
        pessoas={pessoas}
        agora={new Date()}
        // Mesma régua da grade ao lado: sem isto a lista imprime o relógio do
        // navegador e a MESMA tela diz duas horas para o mesmo compromisso.
        fuso={fusoDaAgenda}
        // ⚠️ ESTAS DUAS PROPS FALTAVAM, e a ausência tinha cara de permissão.
        // `HistoricoDaAgenda` usa `disabled={!onRemarcar}`; sem elas os botões
        // nasciam cinzas em toda linha, de toda organização — e o `title` dizia
        // "Disponível quando a agenda estiver conectada", que é falso: PATCH e
        // DELETE não tocam o Google. Só a IA conseguia remarcar ou cancelar.
        onRemarcar={abrirRemarcacao}
        onCancelar={(id) => {
          setMotivo("");
          setCancelandoId(id);
        }}
        // E ESTAS DUAS TAMBÉM FALTAVAM — o conserto acima alcançou 2 dos 4
        // botões do MESMO componente, e "Realizado"/"Faltou" ficaram cinzas,
        // com a mesma frase falsa, por mais tempo ainda. Conserto por instância
        // custa a segunda passada; a varredura custaria um `grep`.
        //
        // Sem cerimônia de confirmação, ao contrário de cancelar: registrar
        // desfecho não avisa ninguém e se desfaz voltando o status. Cancelar
        // exige motivo porque é o que a equipe lê ao ver o horário vago.
        // CONFIRMAR usa o mesmo `desfecho` que realizado/faltou: os três são o
        // mesmo PATCH com outro `status`. Criar um hook próprio duplicaria a
        // invalidação de cache e o tratamento de erro por nada.
        onConfirmar={(id) =>
          desfecho.mutate({
            id,
            revision: agendamentos.find((a) => a.id === id)?.revision,
            status: "confirmed",
          })
        }
        onRealizado={(id) =>
          desfecho.mutate({
            id,
            revision: agendamentos.find((a) => a.id === id)?.revision,
            status: "completed",
          })
        }
        onFaltou={(id) =>
          desfecho.mutate({
            id,
            revision: agendamentos.find((a) => a.id === id)?.revision,
            status: "no_show",
          })
        }
      />
      )}
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useActiveOrg } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CAMPO, Campo, MaisOpcoes, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { useEditLead } from "@/hooks/kanban/useUpdateLead";
import type { Lead } from "@/lib/types/leads";
import { updateLeadSchema, type UpdateLeadInput } from "@/lib/schemas/leads";
import { MOEDA_PADRAO, formatCents, parseReaisToCents } from "@/lib/money";
import { useVendasDoNegocio } from "@/hooks/vendas/useVendasRegistradas";
import { ContactTagsEditor } from "@/components/inbox/ContactTagsEditor";
import { useContact } from "@/hooks/contacts/useContact";
import { nomeDoContato } from "@/lib/contacts/rotulo-do-contato";
import { lerRecorrenciaDoFormulario } from "@/lib/leads/valor-recorrente";
import { CampoDeDinheiro, valorParaDigitar } from "./CampoDeDinheiro";
import { CamposDaMensalidade, mostrarCamposDaMensalidade } from "./CamposDaMensalidade";
import { EcoDoValor } from "./EcoDoValor";
import { BuscaDeContatos } from "./SeletorDeContato";

/**
 * As etiquetas do negócio SAÍRAM deste formulário (#2979): quem as edita é o
 * `ContactTagsEditor`, que grava na hora em `crm_leads.tags`. Manter um
 * `tagsRaw` aqui seria pior do que redundância — "Salvar" reenviaria a lista
 * carregada na abertura do diálogo e DESFARIA em silêncio a etiqueta que a
 * pessoa acabou de criar no editor.
 */
interface FormShape {
  title: string;
  description: string;
  valueReais: string;
  /** Mensalidade e duração do contrato (fatia 1 da #3602), em texto. */
  valorRecorrenteReais: string;
  recorrenciaMeses: string;
  expected_close_date: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lead: Lead;
  pipelineId: string;
}

/** Duração em meses como texto (`null` = sem prazo, que é o campo vazio). */
function mesesComoTexto(meses: number | null | undefined): string {
  return meses === null || meses === undefined ? "" : String(meses);
}

export function EditLeadDialog({ open, onOpenChange, lead, pipelineId }: Props) {
  const t = useT();
  const org = useActiveOrg();
  // A moeda do negócio JÁ GRAVADO vence: trocar a moeda da empresa não
  // reescreve o que nasceu antes, e o cartão e o dossiê mostram a persistida.
  const moedaDoValor = lead.currency ?? org?.currency ?? MOEDA_PADRAO;
  const edit = useEditLead(pipelineId);
  /**
   * O CONTATO DO NEGÓCIO JÁ CRIADO (fatia S3 da #852). O `contact_id` sempre
   * esteve no `updateLeadSchema`, mas nenhuma tela mandava: negócio que nasceu
   * pelo funil — sem contato — continuava oco para sempre. Aqui a escolha é
   * entre os contatos que JÁ EXISTEM (a busca de `GET /api/v1/contacts`); este
   * fluxo não cria contato, para não duplicar a régua de telefone do cadastro.
   */
  const [contactId, setContactId] = useState<string | null>(lead.contact_id ?? null);
  // Com venda registrada, o Valor é derivado da soma das vendas pelo banco
  // (migration 9450); o diálogo mostra a soma em leitura e não reenvia `value_cents`.
  const { data: vendas } = useVendasDoNegocio(lead.id);
  const vendasDoNegocio = Array.isArray(vendas) ? vendas : [];
  const valorPelasVendas = vendasDoNegocio.length > 0 || lead.valor_pelas_vendas === true;
  const somaDasVendas =
    vendasDoNegocio.length > 0
      ? vendasDoNegocio.reduce(
          (soma, v) => soma + (v.currency.toUpperCase() === moedaDoValor.toUpperCase() ? v.valor_cents : 0),
          0,
        )
      : (lead.value_cents ?? 0);

  const form = useForm<FormShape>({
    defaultValues: {
      title: lead.title,
      description: lead.description ?? "",
      valueReais: valorParaDigitar(lead.value_cents, moedaDoValor),
      valorRecorrenteReais: valorParaDigitar(lead.recurring_value_cents, moedaDoValor),
      recorrenciaMeses: mesesComoTexto(lead.recurring_months),
      expected_close_date: lead.expected_close_date ?? "",
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        title: lead.title,
        description: lead.description ?? "",
        valueReais: valorParaDigitar(lead.value_cents, moedaDoValor),
        valorRecorrenteReais: valorParaDigitar(lead.recurring_value_cents, moedaDoValor),
        recorrenciaMeses: mesesComoTexto(lead.recurring_months),
        expected_close_date: lead.expected_close_date ?? "",
      });
      // A escolha também volta ao que está GRAVADO: abrir outro negócio no
      // mesmo diálogo não pode herdar o contato do anterior.
      setContactId(lead.contact_id ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead.id]);

  async function onSubmit(values: FormShape) {
    let valueCents: number | null = null;
    if (!valorPelasVendas) {
      const reais = values.valueReais.trim();
      if (reais.length > 0) {
        // A MESMA moeda que o rótulo do campo mostra ao lado («Valor ($)»): é ela
        // que decide se a vírgula é decimal ou separador de milhar (#3331).
        valueCents = parseReaisToCents(reais, moedaDoValor);
        if (valueCents === null) {
          form.setError("valueReais", { message: t("Valor inválido") });
          return;
        }
      }
    }

    // O RECORRENTE vai SEMPRE neste formulário, como o valor único: o diálogo
    // manda o formulário inteiro, e é isso que faz apagar o campo LIMPAR a
    // mensalidade (o `null` explícito é o "não tem mais"). A leitura é a régua
    // compartilhada com a criação e com o dossiê.
    // Apagar a mensalidade de um negócio que a TINHA leva a duração junto: é a
    // regra 1 do trio, a mesma do servidor (`recorrenciaParaGravar`). Duração
    // digitada num negócio que nunca teve mensalidade segue sendo recusa.
    const apagouAMensalidade =
      lead.recurring_value_cents != null && values.valorRecorrenteReais.trim() === "";
    const leitura = lerRecorrenciaDoFormulario(
      values.valorRecorrenteReais,
      apagouAMensalidade ? "" : values.recorrenciaMeses,
      moedaDoValor,
    );
    if (!leitura.ok) {
      mostrarCamposDaMensalidade();
      form.setError(leitura.campo === "valor" ? "valorRecorrenteReais" : "recorrenciaMeses", {
        message:
          leitura.motivo === "valor_invalido"
            ? t("Valor inválido")
            : leitura.motivo === "duracao_invalida"
              ? t("Duração inválida")
              : t("Informe a mensalidade para usar a duração"),
      });
      return;
    }

    const patch: Record<string, unknown> = {
      title: values.title.trim(),
      description: values.description.trim() ? values.description.trim() : null,
      // Com venda registrada, o valor é do banco (a soma): o diálogo não o reescreve.
      ...(valorPelasVendas ? {} : { value_cents: valueCents }),
      ...leitura.trio,
      expected_close_date: values.expected_close_date || null,
    };
    // Só quando MUDOU: reenviar o contato de sempre faria o PATCH parecer uma
    // troca a cada salvamento.
    if (contactId !== (lead.contact_id ?? null)) patch.contact_id = contactId;

    const parsed = updateLeadSchema.safeParse(patch);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      toast.error(first?.message ?? t("Dados inválidos"));
      return;
    }

    try {
      await edit.mutateAsync({
        leadId: lead.id,
        patch: parsed.data as UpdateLeadInput,
      });
      toast.success(t("Negócio atualizado"));
      onOpenChange(false);
    } catch {
      // toast already shown
    }
  }

  const erros = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Editar negócio")}</DialogTitle>
          <DialogDescription>{t("Para mudar de etapa, use Mover.")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
          <Campo
            nome={t("Título")}
            para="title"
            ajuda={erros.title && <span role="alert" className="text-error-fg">{t("Escreva um título.")}</span>}
          >
            <input
              id="title"
              className={CAMPO}
              aria-invalid={erros.title ? true : undefined}
              {...form.register("title", { required: true, minLength: 2 })}
            />
          </Campo>

          <div>
            {/* A moeda é a do NEGÓCIO (a organização é a reserva). */}
            <Campo nome={t("Valor")} para="valueReais">
              {valorPelasVendas ? (
                <input
                  id="valueReais"
                  readOnly
                  aria-readonly
                  data-testid="valor-pelas-vendas"
                  value={formatCents(somaDasVendas, moedaDoValor)}
                  className={`${CAMPO} bg-surface-elevated`}
                />
              ) : (
                <CampoDeDinheiro
                  id="valueReais"
                  moeda={moedaDoValor}
                  aria-invalid={erros.valueReais ? true : undefined}
                  {...form.register("valueReais")}
                />
              )}
            </Campo>
            {valorPelasVendas ? (
              <p className="mt-1 text-sm text-text-muted" data-testid="valor-pelas-vendas-legenda">
                {vendasDoNegocio.length === 1
                  ? t("É o valor da venda registrada.")
                  : vendasDoNegocio.length > 1
                    ? t("É a soma de {n} vendas registradas.").replace("{n}", () => String(vendasDoNegocio.length))
                    : t("É a soma das vendas registradas.")}
              </p>
            ) : (
              <>
                <EcoDoValor control={form.control} moeda={moedaDoValor} />
                {erros.valueReais && (
                  <p role="alert" className="mt-1 text-sm text-error-fg">
                    {erros.valueReais.message}
                  </p>
                )}
              </>
            )}
          </div>

          <Campo nome={t("Fechamento previsto")} para="expected_close_date">
            <input
              id="expected_close_date"
              type="date"
              className={CAMPO}
              {...form.register("expected_close_date")}
            />
          </Campo>

          <div>
            {/* A etiqueta do NEGÓCIO (#2979): o MESMO editor da conversa, gravando
                na OUTRA caixa — `crm_leads.tags` por `PATCH /api/v1/leads/{id}`,
                nunca o perfil do contato (`lib/types/leads.ts`). Ele grava na
                hora; por isso este formulário não carrega um campo de texto
                livre, que substituiria a lista inteira ao salvar. */}
            <p className={NOME_DO_CAMPO}>{t("Etiquetas")}</p>
            <ContactTagsEditor
              entityType="lead"
              entityId={lead.id}
              pipelineId={pipelineId}
              orgId={org?.orgId ?? ""}
              tags={lead.tags ?? []}
            />
          </div>

          <MaisOpcoes testId="editar-negocio-mais-opcoes">
            <ContatoDoNegocioEscolhido contactId={contactId} onEscolher={setContactId} />
            <Campo nome={t("Descrição")} para="description">
              <textarea id="description" rows={3} className={CAMPO} {...form.register("description")} />
            </Campo>
            <CamposDaMensalidade form={form} moeda={moedaDoValor} />
          </MaisOpcoes>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={edit.isPending}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={edit.isPending}>
              {edit.isPending ? t("Salvando…") : t("Salvar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * O CONTATO DO NEGÓCIO, ESCOLHIDO ENTRE OS QUE JÁ EXISTEM (fatia S3 da #852).
 *
 * ─── Por que aqui, e não no cadastro ────────────────────────────────────────
 *
 * Quem cria pelo funil não passa pela tela de Contatos: o negócio nasce sem
 * ninguém, e o dossiê só sabia DIZER que faltava contato. O `contact_id` do
 * `updateLeadSchema` sempre aceitou o vínculo — faltava uma tela que o mandasse.
 *
 * ─── Por que este fluxo NÃO CRIA contato ────────────────────────────────────
 *
 * Criar aqui exigiria repetir a régua do telefone (normalização canônica,
 * E.164, duplicidade por organização) num segundo lugar — e a segunda cópia de
 * uma regra é a que diverge. Quem precisa de contato novo cria em Contatos, ou
 * usa o "Novo Lead" do Inbox, que já passa pelo mesmo cadastro. Aqui só se
 * ESCOLHE: a busca é a mesma rota da lista (`GET /api/v1/contacts?search=`), que
 * já casa variações de telefone.
 *
 * A busca só é MONTADA quando a pessoa pede: um campo de busca sempre aberto
 * custaria uma requisição de contatos em todo "Editar negócio" do quadro.
 */
function ContatoDoNegocioEscolhido({
  contactId,
  onEscolher,
}: {
  contactId: string | null;
  onEscolher: (id: string | null) => void;
}) {
  const t = useT();
  const [escolhendo, setEscolhendo] = useState(false);
  // `useContact` segura a chamada sem id (`enabled: !!id`): negócio oco não faz
  // requisição nenhuma só para dizer que está oco.
  const { data } = useContact(contactId ?? "");
  const vinculado = data?.data;

  return (
    <div data-testid="contato-do-negocio-no-formulario">
      {escolhendo ? (
        <div className="grid gap-2">
          <BuscaDeContatos
            id="busca-de-contato"
            testId="busca-de-contato-do-negocio"
            rotulo={t("Buscar contato")}
            semId={contactId}
            sempreAberta
            onEscolher={(contato) => {
              onEscolher(contato.id);
              setEscolhendo(false);
            }}
          />
          <Button type="button" variant="ghost" className="w-fit" onClick={() => setEscolhendo(false)}>
            {t("Deixar como está")}
          </Button>
        </div>
      ) : (
        <>
          <p className={NOME_DO_CAMPO}>{t("Contato")}</p>
          <div className="quina-p flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-accent-50 py-1.5 pr-1.5 pl-4 dark:bg-accent-soft">
            <span className="min-w-0 wrap-anywhere">
              {contactId
                ? vinculado
                  ? nomeDoContato(vinculado)
                  : t("Carregando…")
                : t("Este negócio ainda não tem contato.")}
            </span>
            <Button type="button" variant="ghost" onClick={() => setEscolhendo(true)}>
              {contactId ? t("Trocar contato") : t("Escolher contato")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

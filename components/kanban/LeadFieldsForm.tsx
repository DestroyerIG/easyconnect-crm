"use client";

import { useActiveOrg } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useEffect, useImperativeHandle, useState, type ReactNode, type Ref } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Campo, CAMPO, MaisOpcoes, NOME_DO_CAMPO } from "@/components/tela/Campo";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { useEditLead } from "@/hooks/kanban/useUpdateLead";
import type { Lead } from "@/lib/types/leads";
import { updateLeadSchema, type UpdateLeadInput } from "@/lib/schemas/leads";
import { MOEDA_PADRAO, parseReaisToCents, simboloDaMoeda } from "@/lib/money";
import { useVendasDoNegocio } from "@/hooks/vendas/useVendasRegistradas";
import { soChavesAlteradas } from "@/lib/leads/custom-fields-so-diff";
import { CustomFieldsEditor, type CustomFieldDef } from "@/components/contacts/CustomFieldsEditor";
import { ContactTagsEditor } from "@/components/inbox/ContactTagsEditor";
import { lerRecorrenciaDoFormulario } from "@/lib/leads/valor-recorrente";
import { EcoDoValor } from "./EcoDoValor";
import type { CampoConfirmadoDoDocumento } from "./RevisaoDoDocumento";

interface FormShape {
  title: string;
  description: string;
  valueReais: string;
  /** Mensalidade e duração do contrato (fatia 1 da #3602), em texto. */
  valorRecorrenteReais: string;
  recorrenciaMeses: string;
  expected_close_date: string;
}

export interface ControleDosCamposDoNegocio {
  confirmarCampo: (confirmado: CampoConfirmadoDoDocumento) => void;
}

interface Props {
  lead: Lead;
  pipelineId: string;
  fieldDefs?: CustomFieldDef[];
  /** Quando o salvamento dá certo.  */
  onSaved?: () => void;
  /** Confirmação externa do próprio card: preserva os outros campos em edição. */
  controle?: Ref<ControleDosCamposDoNegocio>;
  /** Falso: só leitura, sem o botão de salvar. */
  podeSalvar?: boolean;
  /** O que aparece entre os campos e o botão de salvar. */
  depois?: ReactNode;
}

function centsToReais(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** Duração em meses como texto (`null` = sem prazo, que é o campo vazio). */
function mesesComoTexto(meses: number | null | undefined): string {
  return meses === null || meses === undefined ? "" : String(meses);
}

/** A aba Dados do negócio: o que aparece no quadro e os campos deste funil. */
export function LeadFieldsForm({ lead, pipelineId, fieldDefs = [], onSaved, controle, podeSalvar = true, depois }: Props) {
  const t = useT();
  const org = useActiveOrg();
  // A moeda do negócio JÁ GRAVADO vence: trocar a moeda da empresa não
  // reescreve o que nasceu antes, e o cartão e o dossiê mostram a persistida.
  const moedaDoValor = lead.currency ?? org?.currency ?? MOEDA_PADRAO;
  const edit = useEditLead(pipelineId);
  // Com venda registrada, o Valor É a soma das vendas (o banco grava em
  // `value_cents`, migration 9450) e a soma aparece no bloco Vendas do negócio.
  // Sem venda, o campo daqui é a ESTIMATIVA ("Valor previsto", doc 413 B): ela
  // alimenta a previsão do funil, as metas e o Faturamento. O critério é o do
  // `EditLeadDialog`: a lista OU a coluna do negócio.
  const { data: vendas } = useVendasDoNegocio(lead.id);
  const valorPelasVendas = (Array.isArray(vendas) && vendas.length > 0) || lead.valor_pelas_vendas === true;
  const [customFields, setCustomFields] = useState<Record<string, unknown>>(lead.custom_fields ?? {});
  // A RÉGUA do diff (issue #2132): o valor carregado ao abrir. Só o que a
  // pessoa mudar daqui vai viajar — devolver o objeto inteiro sobrescrevia o
  // que outra pessoa (ou o MCP `crm_update_lead`) mudou com a ficha aberta.
  const [camposCarregados, setCamposCarregados] = useState<Record<string, unknown>>(
    lead.custom_fields ?? {},
  );

  const form = useForm<FormShape>({
    defaultValues: {
      title: lead.title,
      description: lead.description ?? "",
      valueReais: centsToReais(lead.value_cents),
      valorRecorrenteReais: centsToReais(lead.recurring_value_cents),
      recorrenciaMeses: mesesComoTexto(lead.recurring_months),
      expected_close_date: lead.expected_close_date ?? "",
    },
  });

  useEffect(() => {
    form.reset({
      title: lead.title,
      description: lead.description ?? "",
      valueReais: centsToReais(lead.value_cents),
      valorRecorrenteReais: centsToReais(lead.recurring_value_cents),
      recorrenciaMeses: mesesComoTexto(lead.recurring_months),
      expected_close_date: lead.expected_close_date ?? "",
    });
    setCustomFields(lead.custom_fields ?? {});
    setCamposCarregados(lead.custom_fields ?? {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id]);

  // O Valor relido do banco entra no campo quando a pessoa não o mexeu: apagar
  // a última venda devolve o valor digitado (decisão 2B do doc 396), e o campo
  // volta editável com ELE — não com a soma que estava em memória, que um
  // Salvar gravaria por cima.
  useEffect(() => {
    const doBanco = centsToReais(lead.value_cents);
    const carregado = form.formState.defaultValues?.valueReais;
    if (carregado === doBanco || form.getValues("valueReais") !== carregado) return;
    form.resetField("valueReais", { defaultValue: doBanco });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.value_cents]);

  useImperativeHandle(controle, () => ({
    confirmarCampo(confirmacao) {
      // A confirmação pode terminar depois de a pessoa abrir outro card.
      if (confirmacao.leadId !== lead.id) return;
      const { campo, valor } = confirmacao;
      // O evento já gravou este valor: atualiza o campo e a régua do diff,
      // preservando os outros rascunhos. Não remonta o formulário (#2132).
      setCustomFields((atuais) => ({ ...atuais, [campo]: valor }));
      setCamposCarregados((atuais) => ({ ...atuais, [campo]: valor }));
    },
  }), [lead.id]);

  async function onSubmit(values: FormShape) {
    const reais = values.valueReais.trim();
    let valueCents: number | null = null;
    if (reais.length > 0) {
      // A MESMA moeda que o rótulo do campo mostra ao lado («Valor ($)»): é ela
      // que decide se a vírgula é decimal ou separador de milhar (#3331).
      valueCents = parseReaisToCents(reais, moedaDoValor);
      if (valueCents === null) {
        form.setError("valueReais", { message: t("Valor inválido") });
        return;
      }
    }

    // O RECORRENTE (fatia 1 da #3602) — a régua compartilhada com o diálogo de
    // criação e com o de edição; aqui também vai sempre, para apagar o campo
    // significar "não tem mais mensalidade".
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
      // Com venda registrada, o valor é do banco (a soma): o formulário não o
      // reescreve — um Salvar com a ficha aberta antes da venda apagaria a soma.
      ...(valorPelasVendas ? {} : { value_cents: valueCents }),
      ...leitura.trio,
      expected_close_date: values.expected_close_date || null,
      // Só o que a pessoa alterou (issue #2132) — o merge continua do servidor.
      ...(fieldDefs.length > 0
        ? { custom_fields: soChavesAlteradas(camposCarregados, customFields) }
        : {}),
    };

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
      // O que acabou de gravar vira a nova régua: o segundo salvamento não
      // reenvia o primeiro, e uma limpeza alheia no intervalo não é atropelada.
      setCamposCarregados({ ...customFields });
      toast.success(t("Negócio atualizado"));
      onSaved?.();
    } catch {
      // toast already shown
    }
  }


  const erro = (campo: keyof FormShape) => {
    const mensagem = form.formState.errors[campo]?.message;
    return mensagem ? (
      <p role="alert" className="mt-1 text-sm text-error-fg">
        {t(mensagem)}
      </p>
    ) : null;
  };
  // Os arquivos têm a aba deles.
  const camposDoFunil = fieldDefs.filter((c) => c.type !== "file");

  return (
    <div className="grid gap-[18px]">
      <form id={`dados-${lead.id}`} onSubmit={form.handleSubmit(onSubmit)} className="grid gap-[18px]">
        <SecaoDaTela titulo={t("Negócio")} frase={t("Aparece no quadro e nos relatórios.")}>
          <Campo nome={t("Título")} para="title">
            <input id="title" className={CAMPO} {...form.register("title", { required: t("Dê um título ao negócio."), minLength: 2 })} />
            {erro("title")}
          </Campo>
          {/* Com venda registrada o valor é a soma delas, na aba Vendas. */}
          {!valorPelasVendas && (
            <Campo nome={`${t("Valor")} (${simboloDaMoeda(moedaDoValor)})`} para="valueReais">
              <input id="valueReais" inputMode="decimal" placeholder="0,00" className={CAMPO} {...form.register("valueReais")} />
              <EcoDoValor control={form.control} moeda={moedaDoValor} />
              {erro("valueReais")}
            </Campo>
          )}
          <Campo nome={t("Fechamento previsto")} para="expected_close_date">
            <input id="expected_close_date" type="date" className={CAMPO} {...form.register("expected_close_date")} />
          </Campo>
          <Campo nome={`${t("Valor por mês, se for recorrente")} (${simboloDaMoeda(moedaDoValor)})`} para="valorRecorrenteReais">
            <input id="valorRecorrenteReais" inputMode="decimal" placeholder="0,00" className={CAMPO} {...form.register("valorRecorrenteReais")} />
            <EcoDoValor control={form.control} moeda={moedaDoValor} campo="valorRecorrenteReais" />
            {erro("valorRecorrenteReais")}
          </Campo>
          <MaisOpcoes aberto={Boolean(lead.description || lead.recurring_months || lead.tags?.length || form.formState.errors.recorrenciaMeses)}>
            <Campo nome={t("Duração em meses")} para="recorrenciaMeses" opcional>
              <input id="recorrenciaMeses" inputMode="numeric" placeholder={t("Sem prazo")} className={CAMPO} {...form.register("recorrenciaMeses")} />
              {erro("recorrenciaMeses")}
            </Campo>
            <Campo nome={t("Descrição")} para="description" opcional>
              <textarea id="description" rows={4} className={`${CAMPO} block resize-y`} {...form.register("description")} />
            </Campo>
            {/* As etiquetas gravam na hora, fora do Salvar: reenviar a lista aqui desfaria a que acabou de entrar. */}
            <div>
              <p className={NOME_DO_CAMPO}>{t("Etiquetas do negócio")}</p>
              <ContactTagsEditor
                entityType="lead"
                entityId={lead.id}
                pipelineId={pipelineId}
                orgId={org?.orgId ?? ""}
                tags={lead.tags ?? []}
              />
            </div>
          </MaisOpcoes>
        </SecaoDaTela>
        {camposDoFunil.length > 0 && (
          <SecaoDaTela titulo={t("Campos deste funil")} frase={t("Definidos em Etapas do funil.")}>
            <CustomFieldsEditor
              fields={camposDoFunil}
              value={customFields}
              onChange={setCustomFields}
              mode="lead"
              leadId={lead.id}
              className="md:grid-cols-1"
            />
          </SecaoDaTela>
        )}
      </form>
      {/* Fora do <form>: o que vem aqui tem formulários próprios. */}
      {depois}
      {podeSalvar && (
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" form={`dados-${lead.id}`} disabled={edit.isPending}>
            {edit.isPending ? t("Salvando…") : t("Salvar alterações")}
          </Button>
        </div>
      )}
    </div>
  );
}

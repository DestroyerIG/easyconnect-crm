"use client";

import type { UseFormReturn } from "react-hook-form";

import { CAMPO, Campo } from "@/components/tela/Campo";
import { useT } from "@/hooks/i18n/useT";

import { CampoDeDinheiro } from "./CampoDeDinheiro";
import { EcoDoValor } from "./EcoDoValor";

interface Mensalidade {
  valorRecorrenteReais: string;
  recorrenciaMeses: string;
}

/** O erro está atrás de "Mais opções": abre, mesmo que a pessoa tenha fechado. */
export function mostrarCamposDaMensalidade(): void {
  document.getElementById("valorRecorrenteReais")?.closest("details")?.setAttribute("open", "");
}

/**
 * A MENSALIDADE (fatia 1 da #3602): o valor por mês e por quantos meses. Fica
 * separada do valor único porque a soma dos dois é o número que ninguém consegue
 * separar depois. É a mesma dupla de campos em criar e em editar.
 */
export function CamposDaMensalidade<T extends Mensalidade>({
  form: formDaTela,
  moeda,
}: {
  form: UseFormReturn<T>;
  moeda: string;
}) {
  const t = useT();
  // Aqui só se usam os dois campos da mensalidade, que todo formulário destes tem.
  const form = formDaTela as unknown as UseFormReturn<Mensalidade>;
  const { errors } = form.formState;
  return (
    <>
      <div>
        <Campo nome={t("Valor por mês, se for recorrente")} para="valorRecorrenteReais">
          <CampoDeDinheiro
            id="valorRecorrenteReais"
            moeda={moeda}
            aria-invalid={errors.valorRecorrenteReais ? true : undefined}
            {...form.register("valorRecorrenteReais")}
          />
        </Campo>
        <EcoDoValor control={form.control} moeda={moeda} campo="valorRecorrenteReais" />
        {errors.valorRecorrenteReais && (
          <p role="alert" className="mt-1 text-sm text-error-fg">
            {errors.valorRecorrenteReais.message}
          </p>
        )}
      </div>
      <Campo
        nome={t("Por quantos meses")}
        para="recorrenciaMeses"
        ajuda={
          errors.recorrenciaMeses && (
            <span role="alert" className="text-error-fg">
              {errors.recorrenciaMeses.message}
            </span>
          )
        }
      >
        <input
          id="recorrenciaMeses"
          inputMode="numeric"
          className={CAMPO}
          aria-invalid={errors.recorrenciaMeses ? true : undefined}
          placeholder={t("Sem prazo")}
          {...form.register("recorrenciaMeses")}
        />
      </Campo>
    </>
  );
}

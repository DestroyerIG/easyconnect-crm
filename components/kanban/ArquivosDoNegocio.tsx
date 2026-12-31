"use client";

import Link from "next/link";

import type { CustomFieldDef } from "@/components/contacts/CustomFieldsEditor";
import { QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { useT } from "@/hooks/i18n/useT";

import { FileUploadCustomField } from "./FileUploadCustomField";

/** Os arquivos do negócio moram nos campos do tipo arquivo do funil: um grupo por campo. */
export function ArquivosDoNegocio({
  leadId,
  campos,
  podeEditar,
  podeConfigurar,
}: {
  leadId: string;
  campos: readonly CustomFieldDef[];
  podeEditar: boolean;
  podeConfigurar: boolean;
}) {
  const t = useT();
  const deArquivo = campos.filter((c) => c.type === "file");
  return (
    <QuadroDaTela titulo={t("Arquivos")} data-testid="arquivos-do-negocio">
      {deArquivo.length === 0 ? (
        <p className="text-text-muted">
          {t("Este funil ainda não tem um campo de arquivo. Crie um em Etapas do funil para guardar documentos aqui.")}{" "}
          {podeConfigurar && (
            <Link href="/app/settings/tenant/pipelines" className="font-semibold text-cta-forte underline underline-offset-4">
              {t("Abrir etapas do funil")}
            </Link>
          )}
        </p>
      ) : (
        <div className="grid gap-5">
          {deArquivo.map((c) => (
            <FileUploadCustomField
              key={c.key}
              fieldKey={c.key}
              label={deArquivo.length > 1 || c.required ? c.label : ""}
              required={c.required}
              leadId={leadId}
              disabled={!podeEditar}
            />
          ))}
        </div>
      )}
    </QuadroDaTela>
  );
}

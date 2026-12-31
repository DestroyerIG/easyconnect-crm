"use client";

import { useState } from "react";

import { CAMPO, Campo, MaisOpcoes } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useT } from "@/hooks/i18n/useT";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

const TEXTOS = [
  "legal_name",
  "trade_name",
  "cnpj",
  "industry",
  "email",
  "phone",
  "street",
  "number",
  "complement",
  "district",
  "city",
  "state",
  "zip_code",
] as const;

export type FormDaEmpresa = Record<(typeof TEXTOS)[number] | "employees" | "owner_user_id", string>;

export function formDaEmpresa(empresa: Record<string, unknown> = {}): FormDaEmpresa {
  const texto = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
  return Object.fromEntries(
    [...TEXTOS, "employees", "owner_user_id"].map((c) => [c, texto(empresa[c])]),
  ) as FormDaEmpresa;
}

/** O formulário como a API recebe: campo vazio vira `null`, porque o schema recusa `""`. */
export function corpoDaEmpresa(f: FormDaEmpresa): Record<string, unknown> {
  return {
    ...Object.fromEntries(TEXTOS.map((c) => [c, f[c].trim() || null])),
    employees: f.employees ? Number(f.employees) : null,
    owner_user_id: f.owner_user_id || null,
  };
}

/** Os campos da empresa, iguais para criar e para editar. */
export function CamposDaEmpresa({
  valor,
  onChange,
  prefixo,
}: {
  valor: FormDaEmpresa;
  onChange: (f: FormDaEmpresa) => void;
  /** Para os `id` não se repetirem na página. */
  prefixo: string;
}) {
  const t = useT();
  const membros = useAssignableMembers(true).data ?? [];
  const [consultando, setConsultando] = useState(false);
  const [retorno, setRetorno] = useState<{ erro: boolean; texto: string } | null>(null);
  const id = (campo: string) => `${prefixo}-${campo}`;

  const caixa = (campo: keyof FormDaEmpresa, maxLength: number, extra: React.ComponentProps<"input"> = {}) => (
    <input
      id={id(campo)}
      className={CAMPO}
      value={valor[campo]}
      maxLength={maxLength}
      onChange={(e) => onChange({ ...valor, [campo]: e.target.value })}
      {...extra}
    />
  );

  /** Só lê (#1937): a Receita preenche o formulário e quem cria revisa. */
  async function consultar() {
    setConsultando(true);
    setRetorno(null);
    const res = await fetch(`/api/v1/companies/lookup?cnpj=${encodeURIComponent(valor.cnpj)}`).catch(() => null);
    const json = await res?.json().catch(() => null);
    setConsultando(false);
    if (!res?.ok) {
      setRetorno({
        erro: true,
        texto: [json?.error?.message ?? t("Não consegui consultar o CNPJ."), json?.error?.details?.dica].filter(Boolean).join(" "),
      });
      return;
    }
    const achado = (json?.data?.fields ?? {}) as Record<string, unknown>;
    const novo = { ...valor, cnpj: (json?.data?.cnpj as string) || valor.cnpj };
    for (const c of TEXTOS) {
      const v = achado[c];
      if (c !== "cnpj" && typeof v === "string" && v) novo[c] = v;
    }
    onChange(novo);
    setRetorno({
      erro: false,
      texto: json?.data?.already_registered
        ? t("Já existe uma empresa com este CNPJ. Confira antes de salvar.")
        : t("Preenchi com os dados públicos. Confira antes de salvar."),
    });
  }

  return (
    <div className="grid gap-4">
      <Campo nome={t("Nome")} para={id("trade_name")}>
        {caixa("trade_name", 500)}
      </Campo>
      <Campo nome="CNPJ" para={id("cnpj")} opcional>
        <div className="flex gap-2">
          {caixa("cnpj", 32, { placeholder: "00.000.000/0000-00" })}
          <Button
            type="button"
            variant="outline"
            className="flex-none"
            disabled={consultando || !valor.cnpj.trim()}
            onClick={() => void consultar()}
          >
            {consultando ? t("Consultando…") : t("Consultar")}
          </Button>
        </div>
        {retorno ? (
          <p role={retorno.erro ? "alert" : "status"} className={retorno.erro ? "mt-1.5 text-sm text-error-fg" : "mt-1.5 text-sm text-text-muted"}>
            {retorno.texto}
          </p>
        ) : null}
      </Campo>
      <Campo nome={t("Cidade")} para={id("city")}>
        {caixa("city", 120)}
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo nome={t("Setor")} para={id("industry")}>
          {caixa("industry", 120, { placeholder: t("Ex.: construção") })}
        </Campo>
        <Campo nome={t("Quantas pessoas")} para={id("employees")}>
          <input
            id={id("employees")}
            className={CAMPO}
            inputMode="numeric"
            value={valor.employees}
            maxLength={7}
            onChange={(e) => onChange({ ...valor, employees: e.target.value.replace(/\D/g, "").replace(/^0+/, "") })}
          />
        </Campo>
      </div>
      <Campo nome={t("Responsável")} para={id("owner_user_id")}>
        <select
          id={id("owner_user_id")}
          className={CAMPO}
          value={valor.owner_user_id}
          onChange={(e) => onChange({ ...valor, owner_user_id: e.target.value })}
        >
          <option value="">{t("Ninguém ainda")}</option>
          {valor.owner_user_id && !membros.some((m) => m.user_id === valor.owner_user_id) ? (
            <option value={valor.owner_user_id}>{t("Saiu da equipe ou só lê")}</option>
          ) : null}
          {membros.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {rotuloDoMembro(m, t)}
            </option>
          ))}
        </select>
      </Campo>
      <MaisOpcoes testId={id("mais")}>
        <Campo nome={t("Razão social")} para={id("legal_name")}>
          {caixa("legal_name", 500)}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo nome={t("E-mail")} para={id("email")}>
            {caixa("email", 254, { type: "email" })}
          </Campo>
          <Campo nome={t("Telefone")} para={id("phone")}>
            {caixa("phone", 40, { inputMode: "tel" })}
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Campo nome={t("Rua")} para={id("street")}>
            {caixa("street", 300)}
          </Campo>
          <Campo nome={t("Número")} para={id("number")}>
            {caixa("number", 40)}
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo nome={t("Complemento")} para={id("complement")}>
            {caixa("complement", 120)}
          </Campo>
          <Campo nome={t("Bairro")} para={id("district")}>
            {caixa("district", 120)}
          </Campo>
          <Campo nome={t("Estado")} para={id("state")}>
            {caixa("state", 2, { placeholder: "PB" })}
          </Campo>
          <Campo nome="CEP" para={id("zip_code")}>
            {caixa("zip_code", 16, { inputMode: "numeric" })}
          </Campo>
        </div>
      </MaisOpcoes>
    </div>
  );
}

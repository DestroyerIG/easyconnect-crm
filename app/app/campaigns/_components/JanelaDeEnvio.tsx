"use client";

import { CAMPO, Campo } from "@/components/tela/Campo";
import { useT } from "@/hooks/i18n/useT";

export type HorasDeEnvio = { inicio: string; fim: string };

export function janelaIncompleta({ inicio, fim }: HorasDeEnvio) {
  return (inicio === "") !== (fim === "");
}

const horas = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => String(de + i));

/** Das e até: hora cheia, que é o que a campanha guarda. Em branco, vale o horário do número. */
export function JanelaDeEnvio({
  prefixo,
  valor,
  onChange,
}: {
  prefixo: string;
  valor: HorasDeEnvio;
  onChange: (horas: HorasDeEnvio) => void;
}) {
  const t = useT();
  const incompleta = janelaIncompleta(valor);
  const ajuda = `${prefixo}-ajuda`;

  const campo = (qual: "inicio" | "fim", nome: string, opcoes: string[]) => (
    <Campo nome={nome} para={`${prefixo}-${qual}`}>
      <select
        id={`${prefixo}-${qual}`}
        className={CAMPO}
        value={valor[qual]}
        aria-describedby={ajuda}
        aria-invalid={incompleta && valor[qual] === ""}
        onChange={(e) => onChange({ ...valor, [qual]: e.target.value })}
      >
        <option value="">{t("O horário do número")}</option>
        {opcoes.map((h) => (
          <option key={h} value={h}>
            {`${h.padStart(2, "0")}:00`}
          </option>
        ))}
      </select>
    </Campo>
  );

  return (
    <>
      {campo("inicio", t("Das"), horas(0, 23))}
      {campo("fim", t("Até"), horas(1, 24))}
      <p id={ajuda} className="-mt-2 text-sm text-text-muted">
        {t("Vale todos os dias e não marca quando a campanha começa.")}{" "}
        <span className={incompleta ? "font-semibold text-error-fg" : undefined}>
          {t("Preencha as duas horas ou deixe ambas em branco.")}
        </span>
      </p>
    </>
  );
}

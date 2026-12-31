/** Quanto já foi, de 0 a 1: a barra fina e a porcentagem do lado. */
export function Medidor({ valor, descricao }: { valor: number; descricao: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, valor)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={descricao}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className="flex min-w-[110px] items-center gap-2 max-md:w-[150px]"
    >
      <span className="h-2 flex-1 overflow-hidden rounded-[4px_0_4px_0] bg-surface-3">
        <span className="block h-full bg-cta" style={{ width: `${pct}%` }} />
      </span>
      <b className="font-display text-base leading-none font-semibold tabular-nums">{pct}%</b>
    </div>
  );
}

/** Números lado a lado como barras: a maior ocupa a largura toda. */
export function BarrasDoResultado({ linhas }: { linhas: readonly { nome: string; valor: number }[] }) {
  const maior = Math.max(1, ...linhas.map((l) => l.valor));
  return (
    <dl className="m-0 grid gap-[9px]">
      {linhas.map((l) => (
        <div key={l.nome} className="grid grid-cols-[96px_1fr_auto] items-center gap-3.5 text-sm md:grid-cols-[minmax(90px,170px)_1fr_auto] md:text-base">
          <dt>{l.nome}</dt>
          <dd aria-hidden className="m-0">
            <span
              className="block h-[22px] rounded-[0_3px_9px_0] bg-cta"
              style={{ width: `${(l.valor / maior) * 100}%` }}
            />
          </dd>
          <dd className="m-0 font-display text-[17px] leading-none font-semibold tabular-nums">{l.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * O BOTÃO CONFIRMAR DA AGENDA É ALCANÇÁVEL EM JANELA BAIXA — cerca de FORMA.
 *
 * O defeito: de `lg` para cima o Sheet de "Novo agendamento" era
 * `lg:overflow-hidden`, e o painel de marcar só ganhava a altura que o
 * formulário acima dele deixava (`lg:flex-1 lg:min-h-0`). O formulário cresceu
 * (vínculo, tipos, convidado, endereço, observação) e, em janela larga e baixa,
 * sobra uma fresta — ou nada. O Sheet cortava horários e o Confirmar EM
 * SILÊNCIO: sem barra de rolagem, sem como chegar.
 *
 * Como na cerca irmã (`agenda-lista-de-horarios-nao-estica.test.ts`), isto lê o
 * código-fonte e NÃO mede pixel: o jsdom não faz layout. A prova de tela é do
 * `tests/e2e/agenda-painel-cabe-na-tela.spec.ts`. A forma basta porque o
 * defeito É uma forma, e das que passam por typecheck, lint e suíte sem um
 * arranhão: duas classes de CSS.
 *
 * As duas metades são necessárias, e cada uma reprova a `main` de antes:
 *   1. o Sheet ROLA em todo breakpoint — sem isso o excedente é cortado;
 *   2. o painel NÃO encolhe para caber — sem isso o Sheet rolável não tem o
 *      que rolar: o painel é espremido até a fresta e o `overflow-hidden` DELE
 *      corta o Confirmar por dentro.
 */

const RAIZ = process.cwd();
const FONTE = fs.readFileSync(path.join(RAIZ, "app", "app", "agenda", "_client.tsx"), "utf8");

/** O `className` literal logo depois de `ancora` no fonte (até 400 caracteres). */
function classesApos(ancora: number): string {
  if (ancora < 0) return "";
  return /className="([^"]+)"/.exec(FONTE.slice(ancora, ancora + 400))?.[1] ?? "";
}

/**
 * O modal de marcar é o que envolve o `PainelDeMarcacao`, não o de cancelar.
 * EasyConnect: a rolagem deixou de ser escrita em cada tela e mora na moldura
 * única das janelas (`components/ui/dialog.tsx`). A regra é a mesma.
 */
const MOLDURA = /"(ds-modal [^"]+)"/.exec(
  fs.readFileSync(path.join(RAIZ, "components", "ui", "dialog.tsx"), "utf8"),
)?.[1];
const posPainel = FONTE.indexOf("<PainelDeMarcacao");
const classesDaJanela = classesApos(FONTE.lastIndexOf("<DialogContent", posPainel));
const DESLIGA_A_ROLAGEM = /(^|\s)([a-z0-9-]+:)*(overflow(-y)?-(hidden|clip|visible)|max-h-none)(\s|$)/;

describe("o Confirmar da Agenda é alcançável em janela baixa", () => {
  it("CONTROLE: a janela de marcar e a moldura foram encontradas", () => {
    expect(posPainel).toBeGreaterThan(0);
    expect(classesDaJanela.length).toBeGreaterThan(0);
    expect(MOLDURA).toBeTruthy();
  });

  it("⛔ a moldura cabe na tela e rola na vertical", () => {
    expect(MOLDURA!.split(/\s+/)).toContain("overflow-y-auto");
    expect(MOLDURA).toMatch(/(^|\s)max-h-\[calc\(100dvh/);
    expect(MOLDURA).not.toMatch(DESLIGA_A_ROLAGEM);
  });

  it("⛔ a janela de marcar não desliga a rolagem em nenhum breakpoint", () => {
    expect(classesDaJanela).not.toMatch(DESLIGA_A_ROLAGEM);
  });

  it("⛔ o painel tem a altura do conteúdo — não encolhe até a fresta", () => {
    const entre = FONTE.slice(FONTE.lastIndexOf("<div", posPainel), posPainel);
    expect(entre).not.toMatch(/flex-1|min-h-0|overflow-hidden/);
  });
});

import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * A LISTA DE HORÁRIOS ROLA EM VEZ DE ESTICAR A JANELA — medido numa instalação
 * real em 2026-09-12, e a cerca que impede o defeito de voltar.
 *
 * ## O que esta cerca é, e o que ela NÃO é
 *
 * É cerca de FORMA: lê o código-fonte e exige a presença do que conserta. Não
 * prova comportamento — não abre o modal, não mede pixel. A prova de verdade é
 * pela tela, e ela é do `tests/e2e/` e de quem opera.
 *
 * Existe assim mesmo porque o defeito é do tipo que passa por typecheck, lint e
 * pela suíte inteira sem um arranhão: uma classe de CSS ausente. Nenhum gate
 * deste repositório olhava para ela, e o defeito chegou à instalação de um
 * cliente. Aqui a forma BASTA porque o que se vigia É uma forma: os
 * horários lado a lado, quebrando linha.
 *
 * EasyConnect: a lista deixou de ser UMA COLUNA (um horário por linha, com teto
 * e rolagem própria) e virou botões lado a lado, como no protótipo. Trinta
 * horários ocupam seis linhas, e quem rola é a janela (ver
 * `agenda-confirmar-alcancavel.test.ts`).
 *
 * ⚠️ O OUTRO defeito daquela mesma tela — "Novo agendamento" abrindo com o
 * cliente da vez anterior — TAMBÉM tinha uma cerca de texto aqui, e ela foi
 * removida: exigia `setContactId("")` no `_client.tsx`, ficou verde e o produto
 * quebrou (o `e2e` reprovou com `contact_id: null`). Cercar comportamento com
 * texto de código cimenta uma implementação e não vigia nada. Foi trocada por
 * `tests/unit/agenda-vinculo-da-marcacao.test.tsx`, que exerce a regra nos dois
 * sentidos.
 */

const RAIZ = process.cwd();

describe("a lista de horários quebra linha em vez de esticar a janela", () => {
  const FONTE = fs.readFileSync(
    path.join(RAIZ, "components", "agenda", "PainelDeMarcacao.tsx"),
    "utf8",
  );

  /** A linha de classes da lista, achada pelo `data-testid` que a nomeia. */
  const classes = (() => {
    const i = FONTE.indexOf('data-testid="lista-de-horarios"');
    if (i < 0) return "";
    const trecho = FONTE.slice(i, i + 400);
    return /className=\{?"([^"]+)"/.exec(trecho)?.[1] ?? "";
  })();

  it("CONTROLE: as classes da lista foram encontradas", () => {
    expect(classes.length).toBeGreaterThan(10);
  });

  it("⛔ os horários ficam lado a lado e quebram linha", () => {
    expect(classes.split(/\s+/)).toEqual(expect.arrayContaining(["flex", "flex-wrap"]));
    expect(classes).not.toMatch(/flex-col|(^|\s)grid(\s|$)/);
  });

  it("⛔ não há um segundo rolador dentro da janela — ele prende o dedo no celular", () => {
    expect(classes).not.toMatch(/overflow-y|max-h-/);
  });
});

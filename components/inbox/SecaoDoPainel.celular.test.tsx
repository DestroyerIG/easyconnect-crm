import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SecaoDoPainel, SecoesDoPainelProvider } from "./SecaoDoPainel";

/**
 * A FICHA AO LADO DA CONVERSA: o que serve a toda conversa nasce aberto e o resto
 * nasce recolhido, igual no celular e no computador. A escolha fica lembrada.
 */
function montar() {
  render(
    <SecoesDoPainelProvider>
      <SecaoDoPainel id="contato" titulo="Contato">
        <p>corpo do contato</p>
      </SecaoDoPainel>
      <SecaoDoPainel id="atividade" titulo="Atividade">
        <p>corpo do atividade</p>
      </SecaoDoPainel>
    </SecoesDoPainelProvider>,
  );
}

describe("seções da ficha", () => {
  it("Contato nasce aberta; Atividade nasce recolhida", () => {
    montar();
    expect(screen.getByRole("button", { name: "Contato" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Atividade" }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("corpo do atividade").closest("[hidden]")).not.toBeNull();
  });

  it("um toque abre a secundária, e a escolha fica lembrada", () => {
    window.localStorage.clear();
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Atividade" }));
    expect(screen.getByRole("button", { name: "Atividade" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("corpo do atividade").closest("[hidden]")).toBeNull();
    expect(JSON.parse(window.localStorage.getItem("inbox_secoes_fechadas") ?? "[]")).toEqual(["+atividade"]);
  });
});

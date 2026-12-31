import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ContatosParaEscolher } from "@/components/contacts/ContatosParaEscolher";
import type { Contact } from "@/lib/types/contacts";
import { contrasteNoTema, tokenDaClasse } from "@/tests/setup/contraste-do-utilitario";

const contato = (id: string, name: string) =>
  ({ id, name, display_name: null, phone_number: "+5519936197571", email: null, tags: [] }) as unknown as Contact;
const DOIS = [contato("c-1", "Web Speed"), contato("c-2", "Outro Contato")];

// #2484 — a lista de "Vários contatos de uma vez". Quem guarda a seleção é a página.
describe("ContatosParaEscolher", () => {
  it("a caixa diz o que a página marcou, e o clique alterna o contato certo", async () => {
    const aoAlternar = vi.fn();
    render(<ContatosParaEscolher contacts={DOIS} selecionados={new Set(["c-1"])} aoAlternar={aoAlternar} />);
    expect(screen.getByRole("checkbox", { name: "Selecionar contato Web Speed" })).toBeChecked();
    const outro = screen.getByRole("checkbox", { name: "Selecionar contato Outro Contato" });
    expect(outro).not.toBeChecked();
    await userEvent.click(outro);
    expect(aoAlternar).toHaveBeenCalledWith("c-2");
  });

  it("a borda da caixa desmarcada passa 3:1 contra a linha nos dois temas (WCAG 1.4.11)", () => {
    const { container } = render(
      <ContatosParaEscolher contacts={DOIS} selecionados={new Set()} aoAlternar={vi.fn()} />,
    );
    const borda = tokenDaClasse(container.querySelector("[data-caixa]")!.className, "border");
    for (const tema of ["claro", "escuro"] as const) {
      expect(contrasteNoTema(borda, "surface", tema), `${borda} no ${tema}`).toBeGreaterThanOrEqual(3);
    }
  });
});

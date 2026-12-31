/**
 * A barra de ações do lote da tela de Contatos (#2484, fatia F3).
 *
 * O que este teste prende:
 *
 * 1. Sem seleção as ações ficam DESLIGADAS. A barra só existe na tela "Vários
 *    contatos de uma vez", então ela pode ficar à vista antes da primeira marca.
 * 2. Cada ação delega o que a barra tem em mãos — a barra não sabe de ids nem
 *    de organização: ela só escolhe a ação e passa os parâmetros.
 * 3. O "Mudar responsável" escolhe o dono e devolve o `user_id` — quem monta o
 *    lote manda para a rota, que valida o dono um a um (o mesmo contrato da
 *    rota individual de carteira).
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { BarraDeContatosEmLote } from "./BarraDeContatosEmLote";

vi.mock("@/hooks/auth/AuthProvider", () => ({ useActiveOrg: () => ({ orgId: "org-1" }) }));
vi.mock("@/hooks/contacts/useContactTagVocabulary", () => ({
  useContactTagVocabulary: () => ({ data: ["vip"] }),
}));
const campos = vi.hoisted(() => ({ lista: [] as { key: string; label: string }[] }));
vi.mock("@/hooks/contacts/useCamposDeContatoDaOrg", () => ({
  useCamposDeContatoDaOrg: () => ({ data: campos.lista }),
}));

vi.mock("@/hooks/inbox/useAssignableMembers", () => ({
  useAssignableMembers: () => ({
    data: [{ user_id: "user-dono-1", role: "agent", full_name: "Bruno" }],
    isLoading: false,
  }),
}));

function mao() {
  return {
    onAdicionarEtiqueta: vi.fn(),
    onRemoverEtiqueta: vi.fn(),
    onMudarResponsavel: vi.fn(),
    onPreencherCampo: vi.fn(),
    onLimpar: vi.fn(),
  };
}

describe("BarraDeContatosEmLote", () => {
  it("sem seleção, as ações ficam desligadas", () => {
    render(<BarraDeContatosEmLote quantidade={0} pendente={false} {...mao()} />);
    for (const id of ["lote-etiquetar", "lote-mudar-responsavel", "lote-preencher-campo"]) {
      expect(screen.getByTestId(id), id).toBeDisabled();
    }
  });

  it("com 3 selecionados, a barra aparece com a contagem", () => {
    render(<BarraDeContatosEmLote quantidade={3} pendente={false} {...mao()} />);
    expect(screen.getByTestId("barra-de-contatos-em-lote")).toBeInTheDocument();
    expect(screen.getByText("3 selecionados")).toBeInTheDocument();
  });

  it("com 1 selecionado, a contagem fala no singular", () => {
    render(<BarraDeContatosEmLote quantidade={1} pendente={false} {...mao()} />);
    expect(screen.getByText("1 selecionado")).toBeInTheDocument();
  });

  it("adicionar etiqueta: escreve, confirma e delega a etiqueta aparada", async () => {
    const user = userEvent.setup();
    const h = mao();
    render(<BarraDeContatosEmLote quantidade={2} pendente={false} {...h} />);

    await user.click(screen.getByTestId("lote-etiquetar"));
    await user.type(screen.getByTestId("lote-tag-input"), "  atraso  ");
    await user.click(screen.getByTestId("lote-tag-confirmar"));

    expect(h.onAdicionarEtiqueta).toHaveBeenCalledWith("atraso");
    // O diálogo fecha e o campo esvazia: a próxima ação não herda a anterior.
    expect(screen.queryByTestId("lote-tag-confirmar")).toBeNull();
  });

  it("remover etiqueta delega pelo caminho do remover, e não do adicionar", async () => {
    const user = userEvent.setup();
    const h = mao();
    render(<BarraDeContatosEmLote quantidade={1} pendente={false} {...h} />);

    await user.click(screen.getByTestId("lote-etiquetar"));
    await user.click(screen.getByRole("button", { name: "Tirar" }));
    await user.type(screen.getByTestId("lote-tag-input"), "vip");
    await user.click(screen.getByTestId("lote-tag-confirmar"));

    expect(h.onRemoverEtiqueta).toHaveBeenCalledWith("vip");
    expect(h.onAdicionarEtiqueta).not.toHaveBeenCalled();
  });

  it("mudar responsável: sem destino o confirmar fica desligado; escolhido, devolve o user_id", async () => {
    const user = userEvent.setup();
    const h = mao();
    render(<BarraDeContatosEmLote quantidade={2} pendente={false} {...h} />);

    await user.click(screen.getByTestId("lote-mudar-responsavel"));
    expect(screen.getByTestId("lote-responsavel-confirmar")).toBeDisabled();

    await user.selectOptions(screen.getByLabelText("Para quem"), "Bruno");
    await user.click(screen.getByTestId("lote-responsavel-confirmar"));

    expect(h.onMudarResponsavel).toHaveBeenCalledWith("user-dono-1");
  });

  it("sem onMudarResponsavel (papel abaixo de manager), o botão não aparece", () => {
    const h = { ...mao(), onMudarResponsavel: undefined };
    render(<BarraDeContatosEmLote quantidade={2} pendente={false} {...h} />);

    expect(screen.getByTestId("lote-etiquetar")).toBeInTheDocument();
    expect(screen.queryByTestId("lote-mudar-responsavel")).toBeNull();
  });

  it("preencher campo personalizado: chave e valor juntos; sem chave, desligado", async () => {
    const user = userEvent.setup();
    const h = mao();
    render(<BarraDeContatosEmLote quantidade={1} pendente={false} {...h} />);

    await user.click(screen.getByTestId("lote-preencher-campo"));
    expect(screen.getByTestId("lote-campo-confirmar")).toBeDisabled();

    await user.type(screen.getByTestId("lote-campo-chave"), "Andamento");
    await user.type(screen.getByTestId("lote-campo-valor"), "contrato enviado");
    await user.click(screen.getByTestId("lote-campo-confirmar"));

    expect(h.onPreencherCampo).toHaveBeenCalledWith("Andamento", "contrato enviado");
  });

  it("com campos cadastrados, a pessoa escolhe pelo nome e vai a chave", async () => {
    campos.lista = [{ key: "convenio", label: "Convênio" }];
    const user = userEvent.setup();
    const h = mao();
    render(<BarraDeContatosEmLote quantidade={2} pendente={false} {...h} />);

    await user.click(screen.getByTestId("lote-preencher-campo"));
    expect(screen.queryByTestId("lote-campo-chave")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Campo"), "Convênio");
    await user.type(screen.getByTestId("lote-campo-valor"), "Unimed");
    await user.click(screen.getByTestId("lote-campo-confirmar"));

    expect(h.onPreencherCampo).toHaveBeenCalledWith("convenio", "Unimed");
    campos.lista = [];
  });

  it("limpar seleção delega sem abrir diálogo nenhum", async () => {
    const user = userEvent.setup();
    const h = mao();
    render(<BarraDeContatosEmLote quantidade={4} pendente={false} {...h} />);

    await user.click(screen.getByTestId("lote-limpar"));

    expect(h.onLimpar).toHaveBeenCalledTimes(1);
    expect(h.onAdicionarEtiqueta).not.toHaveBeenCalled();
  });

  it("com o lote pendente, as ações ficam desligadas", () => {
    render(<BarraDeContatosEmLote quantidade={2} pendente {...mao()} />);
    expect(screen.getByTestId("lote-etiquetar")).toBeDisabled();
    expect(screen.getByTestId("lote-preencher-campo")).toBeDisabled();
  });
});

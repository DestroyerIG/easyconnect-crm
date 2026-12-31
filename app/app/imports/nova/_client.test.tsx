import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u-1", is_platform_admin: false }, activeOrg: { id: "o-1", role: "agent" } }),
}));

import { ImportarPlanilha } from "./_client";

afterEach(() => vi.unstubAllGlobals());

it("confere ao escolher, refaz a conta ao trocar a coluna e só grava no botão", async () => {
  const pedidos: FormData[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: { body: FormData }) => {
      pedidos.push(init.body);
      const mapa = init.body.get("mapping") as string | null;
      if (init.body.get("previa") !== "true")
        return { ok: true, json: async () => ({ data: { batch_id: "b-1", successful_rows: 3, carteira: { falhas: 0 } } }) };
      return {
        ok: true,
        json: async () => ({
          data: {
            previa: {
              total: 4, novas: mapa?.includes("Origem") ? 1 : 3, anexadas: 0, ja_existem: 1, conflitos: 0, repetidas: 0,
              sem_telefone: 0, invalidas: 0, invalidas_por_causa: { cnpj: 0, telefone: 0, vazia: 0 },
            },
            headers: ["Nome", "Celular", "Origem"],
            suggested_mapping: { person_name: "Nome", phone: "Celular" },
            linhas_fora: [],
          },
        }),
      };
    }),
  );
  const user = userEvent.setup();
  render(<ImportarPlanilha />);
  expect(screen.getByRole("button", { name: "Importar" })).toBeDisabled();

  await user.upload(screen.getByLabelText("Arquivo"), new File(["x"], "feira.csv", { type: "text/csv" }));
  expect(await screen.findByRole("button", { name: "Importar 3 linhas" })).toBeEnabled();
  expect(pedidos).toHaveLength(1);

  // "Origem" assume o nome: a coluna "Nome" deixa de ir para o mesmo campo.
  await user.selectOptions(screen.getByLabelText("Origem"), "person_name");
  expect(await screen.findByRole("button", { name: "Importar 1 linha" })).toBeEnabled();
  expect(JSON.parse(pedidos[1]!.get("mapping") as string)).toEqual({ phone: "Celular", person_name: "Origem" });
  expect(screen.getByLabelText("Nome")).toHaveValue("");

  await user.type(screen.getByLabelText(/Etiqueta para todos/), "feira");
  expect(pedidos.every((p) => p.get("previa") === "true")).toBe(true);
  await user.click(screen.getByRole("button", { name: "Importar 1 linha" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/app/imports/b-1"));
  const gravou = pedidos.at(-1)!;
  expect(gravou.get("previa")).toBeNull();
  expect(gravou.get("etiqueta")).toBe("feira");
  expect(gravou.get("dono_user_id")).toBe("u-1");
});

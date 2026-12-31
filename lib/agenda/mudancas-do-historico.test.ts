import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { resumirMudancas } from "./mudancas-do-historico";

const ev = (event_type: string, autor: string, inicio?: string) => ({
  event_type: `appointment.${event_type}`,
  payload: { appointment_id: "a", autor, inicio },
});

describe("resumirMudancas", () => {
  it("diz quem mudou por último e o horário de antes", () => {
    expect(resumirMudancas([ev("created", "user", "T1"), ev("rescheduled", "ai", "T2")])).toEqual({
      a: { quem: "ia", antes: "T1" },
    });
  });

  it("cancelar depois de remarcar guarda o horário de antes, com quem cancelou", () => {
    expect(
      resumirMudancas([ev("created", "ai", "T1"), ev("rescheduled", "user", "T2"), ev("cancelled", "contact", "T2")]).a,
    ).toEqual({ quem: "cliente", antes: "T1" });
  });

  it("evento esvaziado ou sem horário não inventa nada", () => {
    expect(resumirMudancas([{ event_type: "appointment.created", payload: {} }])).toEqual({});
    expect(resumirMudancas([ev("rescheduled", "user", "T2")]).a).toEqual({ quem: "equipe", antes: null });
    expect(resumirMudancas([ev("created", "google_sync", "T1")]).a).toEqual({ quem: "sistema", antes: null });
  });
});

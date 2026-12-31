import { describe, expect, it } from "vitest";

import { snoozeSchema } from "@/lib/schemas/snooze";

describe("snoozeSchema", () => {
  it("aceita duration_hours 1, 3 e 24", () => {
    expect(snoozeSchema.safeParse({ duration_hours: 1 }).success).toBe(true);
    expect(snoozeSchema.safeParse({ duration_hours: 3 }).success).toBe(true);
    expect(snoozeSchema.safeParse({ duration_hours: 24 }).success).toBe(true);
  });
  it("rejeita valores fora do enum fechado", () => {
    expect(snoozeSchema.safeParse({ duration_hours: 0 }).success).toBe(false);
    expect(snoozeSchema.safeParse({ duration_hours: 5 }).success).toBe(false);
    expect(snoozeSchema.safeParse({ duration_hours: -1 }).success).toBe(false);
  });
  it("rejeita string em vez de number", () => {
    expect(snoozeSchema.safeParse({ duration_hours: "1" }).success).toBe(false);
  });
  it("aceita um instante futuro com fuso, e só até um ano", () => {
    const daqui = (ms: number) => ({ until: new Date(Date.now() + ms).toISOString() });
    expect(snoozeSchema.safeParse(daqui(3600_000)).success).toBe(true);
    expect(snoozeSchema.safeParse(daqui(-1000)).success).toBe(false);
    expect(snoozeSchema.safeParse(daqui(400 * 24 * 3600_000)).success).toBe(false);
    expect(snoozeSchema.safeParse({ until: "2099-01-01T08:00" }).success).toBe(false);
  });
  it("não aceita as duas formas juntas", () => {
    expect(snoozeSchema.safeParse({ duration_hours: 1, until: new Date(Date.now() + 9e5).toISOString() }).success).toBe(false);
  });
});

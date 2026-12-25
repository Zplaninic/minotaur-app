import { afterEach, describe, expect, it, vi } from "vitest";
import { createApiClient } from "./apiClient.js";
import { fetchTrainers } from "./team.js";

const api = createApiClient("/api");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchTrainers", () => {
  it("keeps the trainers of the team, who can own groups", async () => {
    const person = { name: "Ana", surname: "Horvat", email: "ana@example.com" };
    const team = { items: [{ id: "1", role: "admin", ...person }, { id: "2", role: "trainer", ...person }] };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(team)));
    await expect(fetchTrainers(api)).resolves.toEqual({ items: [team.items[1]] });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { createApiClient } from "./apiClient.js";
import { fetchTeam } from "./team.js";

const api = createApiClient("/api");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchTeam", () => {
  it("returns the trainers and the admins, who can own groups", async () => {
    const person = { name: "Ana", surname: "Horvat", email: "ana@example.com" };
    const team = { items: [{ id: "1", role: "admin", ...person }, { id: "2", role: "trainer", ...person }] };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(team)));
    await expect(fetchTeam(api)).resolves.toEqual(team);
  });
});

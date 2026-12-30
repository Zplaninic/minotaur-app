import { errorResponse, memberEmailsResponse } from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createOrg, loggedInAs, resetDb } from "../../test/db.js";
import { buildServer } from "../server.js";

let app: FastifyInstance;
let orgId: string;

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  orgId = await createOrg(app.db);
});

afterAll(async () => {
  await app.close();
});

const get = (query: string, headers: Record<string, string> = {}) =>
  app.inject({ method: "GET", url: `/members/emails?${query}`, headers });

describe("GET /members/emails", () => {
  it("answers an admin", async () => {
    const response = await get("payment=all&month=2026-12", await loggedInAs(app.db, orgId, "admin"));
    expect(response.statusCode).toBe(200);
    expect(memberEmailsResponse.parse(response.json())).toEqual({ memberCount: 0, emails: [], membersWithoutEmail: [] });
  });

  it("rejects a missing month, a month with overdue, and an unknown filter", async () => {
    const headers = await loggedInAs(app.db, orgId, "admin");
    for (const query of ["payment=unpaid", "payment=overdue&month=2026-12", "payment=paid&month=2026-12", ""]) {
      const response = await get(query, headers);
      expect(response.statusCode).toBe(400);
      expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
    }
  });

  it("answers NOT_FOUND for an unknown group", async () => {
    const response = await get("payment=overdue&groupId=999999", await loggedInAs(app.db, orgId, "admin"));
    expect(response.statusCode).toBe(404);
  });

  it("is closed to trainers, climbers and logged-out callers", async () => {
    expect((await get("payment=overdue", await loggedInAs(app.db, orgId, "trainer"))).statusCode).toBe(403);
    expect((await get("payment=overdue", await loggedInAs(app.db, orgId, "climber"))).statusCode).toBe(403);
    expect((await get("payment=overdue")).statusCode).toBe(401);
  });
});

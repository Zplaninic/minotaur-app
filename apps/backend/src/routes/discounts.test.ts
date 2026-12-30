import { discountResponse, errorResponse, listDiscountsResponse } from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type AuthHeaders, createOrg, LOGGED_OUT, loggedInAs, resetDb } from "../../test/db.js";
import { buildServer } from "../server.js";
import { systemActor } from "../services/audit.js";
import { createDiscount } from "../services/discounts.js";

let app: FastifyInstance;
let orgId: string;
let admin: AuthHeaders;

const family = { name: "Family, 2 members", percent: 10 };

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  orgId = await createOrg(app.db);
  admin = await loggedInAs(app.db, orgId, "admin");
});

afterAll(async () => {
  await app.close();
});

const call = (method: "GET" | "POST" | "PUT", url: string, payload?: object, headers = admin) =>
  app.inject({ method, url, headers, ...(payload ? { payload } : {}) });

describe("/discounts", () => {
  it("lets an admin add, edit and list discounts", async () => {
    const created = await call("POST", "/discounts", family);
    expect(created.statusCode).toBe(201);
    const { id } = discountResponse.parse(created.json());

    const updated = await call("PUT", `/discounts/${id}`, { ...family, percent: 15 });
    expect(updated.statusCode).toBe(200);
    await call("POST", "/discounts", { name: "Employee", percent: 100 });

    const { items } = listDiscountsResponse.parse((await call("GET", "/discounts")).json());
    expect(items.map(({ name, percent }) => [name, percent])).toEqual([
      ["Employee", 100],
      ["Family, 2 members", 15],
    ]);
  });

  it.each([
    ["no name", { ...family, name: " " }],
    ["no percent", { name: "Family" }],
    ["zero percent", { ...family, percent: 0 }],
    ["more than 100 percent", { ...family, percent: 101 }],
  ])("rejects %s", async (_label, payload) => {
    const { id } = await createDiscount(app.db, systemActor(Number(orgId)), family);
    for (const response of [await call("POST", "/discounts", payload), await call("PUT", `/discounts/${id}`, payload)]) {
      expect(response.statusCode).toBe(400);
      expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
    }
  });

  it("answers CONFLICT for a name that is taken", async () => {
    await call("POST", "/discounts", family);
    expect((await call("POST", "/discounts", family)).statusCode).toBe(409);
  });

  it("keeps another club's discounts out of reach", async () => {
    const otherOrg = await createOrg(app.db, "Other club");
    const theirs = await createDiscount(app.db, systemActor(Number(otherOrg)), family);
    expect(listDiscountsResponse.parse((await call("GET", "/discounts")).json()).items).toEqual([]);
    expect((await call("PUT", `/discounts/${theirs.id}`, { ...family, percent: 50 })).statusCode).toBe(404);
    expect((await app.db.discount.findUniqueOrThrow({ where: { id: Number(theirs.id) } })).percent).toBe(10);
  });

  it("refuses a trainer and a caller without a session", async () => {
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    for (const [headers, status] of [[trainer, 403], [LOGGED_OUT, 401]] as const) {
      expect((await call("GET", "/discounts", undefined, headers)).statusCode).toBe(status);
      expect((await call("POST", "/discounts", family, headers)).statusCode).toBe(status);
      expect((await call("PUT", "/discounts/1", family, headers)).statusCode).toBe(status);
    }
  });
});

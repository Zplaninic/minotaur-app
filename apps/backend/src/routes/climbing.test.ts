import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  errorResponse,
  holdColorResponse,
  listRouteLogsResponse,
  listRouteSettersResponse,
  listRoutesResponse,
  routeDetailResponse,
  routeLogResponse,
  routeResponse,
} from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authHeaders, createLoginMember, createOrg, createUser, resetDb } from "../../test/db.js";
import { fakeJpeg } from "../../test/jpeg.js";
import { multipartFile } from "../../test/multipart.js";
import { config } from "../config.js";
import { buildServer } from "../server.js";

let app: FastifyInstance;
let trainer: { authorization: string };
let admin: { authorization: string };
let trainerId: string;
let climber: { authorization: string };
let climberId: string;

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  await rm(join(config.UPLOAD_DIR, "routes"), { recursive: true, force: true });
  const orgId = await createOrg(app.db);
  const trainerMember = await createLoginMember(app.db, orgId, "trainer");
  trainer = await authHeaders(app.db, trainerMember.userId);
  trainerId = String(trainerMember.userId);
  admin = await authHeaders(app.db, (await createLoginMember(app.db, orgId, "admin")).userId);
  const climberUser = await createUser(app.db, orgId, "climber");
  climber = await authHeaders(app.db, climberUser.userId);
  climberId = String(climberUser.userId);
});

afterAll(async () => {
  await app.close();
});

const expectError = (response: { statusCode: number; json: () => unknown }, status: number, code: string) => {
  expect(response.statusCode).toBe(status);
  expect(errorResponse.parse(response.json()).code).toBe(code);
};

const routeBody = () => ({ grade: "6b", setterId: trainerId, setOn: "2026-12-17" });

const createRoute = async (): Promise<string> => {
  const response = await app.inject({ method: "POST", url: "/routes", payload: routeBody(), headers: trainer });
  return routeResponse.parse(response.json()).id;
};

const uploadPhoto = (routeId: string, content: Buffer, contentType = "image/jpeg") => {
  const { payload, headers } = multipartFile("photo", "photo.jpg", contentType, content);
  return app.inject({ method: "PUT", url: `/routes/${routeId}/photo`, payload, headers: { ...trainer, ...headers } });
};

describe("hold colors", () => {
  it("adds a color in lowercase", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/hold-colors",
      payload: { name: "Yellow", hex: "#FFD400" },
      headers: trainer,
    });
    expect(response.statusCode).toBe(201);
    expect(holdColorResponse.parse(response.json())).toMatchObject({ name: "Yellow", hex: "#ffd400" });
  });

  it("rejects a color that is not #rrggbb", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/hold-colors",
      payload: { name: "Yellow", hex: "yellow" },
      headers: trainer,
    });
    expectError(response, 400, "VALIDATION_ERROR");
  });

  it("answers CONFLICT for a name already used", async () => {
    const yellow = { name: "Yellow", hex: "#ffd400" };
    await app.inject({ method: "POST", url: "/hold-colors", payload: yellow, headers: trainer });
    const response = await app.inject({ method: "POST", url: "/hold-colors", payload: yellow, headers: trainer });
    expectError(response, 409, "CONFLICT");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expectError(await app.inject({ method: "GET", url: "/hold-colors" }), 401, "UNAUTHORIZED");
  });
});

describe("routes", () => {
  it("creates, lists, edits and strips a route", async () => {
    const created = await app.inject({ method: "POST", url: "/routes", payload: routeBody(), headers: trainer });
    expect(created.statusCode).toBe(201);
    const { id } = routeResponse.parse(created.json());

    const list = await app.inject({ method: "GET", url: "/routes?gradeFrom=6a&gradeTo=6c", headers: admin });
    expect(listRoutesResponse.parse(list.json()).items.map((route) => route.id)).toEqual([id]);

    const edited = await app.inject({
      method: "PUT",
      url: `/routes/${id}`,
      payload: { ...routeBody(), name: "Zimski vjetar", grade: "7a+" },
      headers: trainer,
    });
    expect(routeResponse.parse(edited.json())).toMatchObject({ name: "Zimski vjetar", grade: "7a+" });

    const stripped = await app.inject({ method: "POST", url: `/routes/${id}/strip`, headers: trainer });
    expect(routeResponse.parse(stripped.json()).strippedAt).not.toBeNull();
    const onWall = await app.inject({ method: "GET", url: "/routes", headers: admin });
    expect(listRoutesResponse.parse(onWall.json()).items).toEqual([]);

    const unstripped = await app.inject({ method: "POST", url: `/routes/${id}/unstrip`, headers: trainer });
    expect(routeResponse.parse(unstripped.json()).strippedAt).toBeNull();
  });

  it("answers NOT_FOUND when putting back an unknown route", async () => {
    expectError(await app.inject({ method: "POST", url: "/routes/999999/unstrip", headers: trainer }), 404, "NOT_FOUND");
  });

  it("sorts by grade and rejects an unknown sort", async () => {
    await app.inject({ method: "POST", url: "/routes", payload: { ...routeBody(), grade: "7a" }, headers: trainer });
    await app.inject({ method: "POST", url: "/routes", payload: { ...routeBody(), grade: "4" }, headers: trainer });
    const sorted = await app.inject({ method: "GET", url: "/routes?sort=gradeAsc", headers: admin });
    expect(listRoutesResponse.parse(sorted.json()).items.map((route) => route.grade)).toEqual(["4", "7a"]);
    expectError(await app.inject({ method: "GET", url: "/routes?sort=rating", headers: admin }), 400, "VALIDATION_ERROR");
  });

  it("rejects a grade not on the French scale", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/routes",
      payload: { ...routeBody(), grade: "V4" },
      headers: trainer,
    });
    expectError(response, 400, "VALIDATION_ERROR");
  });

  it("rejects an unknown grade filter", async () => {
    expectError(await app.inject({ method: "GET", url: "/routes?gradeFrom=11", headers: admin }), 400, "VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for an unknown route", async () => {
    expectError(await app.inject({ method: "GET", url: "/routes/999999", headers: admin }), 404, "NOT_FOUND");
  });

  it("lists the setters", async () => {
    const response = await app.inject({ method: "GET", url: "/routes/setters", headers: trainer });
    expect(listRouteSettersResponse.parse(response.json()).items).toHaveLength(2);
  });

  it("answers UNAUTHORIZED before looking at an invalid body", async () => {
    expectError(await app.inject({ method: "POST", url: "/routes", payload: {} }), 401, "UNAUTHORIZED");
  });
});

describe("route photo and holds", () => {
  it("stores a photo, marks holds and serves the photo", async () => {
    const id = await createRoute();
    const uploaded = await uploadPhoto(id, fakeJpeg(1200, 1600));
    expect(uploaded.statusCode).toBe(200);
    const { photo } = routeDetailResponse.parse(uploaded.json());
    expect(photo).toMatchObject({ width: 1200, height: 1600 });

    const holds = [{ role: "start", cx: 0.4, cy: 0.9, rx: 0.03, ry: 0.02 }];
    const marked = await app.inject({ method: "PUT", url: `/routes/${id}/holds`, payload: { holds }, headers: trainer });
    expect(routeDetailResponse.parse(marked.json())).toMatchObject({ holds, holdCount: 1 });

    const served = await app.inject({ method: "GET", url: `/routes/${id}/photo?v=${photo?.version ?? ""}`, headers: admin });
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toBe("image/jpeg");
    expect(served.rawPayload).toEqual(fakeJpeg(1200, 1600));
  });

  it("rejects a file that is not a JPEG", async () => {
    const id = await createRoute();
    expectError(await uploadPhoto(id, Buffer.from("<svg></svg>"), "image/svg+xml"), 400, "VALIDATION_ERROR");
  });

  it("rejects a request that is not multipart", async () => {
    const id = await createRoute();
    const response = await app.inject({ method: "PUT", url: `/routes/${id}/photo`, payload: { photo: "x" }, headers: trainer });
    expectError(response, 400, "VALIDATION_ERROR");
  });

  it("rejects a hold outside the photo", async () => {
    const id = await createRoute();
    await uploadPhoto(id, fakeJpeg(1200, 1600));
    const response = await app.inject({
      method: "PUT",
      url: `/routes/${id}/holds`,
      payload: { holds: [{ role: "hand", cx: 2, cy: 0.5, rx: 0.02, ry: 0.02 }] },
      headers: trainer,
    });
    expectError(response, 400, "VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for a route without a photo", async () => {
    const id = await createRoute();
    expectError(await app.inject({ method: "GET", url: `/routes/${id}/photo`, headers: admin }), 404, "NOT_FOUND");
  });
});

describe("route logs", () => {
  it("logs an ascent and deletes it", async () => {
    const id = await createRoute();
    const logged = await app.inject({
      method: "POST",
      url: `/routes/${id}/logs`,
      payload: { status: "flash", climbedOn: "2026-12-18" },
      headers: trainer,
    });
    expect(logged.statusCode).toBe(201);
    const log = routeLogResponse.parse(logged.json());
    expect(log).toMatchObject({ status: "flash", user: { id: trainerId } });

    const detail = await app.inject({ method: "GET", url: `/routes/${id}`, headers: trainer });
    expect(routeDetailResponse.parse(detail.json()).myBestStatus).toBe("flash");

    const notMine = await app.inject({ method: "DELETE", url: `/routes/${id}/logs/${log.id}`, headers: admin });
    expectError(notMine, 404, "NOT_FOUND");
    const deleted = await app.inject({ method: "DELETE", url: `/routes/${id}/logs/${log.id}`, headers: trainer });
    expect(deleted.statusCode).toBe(204);
    const logs = await app.inject({ method: "GET", url: `/routes/${id}/logs`, headers: trainer });
    expect(listRouteLogsResponse.parse(logs.json()).items).toEqual([]);
  });

  it("rejects an unknown status", async () => {
    const id = await createRoute();
    const response = await app.inject({
      method: "POST",
      url: `/routes/${id}/logs`,
      payload: { status: "dabbed", climbedOn: "2026-12-18" },
      headers: trainer,
    });
    expectError(response, 400, "VALIDATION_ERROR");
  });
});

describe("a climber", () => {
  const logAs = (id: string, headers: { authorization: string }, status = "sent") =>
    app.inject({ method: "POST", url: `/routes/${id}/logs`, payload: { status, climbedOn: "2026-12-18" }, headers });

  it("browses the routes, setters and hold colors", async () => {
    const id = await createRoute();
    expect(listRoutesResponse.parse((await app.inject({ method: "GET", url: "/routes", headers: climber })).json()).items).toHaveLength(1);
    expect(routeDetailResponse.parse((await app.inject({ method: "GET", url: `/routes/${id}`, headers: climber })).json()).id).toBe(id);
    expect(listRouteSettersResponse.parse((await app.inject({ method: "GET", url: "/routes/setters", headers: climber })).json()).items).toHaveLength(2);
    expect((await app.inject({ method: "GET", url: "/hold-colors", headers: climber })).statusCode).toBe(200);
  });

  it("logs their own climbs and sees only those", async () => {
    const id = await createRoute();
    expect((await logAs(id, trainer)).statusCode).toBe(201);
    const mine = await logAs(id, climber, "flash");
    expect(mine.statusCode).toBe(201);
    expect(routeLogResponse.parse(mine.json()).user.id).toBe(climberId);

    const logs = await app.inject({ method: "GET", url: `/routes/${id}/logs`, headers: climber });
    expect(listRouteLogsResponse.parse(logs.json()).items.map((log) => log.user.id)).toEqual([climberId]);
    const all = await app.inject({ method: "GET", url: `/routes/${id}/logs`, headers: trainer });
    expect(listRouteLogsResponse.parse(all.json()).items).toHaveLength(2);

    const detail = await app.inject({ method: "GET", url: `/routes/${id}`, headers: climber });
    expect(routeDetailResponse.parse(detail.json())).toMatchObject({ myBestStatus: "flash", sendCount: 2 });
  });

  it("cannot set or change routes", async () => {
    const id = await createRoute();
    expectError(await app.inject({ method: "POST", url: "/routes", payload: routeBody(), headers: climber }), 403, "FORBIDDEN");
    expectError(await app.inject({ method: "PUT", url: `/routes/${id}`, payload: routeBody(), headers: climber }), 403, "FORBIDDEN");
    expectError(
      await app.inject({ method: "POST", url: "/hold-colors", payload: { name: "Red", hex: "#ff0000" }, headers: climber }),
      403,
      "FORBIDDEN",
    );
  });

  it.each(["/members", "/groups", "/guardians", "/subscriptions", "/dashboard", "/team", "/climbers", "/org/join-code", "/audit-events", "/enrollment-requests"])(
    "is refused %s",
    async (url) => {
      expectError(await app.inject({ method: "GET", url, headers: climber }), 403, "FORBIDDEN");
    },
  );
});

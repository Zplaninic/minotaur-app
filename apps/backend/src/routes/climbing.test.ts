import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  errorResponse,
  holdColorResponse,
  listRouteLogsResponse,
  listRouteSettersResponse,
  listRoutesResponse,
  listSectorsResponse,
  routeDetailResponse,
  routeLogResponse,
  routeResponse,
  sectorResponse,
} from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authHeaders, createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { fakeJpeg } from "../../test/jpeg.js";
import { multipartFile } from "../../test/multipart.js";
import { config } from "../config.js";
import { buildServer } from "../server.js";

let app: FastifyInstance;
let trainer: { authorization: string };
let admin: { authorization: string };
let trainerId: string;

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  await rm(join(config.UPLOAD_DIR, "routes"), { recursive: true, force: true });
  const orgId = await createOrg(app.db);
  const trainerMember = await createLoginMember(app.db, orgId, "trainer");
  trainer = await authHeaders(app.db, trainerMember.memberId);
  trainerId = String(trainerMember.memberId);
  admin = await authHeaders(app.db, (await createLoginMember(app.db, orgId, "admin")).memberId);
});

afterAll(async () => {
  await app.close();
});

const expectError = (response: { statusCode: number; json: () => unknown }, status: number, code: string) => {
  expect(response.statusCode).toBe(status);
  expect(errorResponse.parse(response.json()).code).toBe(code);
};

const createSector = async (name = "Kot"): Promise<string> =>
  sectorResponse.parse(
    (await app.inject({ method: "POST", url: "/sectors", payload: { name }, headers: trainer })).json(),
  ).id;

const routeBody = (sectorId: string) => ({ sectorId, grade: "6b", setterId: trainerId, setOn: "2026-12-17" });

const createRoute = async (): Promise<string> => {
  const sectorId = await createSector();
  const response = await app.inject({ method: "POST", url: "/routes", payload: routeBody(sectorId), headers: trainer });
  return routeResponse.parse(response.json()).id;
};

const uploadPhoto = (routeId: string, content: Buffer, contentType = "image/jpeg") => {
  const { payload, headers } = multipartFile("photo", "photo.jpg", contentType, content);
  return app.inject({ method: "PUT", url: `/routes/${routeId}/photo`, payload, headers: { ...trainer, ...headers } });
};

describe("sectors", () => {
  it("lets a trainer add and rename a sector", async () => {
    const id = await createSector();
    const renamed = await app.inject({ method: "PUT", url: `/sectors/${id}`, payload: { name: "Jama" }, headers: trainer });
    expect(renamed.statusCode).toBe(200);
    const list = await app.inject({ method: "GET", url: "/sectors", headers: admin });
    expect(listSectorsResponse.parse(list.json()).items).toEqual([expect.objectContaining({ name: "Jama", routeCount: 0 })]);
  });

  it("rejects a blank name", async () => {
    const response = await app.inject({ method: "POST", url: "/sectors", payload: { name: " " }, headers: trainer });
    expectError(response, 400, "VALIDATION_ERROR");
  });

  it("answers CONFLICT for a name already used", async () => {
    await createSector();
    const response = await app.inject({ method: "POST", url: "/sectors", payload: { name: "Kot" }, headers: trainer });
    expectError(response, 409, "CONFLICT");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expectError(await app.inject({ method: "GET", url: "/sectors" }), 401, "UNAUTHORIZED");
  });
});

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
});

describe("routes", () => {
  it("creates, lists, edits and strips a route", async () => {
    const sectorId = await createSector();
    const created = await app.inject({ method: "POST", url: "/routes", payload: routeBody(sectorId), headers: trainer });
    expect(created.statusCode).toBe(201);
    const { id } = routeResponse.parse(created.json());

    const list = await app.inject({ method: "GET", url: "/routes?gradeFrom=6a&gradeTo=6c", headers: admin });
    expect(listRoutesResponse.parse(list.json()).items.map((route) => route.id)).toEqual([id]);

    const edited = await app.inject({
      method: "PUT",
      url: `/routes/${id}`,
      payload: { ...routeBody(sectorId), name: "Zimski vjetar", grade: "7c+" },
      headers: trainer,
    });
    expect(routeResponse.parse(edited.json())).toMatchObject({ name: "Zimski vjetar", grade: "7c+" });

    const stripped = await app.inject({ method: "POST", url: `/routes/${id}/strip`, headers: trainer });
    expect(routeResponse.parse(stripped.json()).strippedAt).not.toBeNull();
    const onWall = await app.inject({ method: "GET", url: "/routes", headers: admin });
    expect(listRoutesResponse.parse(onWall.json()).items).toEqual([]);
  });

  it("rejects a grade not on the French scale", async () => {
    const sectorId = await createSector();
    const response = await app.inject({
      method: "POST",
      url: "/routes",
      payload: { ...routeBody(sectorId), grade: "V4" },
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
    expect(log).toMatchObject({ status: "flash", member: { id: trainerId } });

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

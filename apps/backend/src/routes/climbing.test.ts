import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  errorResponse,
  gradeBandResponse,
  listGradeBandsResponse,
  listRouteCommentsResponse,
  listRouteLogsResponse,
  listRouteSettersResponse,
  listRoutesResponse,
  routeCommentResponse,
  routeDetailResponse,
  routeLogResponse,
  routeResponse,
} from "@repo/shared";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authHeaders, createLoginMember, createOrg, createUser, resetDb } from "../../test/db.js";
import { fakeJpeg } from "../../test/jpeg.js";
import { multipartFile } from "../../test/multipart.js";
import { config } from "../config.js";
import { buildServer } from "../server.js";
import { jpegSize } from "../services/jpeg.js";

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

const red = { name: "Red", hex: "#E53935", gradeFrom: "3", gradeTo: "4+" };
const blue = { name: "Blue", hex: "#1e88e5", gradeFrom: "6a", gradeTo: "6b" };
const addBand = (payload: object, headers = admin) =>
  app.inject({ method: "POST", url: "/grade-bands", payload, headers });

describe("grade bands", () => {
  it("adds a band in lowercase and lists the bands easiest first", async () => {
    await addBand(blue);
    const response = await addBand(red);
    expect(response.statusCode).toBe(201);
    expect(gradeBandResponse.parse(response.json())).toMatchObject({ name: "Red", hex: "#e53935", gradeFrom: "3", gradeTo: "4+" });
    const list = await app.inject({ method: "GET", url: "/grade-bands", headers: admin });
    expect(listGradeBandsResponse.parse(list.json()).items.map((band) => band.name)).toEqual(["Red", "Blue"]);
  });

  it("rejects a color that is not #rrggbb and a range that ends below its start", async () => {
    expectError(await addBand({ ...red, hex: "red" }), 400, "VALIDATION_ERROR");
    expectError(await addBand({ ...red, gradeFrom: "6a", gradeTo: "5c" }), 400, "VALIDATION_ERROR");
  });

  it("answers CONFLICT for a name already used", async () => {
    await addBand(red);
    expectError(await addBand({ ...red, gradeFrom: "5a", gradeTo: "5c" }), 409, "CONFLICT");
  });

  it("answers GRADE_BAND_OVERLAP for a range that shares a grade with another band", async () => {
    await addBand(blue);
    expectError(await addBand({ name: "Yellow", hex: "#fdd835", gradeFrom: "6b", gradeTo: "6c" }), 409, "GRADE_BAND_OVERLAP");
  });

  it("edits a band over its own range, and deletes it", async () => {
    const id = gradeBandResponse.parse((await addBand(blue)).json()).id;
    const edited = await app.inject({
      method: "PUT",
      url: `/grade-bands/${id}`,
      payload: { ...blue, gradeTo: "6b+" },
      headers: admin,
    });
    expect(gradeBandResponse.parse(edited.json()).gradeTo).toBe("6b+");
    expect((await app.inject({ method: "DELETE", url: `/grade-bands/${id}`, headers: admin })).statusCode).toBe(204);
    expectError(await app.inject({ method: "DELETE", url: `/grade-bands/${id}`, headers: admin }), 404, "NOT_FOUND");
  });

  it("colors routes by the band their grade falls in", async () => {
    await addBand(blue);
    const inBand = await createRoute();
    await app.inject({ method: "POST", url: "/routes", payload: { ...routeBody(), grade: "5a" }, headers: admin });
    const { items } = listRoutesResponse.parse((await app.inject({ method: "GET", url: "/routes", headers: admin })).json());
    expect(items.find((route) => route.id === inBand)?.gradeBand?.name).toBe("Blue");
    expect(items.find((route) => route.grade === "5a")?.gradeBand).toBeNull();
  });

  it("lets a trainer see the bands but not change them", async () => {
    expect((await app.inject({ method: "GET", url: "/grade-bands", headers: trainer })).statusCode).toBe(200);
    expectError(await addBand(red, trainer), 403, "FORBIDDEN");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expectError(await app.inject({ method: "GET", url: "/grade-bands" }), 401, "UNAUTHORIZED");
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
    expectError(await app.inject({ method: "GET", url: "/routes?sort=hardest", headers: admin }), 400, "VALIDATION_ERROR");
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

  it("lists only the setters of routes on the wall with withRoutes", async () => {
    await createRoute();
    const response = await app.inject({ method: "GET", url: "/routes/setters?withRoutes=onWall", headers: trainer });
    expect(listRouteSettersResponse.parse(response.json()).items.map((setter) => setter.id)).toEqual([trainerId]);
  });

  it("rejects an unknown withRoutes", async () => {
    expectError(await app.inject({ method: "GET", url: "/routes/setters?withRoutes=all", headers: trainer }), 400, "VALIDATION_ERROR");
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

  it("serves a small copy of the photo, and one of the new photo once it is replaced", async () => {
    const id = await createRoute();
    const jpeg = (width: number, height: number) =>
      sharp({ create: { width, height, channels: 3, background: "#87C38F" } }).jpeg().toBuffer();
    const small = async () => {
      const response = await app.inject({ method: "GET", url: `/routes/${id}/photo?size=small`, headers: admin });
      expect(response.statusCode).toBe(200);
      return jpegSize(response.rawPayload);
    };
    await uploadPhoto(id, await jpeg(1200, 1600));
    expect(await small()).toEqual({ width: 600, height: 800 });
    // The second time it comes from the stored copy.
    expect(await small()).toEqual({ width: 600, height: 800 });
    await uploadPhoto(id, await jpeg(1600, 1200));
    expect(await small()).toEqual({ width: 600, height: 450 });
  });

  it("serves the photo itself when no small copy can be made of it", async () => {
    const id = await createRoute();
    const photo = fakeJpeg(1200, 1600);
    await uploadPhoto(id, photo);
    const served = await app.inject({ method: "GET", url: `/routes/${id}/photo?size=small`, headers: admin });
    expect(served.rawPayload.equals(photo)).toBe(true);
  });

  it("rejects an unknown photo size", async () => {
    const id = await createRoute();
    expectError(await app.inject({ method: "GET", url: `/routes/${id}/photo?size=huge`, headers: admin }), 400, "VALIDATION_ERROR");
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

  it("stores a grade and rating and shows the climbers' verdict", async () => {
    const id = await createRoute();
    const logged = await app.inject({
      method: "POST",
      url: `/routes/${id}/logs`,
      payload: { status: "redpoint", climbedOn: "2026-12-18", grade: "6c", rating: 4 },
      headers: trainer,
    });
    expect(logged.statusCode).toBe(201);
    expect(routeLogResponse.parse(logged.json())).toMatchObject({ grade: "6c", rating: 4 });

    const detail = routeDetailResponse.parse((await app.inject({ method: "GET", url: `/routes/${id}`, headers: climber })).json());
    expect(detail).toMatchObject({
      communityGrade: "6c",
      gradeVotes: 1,
      averageRating: 4,
      ratingCount: 1,
      logCounts: { flash: 0, redpoint: 1 },
    });
  });

  it("rejects a grade on a log that is not a send", async () => {
    const id = await createRoute();
    const response = await app.inject({
      method: "POST",
      url: `/routes/${id}/logs`,
      payload: { status: "attempt", climbedOn: "2026-12-18", grade: "6c" },
      headers: trainer,
    });
    expectError(response, 400, "VALIDATION_ERROR");
  });

  it("filters by the member's status and rejects an unknown one", async () => {
    const id = await createRoute();
    await createRoute();
    await app.inject({ method: "POST", url: `/routes/${id}/logs`, payload: { status: "attempt", climbedOn: "2026-12-18" }, headers: trainer });
    const attempts = await app.inject({ method: "GET", url: "/routes?myStatus=attempt", headers: trainer });
    expect(listRoutesResponse.parse(attempts.json()).items.map((route) => route.id)).toEqual([id]);
    expectError(await app.inject({ method: "GET", url: "/routes?myStatus=project", headers: trainer }), 400, "VALIDATION_ERROR");
    const fresh = await app.inject({ method: "GET", url: "/routes?myStatus=none", headers: trainer });
    expect(listRoutesResponse.parse(fresh.json()).items).toHaveLength(1);
    expectError(await app.inject({ method: "GET", url: "/routes?myStatus=done", headers: trainer }), 400, "VALIDATION_ERROR");
  });

  it("edits the member's send, and refuses a second log after it", async () => {
    const id = await createRoute();
    const url = `/routes/${id}/logs`;
    const send = routeLogResponse.parse(
      (await app.inject({ method: "POST", url, payload: { status: "redpoint", climbedOn: "2026-12-17" }, headers: trainer })).json(),
    );
    expectError(await app.inject({ method: "POST", url, payload: { status: "redpoint", climbedOn: "2026-12-18" }, headers: trainer }), 409, "CONFLICT");
    const edited = await app.inject({
      method: "PUT",
      url: `${url}/${send.id}`,
      payload: { status: "redpoint", climbedOn: "2026-12-18", grade: "6b", rating: 5 },
      headers: trainer,
    });
    expect(routeLogResponse.parse(edited.json())).toMatchObject({ id: send.id, climbedOn: "2026-12-18", grade: "6b", rating: 5 });
    expectError(
      await app.inject({ method: "PUT", url: `${url}/${send.id}`, payload: { status: "attempt", climbedOn: "2026-12-18", grade: "6b" }, headers: trainer }),
      400,
      "VALIDATION_ERROR",
    );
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

describe("route comments", () => {
  const commentAs = (id: string, headers: { authorization: string }, text: string) =>
    app.inject({ method: "POST", url: `/routes/${id}/comments`, payload: { text }, headers });
  const commentsOf = async (id: string, headers: { authorization: string }) =>
    listRouteCommentsResponse.parse((await app.inject({ method: "GET", url: `/routes/${id}/comments`, headers })).json()).items;

  it("lets everyone comment and read every comment, newest first", async () => {
    const id = await createRoute();
    const first = await commentAs(id, climber, "  The start hold spins  ");
    expect(first.statusCode).toBe(201);
    expect(routeCommentResponse.parse(first.json())).toMatchObject({ text: "The start hold spins", user: { id: climberId } });
    expect((await commentAs(id, trainer, "Tightened it")).statusCode).toBe(201);

    for (const headers of [climber, trainer, admin]) {
      expect((await commentsOf(id, headers)).map((comment) => comment.text)).toEqual(["Tightened it", "The start hold spins"]);
    }
  });

  it("lets a climber remove only their own comment", async () => {
    const id = await createRoute();
    const mine = routeCommentResponse.parse((await commentAs(id, climber, "Mine")).json());
    const theirs = routeCommentResponse.parse((await commentAs(id, trainer, "Theirs")).json());
    expectError(await app.inject({ method: "DELETE", url: `/routes/${id}/comments/${theirs.id}`, headers: climber }), 404, "NOT_FOUND");
    expect((await app.inject({ method: "DELETE", url: `/routes/${id}/comments/${mine.id}`, headers: climber })).statusCode).toBe(204);
    expect((await commentsOf(id, climber)).map((comment) => comment.text)).toEqual(["Theirs"]);
  });

  it.each([
    ["trainer", () => trainer],
    ["admin", () => admin],
  ])("lets a %s remove anyone's comment", async (_role, headers) => {
    const id = await createRoute();
    const comment = routeCommentResponse.parse((await commentAs(id, climber, "Rude words")).json());
    expect((await app.inject({ method: "DELETE", url: `/routes/${id}/comments/${comment.id}`, headers: headers() })).statusCode).toBe(204);
    expect(await commentsOf(id, climber)).toEqual([]);
  });

  it("rejects an empty or too long comment", async () => {
    const id = await createRoute();
    expectError(await commentAs(id, climber, "   "), 400, "VALIDATION_ERROR");
    expectError(await commentAs(id, climber, "a".repeat(1001)), 400, "VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for an unknown route or comment", async () => {
    const id = await createRoute();
    expectError(await commentAs("999999", climber, "Hello"), 404, "NOT_FOUND");
    expectError(await app.inject({ method: "GET", url: "/routes/999999/comments", headers: climber }), 404, "NOT_FOUND");
    expectError(await app.inject({ method: "DELETE", url: `/routes/${id}/comments/999999`, headers: admin }), 404, "NOT_FOUND");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    const id = await createRoute();
    expect((await app.inject({ method: "GET", url: `/routes/${id}/comments` })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: `/routes/${id}/comments`, payload: {} })).statusCode).toBe(401);
    expect((await app.inject({ method: "DELETE", url: `/routes/${id}/comments/1` })).statusCode).toBe(401);
  });
});

describe("a climber", () => {
  const logAs = (id: string, headers: { authorization: string }, status = "redpoint") =>
    app.inject({ method: "POST", url: `/routes/${id}/logs`, payload: { status, climbedOn: "2026-12-18" }, headers });

  it("browses the routes, setters and grade bands", async () => {
    const id = await createRoute();
    expect(listRoutesResponse.parse((await app.inject({ method: "GET", url: "/routes", headers: climber })).json()).items).toHaveLength(1);
    expect(routeDetailResponse.parse((await app.inject({ method: "GET", url: `/routes/${id}`, headers: climber })).json()).id).toBe(id);
    expect(listRouteSettersResponse.parse((await app.inject({ method: "GET", url: "/routes/setters", headers: climber })).json()).items).toHaveLength(2);
    expect((await app.inject({ method: "GET", url: "/grade-bands", headers: climber })).statusCode).toBe(200);
  });

  it("logs their own climbs and sees everyone's", async () => {
    const id = await createRoute();
    expect((await logAs(id, trainer)).statusCode).toBe(201);
    const mine = await logAs(id, climber, "flash");
    expect(mine.statusCode).toBe(201);
    expect(routeLogResponse.parse(mine.json()).user.id).toBe(climberId);

    const logs = await app.inject({ method: "GET", url: `/routes/${id}/logs`, headers: climber });
    expect(listRouteLogsResponse.parse(logs.json()).items.map((log) => log.user.id).sort()).toEqual([climberId, trainerId].sort());
    const trainerLog = listRouteLogsResponse.parse(logs.json()).items.find((log) => log.user.id === trainerId);
    expectError(await app.inject({ method: "DELETE", url: `/routes/${id}/logs/${trainerLog?.id}`, headers: climber }), 404, "NOT_FOUND");

    const detail = await app.inject({ method: "GET", url: `/routes/${id}`, headers: climber });
    expect(routeDetailResponse.parse(detail.json())).toMatchObject({ myBestStatus: "flash", sendCount: 2 });
  });

  it("cannot set or change routes", async () => {
    const id = await createRoute();
    expectError(await app.inject({ method: "POST", url: "/routes", payload: routeBody(), headers: climber }), 403, "FORBIDDEN");
    expectError(await app.inject({ method: "PUT", url: `/routes/${id}`, payload: routeBody(), headers: climber }), 403, "FORBIDDEN");
    expectError(await addBand(red, climber), 403, "FORBIDDEN");
  });

  it.each(["/members", "/groups", "/guardians", "/subscriptions", "/dashboard", "/team", "/climbers", "/org/join-code", "/audit-events", "/enrollment-requests"])(
    "is refused %s",
    async (url) => {
      expectError(await app.inject({ method: "GET", url, headers: climber }), 403, "FORBIDDEN");
    },
  );
});

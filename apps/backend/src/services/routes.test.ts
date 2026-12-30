import { rm } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClubMember, createLoginMember, createOrg, createUser, resetDb } from "../../test/db.js";
import { fakeJpeg } from "../../test/jpeg.js";
import { config } from "../config.js";
import { prisma } from "../db/client.js";
import type { Actor } from "./audit.js";
import { createGradeBand } from "./gradeBands.js";
import { readRoutePhoto, setRoutePhoto } from "./routePhotos.js";
import { createRouteLog, deleteRouteLog, listRouteLogs, updateRouteLog } from "./routeLogs.js";
import {
  createRoute,
  getRoute,
  listRoutes,
  listRouteSetters,
  replaceRouteHolds,
  stripRoute,
  unstripRoute,
  updateRoute,
} from "./routes.js";

let orgId: string;
let actor: Actor;
let setterId: string;

beforeEach(async () => {
  await resetDb(prisma);
  await rm(join(config.UPLOAD_DIR, "routes"), { recursive: true, force: true });
  orgId = await createOrg(prisma);
  const setter = await createLoginMember(prisma, orgId, "trainer");
  actor = { orgId: Number(orgId), userId: setter.userId };
  setterId = String(setter.userId);
});

afterAll(async () => {
  await prisma.$disconnect();
});

const route = (overrides: Partial<Parameters<typeof createRoute>[2]> = {}) => ({
  name: null,
  grade: "6a+" as const,
  setterId,
  setOn: "2026-12-10",
  ...overrides,
});

const TODAY = "2026-12-25";
const NOW = new Date(`${TODAY}T12:00:00.000Z`);

const hold = { role: "start" as const, cx: 0.5, cy: 0.8, rx: 0.03, ry: 0.02 };

describe("createRoute", () => {
  it("creates a route with the band of its grade and its setter", async () => {
    await createGradeBand(prisma, actor, { name: "Blue", hex: "#1e88e5", gradeFrom: "6a", gradeTo: "6b" });
    const created = await createRoute(prisma, actor, route({ name: "Prvi korak" }), TODAY);
    expect(created).toMatchObject({
      name: "Prvi korak",
      grade: "6a+",
      gradeBand: { name: "Blue", hex: "#1e88e5" },
      setter: { id: setterId },
      setOn: "2026-12-10",
      strippedAt: null,
      photo: null,
      holdCount: 0,
      setupProblems: ["noPhoto"],
      myBestStatus: null,
    });
  });

  it("rejects a setter who is not on the team", async () => {
    const climber = await createUser(prisma, orgId, "climber");
    await expect(createRoute(prisma, actor, route({ setterId: String(climber.userId) }), TODAY)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("has no band when only another org's band covers its grade", async () => {
    const otherOrg = await createOrg(prisma, "Other club");
    const band = { name: "Blue", hex: "#1e88e5", gradeFrom: "6a", gradeTo: "6b" } as const;
    await createGradeBand(prisma, { orgId: Number(otherOrg), userId: null }, band);
    expect((await createRoute(prisma, actor, route(), TODAY)).gradeBand).toBeNull();
  });
});

describe("listRoutes", () => {
  it("filters by grade range and set date, newest first", async () => {
    await createRoute(prisma, actor, route({ grade: "5c", setOn: "2026-12-01" }), TODAY);
    await createRoute(prisma, actor, route({ grade: "6b", setOn: "2026-12-05" }), TODAY);
    await createRoute(prisma, actor, route({ grade: "7a", setOn: "2026-12-15" }), TODAY);

    const { items } = await listRoutes(prisma, actor, { gradeFrom: "6a", gradeTo: "7a" });
    expect(items.map((item) => item.grade)).toEqual(["7a", "6b"]);

    const recent = await listRoutes(prisma, actor, { setFrom: "2026-12-05" });
    expect(recent.items.map((item) => item.setOn)).toEqual(["2026-12-15", "2026-12-05"]);
  });

  it("lists stripped routes apart from the ones on the wall", async () => {
    const stripped = await createRoute(prisma, actor, route(), TODAY);
    await createRoute(prisma, actor, route(), TODAY);
    await stripRoute(prisma, actor, stripped.id, new Date("2026-12-20T10:00:00.000Z"));

    expect((await listRoutes(prisma, actor, {})).items).toHaveLength(1);
    const { items } = await listRoutes(prisma, actor, { stripped: true });
    expect(items).toEqual([expect.objectContaining({ id: stripped.id, strippedAt: "2026-12-20T10:00:00.000Z" })]);
  });

  it("shows the member's own best status", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await createRouteLog(prisma, actor, created.id, { status: "attempt", climbedOn: "2026-12-11" }, NOW, "UTC");
    await createRouteLog(prisma, actor, created.id, { status: "redpoint", climbedOn: "2026-12-12" }, NOW, "UTC");
    const other = await createLoginMember(prisma, orgId, "admin");
    const otherActor = { orgId: actor.orgId, userId: other.userId };
    await createRouteLog(prisma, otherActor, created.id, { status: "flash", climbedOn: "2026-12-12" }, NOW, "UTC");

    expect((await listRoutes(prisma, actor, {})).items[0]?.myBestStatus).toBe("redpoint");
  });

  it("counts sends, not attempts", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await createRouteLog(prisma, actor, created.id, { status: "attempt", climbedOn: "2026-12-11" }, NOW, "UTC");
    await createRouteLog(prisma, actor, created.id, { status: "redpoint", climbedOn: "2026-12-12" }, NOW, "UTC");
    const other = await createLoginMember(prisma, orgId, "admin");
    const otherActor = { orgId: actor.orgId, userId: other.userId };
    await createRouteLog(prisma, otherActor, created.id, { status: "attempt", climbedOn: "2026-12-12" }, NOW, "UTC");

    expect((await listRoutes(prisma, actor, {})).items[0]?.sendCount).toBe(1);
    expect((await getRoute(prisma, actor, created.id)).sendCount).toBe(1);
  });

  it("sorts by grade, easiest or hardest first", async () => {
    await createRoute(prisma, actor, route({ grade: "6a+" }), TODAY);
    await createRoute(prisma, actor, route({ grade: "4+" }), TODAY);
    await createRoute(prisma, actor, route({ grade: "7a" }), TODAY);

    const easiest = await listRoutes(prisma, actor, { sort: "gradeAsc" });
    expect(easiest.items.map((item) => item.grade)).toEqual(["4+", "6a+", "7a"]);
    const hardest = await listRoutes(prisma, actor, { sort: "gradeDesc" });
    expect(hardest.items.map((item) => item.grade)).toEqual(["7a", "6a+", "4+"]);
  });

  it("filters by setter and by the member's best status", async () => {
    const other = await createLoginMember(prisma, orgId, "admin");
    const byOther = await createRoute(prisma, actor, route({ setterId: String(other.userId) }), TODAY);
    const sent = await createRoute(prisma, actor, route(), TODAY);
    await createRouteLog(prisma, actor, sent.id, { status: "redpoint", climbedOn: "2026-12-11" }, NOW, "UTC");

    const bySetter = await listRoutes(prisma, actor, { setterId: String(other.userId) });
    expect(bySetter.items.map((item) => item.id)).toEqual([byOther.id]);
    expect((await listRoutes(prisma, actor, { myStatus: "redpoint" })).items.map((item) => item.id)).toEqual([sent.id]);
    expect((await listRoutes(prisma, actor, { myStatus: "none" })).items.map((item) => item.id)).toEqual([byOther.id]);
  });

  it("takes each climber's newest grade and rating", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    const other = await createLoginMember(prisma, orgId, "admin");
    const otherActor = { orgId: actor.orgId, userId: other.userId };
    await createRouteLog(prisma, actor, created.id, { status: "attempt", climbedOn: "2026-12-11", rating: 1 }, NOW, "UTC");
    await createRouteLog(prisma, actor, created.id, { status: "redpoint", climbedOn: "2026-12-12", grade: "6a", rating: 5 }, NOW, "UTC");
    await createRouteLog(prisma, otherActor, created.id, { status: "attempt", climbedOn: "2026-12-11", rating: 2 }, NOW, "UTC");
    await createRouteLog(prisma, otherActor, created.id, { status: "redpoint", climbedOn: "2026-12-12", grade: "6b" }, NOW, "UTC");

    expect(await getRoute(prisma, actor, created.id)).toMatchObject({
      communityGrade: "6a+",
      gradeVotes: 2,
      averageRating: 3.5,
      ratingCount: 2,
      logCounts: { flash: 0, redpoint: 2 },
    });
  });

  it("sorts by sends or by rating, ties newest first", async () => {
    const other = await createLoginMember(prisma, orgId, "admin");
    const otherActor = { orgId: actor.orgId, userId: other.userId };
    const oldest = await createRoute(prisma, actor, route({ setOn: "2026-12-01" }), TODAY);
    const middle = await createRoute(prisma, actor, route({ setOn: "2026-12-05" }), TODAY);
    const newest = await createRoute(prisma, actor, route({ setOn: "2026-12-10" }), TODAY);
    await createRouteLog(prisma, actor, oldest.id, { status: "redpoint", climbedOn: "2026-12-11", rating: 2 }, NOW, "UTC");
    await createRouteLog(prisma, otherActor, oldest.id, { status: "redpoint", climbedOn: "2026-12-11" }, NOW, "UTC");
    await createRouteLog(prisma, actor, middle.id, { status: "redpoint", climbedOn: "2026-12-11", rating: 5 }, NOW, "UTC");

    const popular = await listRoutes(prisma, actor, { sort: "popular" });
    expect(popular.items.map((item) => item.id)).toEqual([oldest.id, middle.id, newest.id]);
    const rated = await listRoutes(prisma, actor, { sort: "rating" });
    expect(rated.items.map((item) => item.id)).toEqual([middle.id, oldest.id, newest.id]);
  });

  it("refuses a set day after today", async () => {
    await expect(createRoute(prisma, actor, route({ setOn: "2026-12-26" }), TODAY)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });
});

describe("unstripRoute", () => {
  it("puts a stripped route back on the wall", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await stripRoute(prisma, actor, created.id, new Date("2026-12-20T10:00:00.000Z"));
    expect((await unstripRoute(prisma, actor, created.id)).strippedAt).toBeNull();
    expect((await listRoutes(prisma, actor, {})).items).toHaveLength(1);
  });
});

describe("updateRoute", () => {
  it("replaces the details and keeps the logs", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await createRouteLog(prisma, actor, created.id, { status: "flash", climbedOn: "2026-12-11" }, NOW, "UTC");
    const updated = await updateRoute(prisma, actor, created.id, route({ grade: "6b", name: "Zimski vjetar" }), TODAY);
    expect(updated).toMatchObject({ grade: "6b", name: "Zimski vjetar", myBestStatus: "flash" });
  });
});

describe("photo and holds", () => {
  it("refuses holds before the route has a photo", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await expect(replaceRouteHolds(prisma, actor, created.id, [hold])).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("stores the photo and its holds in order", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    const withPhoto = await setRoutePhoto(prisma, actor, config.UPLOAD_DIR, created.id, fakeJpeg(1200, 1600));
    expect(withPhoto.photo).toMatchObject({ width: 1200, height: 1600 });

    expect(withPhoto.setupProblems).toEqual(["noStart", "noFinish"]);

    const holds = [hold, { ...hold, role: "finish" as const, cy: 0.1 }];
    expect(await replaceRouteHolds(prisma, actor, created.id, holds)).toMatchObject({ holds, setupProblems: [] });
    expect(await readRoutePhoto(prisma, Number(orgId), config.UPLOAD_DIR, created.id)).toEqual(fakeJpeg(1200, 1600));
  });

  it("removes the holds with a new photo", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await setRoutePhoto(prisma, actor, config.UPLOAD_DIR, created.id, fakeJpeg(1200, 1600));
    expect(await replaceRouteHolds(prisma, actor, created.id, [hold])).toMatchObject({ setupProblems: ["noFinish"] });
    const replaced = await setRoutePhoto(prisma, actor, config.UPLOAD_DIR, created.id, fakeJpeg(1600, 1200));
    expect(replaced).toMatchObject({ photo: { width: 1600, height: 1200 }, holds: [], holdCount: 0 });
  });

  it("rejects a file that is not a JPEG", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await expect(
      setRoutePhoto(prisma, actor, config.UPLOAD_DIR, created.id, Buffer.from("<svg></svg>")),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect((await getRoute(prisma, actor, created.id)).photo).toBeNull();
  });
});

describe("route logs", () => {
  it("lets members delete only their own logs", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    const other = await createLoginMember(prisma, orgId, "admin");
    const otherActor = { orgId: actor.orgId, userId: other.userId };
    const log = await createRouteLog(
      prisma,
      otherActor,
      created.id,
      { status: "redpoint", climbedOn: "2026-12-11" },
      NOW,
      "UTC",
    );

    await expect(deleteRouteLog(prisma, actor, created.id, log.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await deleteRouteLog(prisma, otherActor, created.id, log.id);
    expect((await listRouteLogs(prisma, actor, created.id)).items).toEqual([]);
  });

  it("shows everyone's sends but only the member's own attempts", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    const other = await createLoginMember(prisma, orgId, "admin");
    const otherActor = { orgId: actor.orgId, userId: other.userId };
    await createRouteLog(prisma, otherActor, created.id, { status: "attempt", climbedOn: "2026-12-11" }, NOW, "UTC");
    await createRouteLog(prisma, otherActor, created.id, { status: "redpoint", climbedOn: "2026-12-12" }, NOW, "UTC");
    await createRouteLog(prisma, actor, created.id, { status: "attempt", climbedOn: "2026-12-11" }, NOW, "UTC");

    const { items } = await listRouteLogs(prisma, actor, created.id);
    expect(items.map((log) => [log.user.id, log.status])).toEqual([
      [String(other.userId), "redpoint"],
      [setterId, "attempt"],
    ]);
  });

  it("refuses a second log after a send, and edits the send instead", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    const send = await createRouteLog(prisma, actor, created.id, { status: "redpoint", climbedOn: "2026-12-11" }, NOW, "UTC");
    for (const status of ["redpoint", "attempt"] as const) {
      await expect(
        createRouteLog(prisma, actor, created.id, { status, climbedOn: "2026-12-12" }, NOW, "UTC"),
      ).rejects.toMatchObject({ code: "CONFLICT" });
    }
    const edited = await updateRouteLog(
      prisma,
      actor,
      created.id,
      send.id,
      { status: "redpoint", climbedOn: "2026-12-12", grade: "6b", rating: 4 },
      NOW,
      "UTC",
    );
    expect(edited).toMatchObject({ id: send.id, climbedOn: "2026-12-12", grade: "6b", rating: 4 });
  });

  it("lets members edit only their own logs, and a flash only when it is their only log", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    const other = await createLoginMember(prisma, orgId, "admin");
    const otherActor = { orgId: actor.orgId, userId: other.userId };
    const attempt = await createRouteLog(prisma, actor, created.id, { status: "attempt", climbedOn: "2026-12-11" }, NOW, "UTC");
    const send = await createRouteLog(prisma, actor, created.id, { status: "redpoint", climbedOn: "2026-12-12" }, NOW, "UTC");
    const body = { status: "flash" as const, climbedOn: "2026-12-12" };

    await expect(updateRouteLog(prisma, otherActor, created.id, send.id, body, NOW, "UTC")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(updateRouteLog(prisma, actor, created.id, send.id, body, NOW, "UTC")).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    await deleteRouteLog(prisma, actor, created.id, attempt.id);
    expect((await updateRouteLog(prisma, actor, created.id, send.id, body, NOW, "UTC")).status).toBe("flash");
  });

  it("allows a flash only as the member's first log", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await createRouteLog(prisma, actor, created.id, { status: "attempt", climbedOn: "2026-12-11" }, NOW, "UTC");
    await expect(
      createRouteLog(prisma, actor, created.id, { status: "flash", climbedOn: "2026-12-12" }, NOW, "UTC"),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it.each([
    ["before the route was set", "2026-12-09"],
    ["after today", "2026-12-26"],
  ])("refuses a climb %s", async (_label, climbedOn) => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await expect(
      createRouteLog(prisma, actor, created.id, { status: "redpoint", climbedOn }, NOW, "UTC"),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("refuses a climb after the route was stripped", async () => {
    const created = await createRoute(prisma, actor, route(), TODAY);
    await stripRoute(prisma, actor, created.id, new Date("2026-12-15T10:00:00.000Z"));
    await expect(
      createRouteLog(prisma, actor, created.id, { status: "redpoint", climbedOn: "2026-12-16" }, NOW, "UTC"),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await createRouteLog(prisma, actor, created.id, { status: "redpoint", climbedOn: "2026-12-15" }, NOW, "UTC");
  });
});

describe("listRouteSetters", () => {
  it("lists the team, not club members or climbers", async () => {
    await createClubMember(prisma, orgId);
    await createUser(prisma, orgId, "climber");
    await createLoginMember(prisma, orgId, "admin");
    const { items } = await listRouteSetters(prisma, Number(orgId));
    expect(items.map((item) => item.surname).sort()).toEqual(["admin", "trainer"]);
  });

  it("lists only who set a route on the wall, or a stripped one", async () => {
    const admin = await createLoginMember(prisma, orgId, "admin");
    const stripped = await createRoute(prisma, actor, route({ setterId: String(admin.userId) }), TODAY);
    await stripRoute(prisma, actor, stripped.id, NOW);
    await createRoute(prisma, actor, route(), TODAY);
    const surnames = async (withRoutes: "onWall" | "stripped") =>
      (await listRouteSetters(prisma, Number(orgId), { withRoutes })).items.map((item) => item.surname);
    expect(await surnames("onWall")).toEqual(["trainer"]);
    expect(await surnames("stripped")).toEqual(["admin"]);
  });
});

describe("one send per climber and route", () => {
  it("saves only one of two sends made at the same moment", async () => {
    const { id } = await createRoute(prisma, actor, route(), TODAY);
    const send = () =>
      createRouteLog(prisma, actor, id, { status: "redpoint", climbedOn: TODAY }, NOW, "Europe/Zagreb");
    const results = await Promise.allSettled([send(), send(), send()]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.routeLog.count({ where: { routeId: Number(id) } })).toBe(1);
  });
});

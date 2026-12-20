import { rm } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { fakeJpeg } from "../../test/jpeg.js";
import { config } from "../config.js";
import { prisma } from "../db/client.js";
import type { Actor } from "./audit.js";
import { createHoldColor } from "./holdColors.js";
import { readRoutePhoto, setRoutePhoto } from "./routePhotos.js";
import { createRouteLog, deleteRouteLog, listRouteLogs } from "./routeLogs.js";
import { createRoute, getRoute, listRoutes, listRouteSetters, replaceRouteHolds, stripRoute, updateRoute } from "./routes.js";
import { createSector, listSectors } from "./sectors.js";

let orgId: string;
let actor: Actor;
let setterId: string;
let sectorId: string;

beforeEach(async () => {
  await resetDb(prisma);
  await rm(join(config.UPLOAD_DIR, "routes"), { recursive: true, force: true });
  orgId = await createOrg(prisma);
  const setter = await createLoginMember(prisma, orgId, "trainer");
  actor = { orgId: Number(orgId), memberId: setter.memberId };
  setterId = String(setter.memberId);
  sectorId = (await createSector(prisma, actor, { name: "Kot" })).id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

const route = (overrides: Partial<Parameters<typeof createRoute>[2]> = {}) => ({
  sectorId,
  name: null,
  grade: "6a+" as const,
  holdColorId: null,
  setterId,
  setOn: "2026-12-10",
  ...overrides,
});

const hold = { role: "start" as const, cx: 0.5, cy: 0.8, rx: 0.03, ry: 0.02 };

describe("createRoute", () => {
  it("creates a route with its sector, color and setter", async () => {
    const color = await createHoldColor(prisma, actor, { name: "Yellow", hex: "#ffd400" });
    const created = await createRoute(prisma, actor, route({ name: "Prvi korak", holdColorId: color.id }));
    expect(created).toMatchObject({
      name: "Prvi korak",
      grade: "6a+",
      sector: { id: sectorId, name: "Kot" },
      holdColor: { name: "Yellow", hex: "#ffd400" },
      setter: { id: setterId },
      setOn: "2026-12-10",
      strippedAt: null,
      photo: null,
      holdCount: 0,
      myBestStatus: null,
    });
  });

  it("rejects a setter who cannot log in", async () => {
    const child = await createLoginMember(prisma, orgId, "child");
    await expect(createRoute(prisma, actor, route({ setterId: String(child.memberId) }))).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("does not find a sector of another org", async () => {
    const otherOrg = await createOrg(prisma, "Other club");
    const other = await createSector(prisma, { orgId: Number(otherOrg), memberId: null }, { name: "Kot" });
    await expect(createRoute(prisma, actor, route({ sectorId: other.id }))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("listRoutes", () => {
  it("filters by grade range and set date, newest first", async () => {
    await createRoute(prisma, actor, route({ grade: "5c", setOn: "2026-12-01" }));
    await createRoute(prisma, actor, route({ grade: "6b", setOn: "2026-12-05" }));
    await createRoute(prisma, actor, route({ grade: "7a", setOn: "2026-12-15" }));

    const { items } = await listRoutes(prisma, actor, { gradeFrom: "6a", gradeTo: "7a" });
    expect(items.map((item) => item.grade)).toEqual(["7a", "6b"]);

    const recent = await listRoutes(prisma, actor, { setFrom: "2026-12-05" });
    expect(recent.items.map((item) => item.setOn)).toEqual(["2026-12-15", "2026-12-05"]);
  });

  it("lists stripped routes apart from the ones on the wall", async () => {
    const stripped = await createRoute(prisma, actor, route());
    await createRoute(prisma, actor, route());
    await stripRoute(prisma, actor, stripped.id, new Date("2026-12-20T10:00:00.000Z"));

    expect((await listRoutes(prisma, actor, {})).items).toHaveLength(1);
    const { items } = await listRoutes(prisma, actor, { stripped: true });
    expect(items).toEqual([expect.objectContaining({ id: stripped.id, strippedAt: "2026-12-20T10:00:00.000Z" })]);
    expect((await listSectors(prisma, Number(orgId))).items[0]?.routeCount).toBe(1);
  });

  it("shows the member's own best status", async () => {
    const created = await createRoute(prisma, actor, route());
    await createRouteLog(prisma, actor, created.id, { status: "attempt", climbedOn: "2026-12-11" });
    await createRouteLog(prisma, actor, created.id, { status: "sent", climbedOn: "2026-12-12" });
    const other = await createLoginMember(prisma, orgId, "admin");
    await createRouteLog(prisma, { orgId: actor.orgId, memberId: other.memberId }, created.id, {
      status: "flash",
      climbedOn: "2026-12-12",
    });

    expect((await listRoutes(prisma, actor, {})).items[0]?.myBestStatus).toBe("sent");
  });
});

describe("updateRoute", () => {
  it("replaces the details and keeps the logs", async () => {
    const created = await createRoute(prisma, actor, route());
    await createRouteLog(prisma, actor, created.id, { status: "flash", climbedOn: "2026-12-11" });
    const updated = await updateRoute(prisma, actor, created.id, route({ grade: "6b", name: "Zimski vjetar" }));
    expect(updated).toMatchObject({ grade: "6b", name: "Zimski vjetar", myBestStatus: "flash" });
  });
});

describe("photo and holds", () => {
  it("refuses holds before the route has a photo", async () => {
    const created = await createRoute(prisma, actor, route());
    await expect(replaceRouteHolds(prisma, actor, created.id, [hold])).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("stores the photo and its holds in order", async () => {
    const created = await createRoute(prisma, actor, route());
    const withPhoto = await setRoutePhoto(prisma, actor, config.UPLOAD_DIR, created.id, fakeJpeg(1200, 1600));
    expect(withPhoto.photo).toMatchObject({ width: 1200, height: 1600 });

    const holds = [hold, { ...hold, role: "finish" as const, cy: 0.1 }];
    expect((await replaceRouteHolds(prisma, actor, created.id, holds)).holds).toEqual(holds);
    expect(await readRoutePhoto(prisma, Number(orgId), config.UPLOAD_DIR, created.id)).toEqual(fakeJpeg(1200, 1600));
  });

  it("removes the holds with a new photo", async () => {
    const created = await createRoute(prisma, actor, route());
    await setRoutePhoto(prisma, actor, config.UPLOAD_DIR, created.id, fakeJpeg(1200, 1600));
    await replaceRouteHolds(prisma, actor, created.id, [hold]);
    const replaced = await setRoutePhoto(prisma, actor, config.UPLOAD_DIR, created.id, fakeJpeg(1600, 1200));
    expect(replaced).toMatchObject({ photo: { width: 1600, height: 1200 }, holds: [], holdCount: 0 });
  });

  it("rejects a file that is not a JPEG", async () => {
    const created = await createRoute(prisma, actor, route());
    await expect(
      setRoutePhoto(prisma, actor, config.UPLOAD_DIR, created.id, Buffer.from("<svg></svg>")),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect((await getRoute(prisma, actor, created.id)).photo).toBeNull();
  });
});

describe("route logs", () => {
  it("lets members delete only their own logs", async () => {
    const created = await createRoute(prisma, actor, route());
    const other = await createLoginMember(prisma, orgId, "admin");
    const otherActor = { orgId: actor.orgId, memberId: other.memberId };
    const log = await createRouteLog(prisma, otherActor, created.id, { status: "project", climbedOn: "2026-12-11" });

    await expect(deleteRouteLog(prisma, actor, created.id, log.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await deleteRouteLog(prisma, otherActor, created.id, log.id);
    expect((await listRouteLogs(prisma, actor.orgId, created.id)).items).toEqual([]);
  });
});

describe("listRouteSetters", () => {
  it("lists the members who can log in", async () => {
    await createLoginMember(prisma, orgId, "child");
    await createLoginMember(prisma, orgId, "admin");
    const { items } = await listRouteSetters(prisma, Number(orgId));
    expect(items.map((item) => item.surname).sort()).toEqual(["admin", "trainer"]);
  });
});

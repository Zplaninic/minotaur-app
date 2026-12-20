import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { RouteDetailResponse } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Actor } from "./audit.js";
import { jpegSize } from "./jpeg.js";
import { getRoute } from "./routes.js";
import { requireDbId } from "./ids.js";

const routePhotoDir = (uploadDir: string): string => join(uploadDir, "routes");

// Photo file names are made here, never taken from a request.
const isPhotoFile = (file: string): boolean => /^[0-9a-f-]{36}\.jpg$/.test(file);

// Stores a new photo for the route and removes the old one. The holds were
// marked on the old photo, so they are removed too.
export const setRoutePhoto = async (
  db: Db,
  actor: Actor,
  uploadDir: string,
  routeId: string,
  photo: Uint8Array,
): Promise<RouteDetailResponse> => {
  const id = requireDbId(routeId, "Route not found");
  const size = jpegSize(photo);
  if (!size) {
    throw new AppError("VALIDATION_ERROR", 400, "The photo must be a JPEG");
  }

  const route = await db.route.findUnique({ where: { id, orgId: actor.orgId }, select: { photoFile: true } });
  if (!route) {
    throw new AppError("NOT_FOUND", 404, "Route not found");
  }

  const dir = routePhotoDir(uploadDir);
  const file = `${randomUUID()}.jpg`;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, file), photo, { flag: "wx" });

  try {
    await db.$transaction(async (tx) => {
      await tx.routeHold.deleteMany({ where: { routeId: id } });
      await tx.route.update({ where: { id }, data: { photoFile: file, photoWidth: size.width, photoHeight: size.height } });
    });
  } catch (error) {
    await rm(join(dir, file), { force: true });
    throw error;
  }

  if (route.photoFile && isPhotoFile(route.photoFile)) {
    // A file left behind only takes space; the route already points at the new one.
    await rm(join(dir, route.photoFile), { force: true }).catch(() => undefined);
  }
  return getRoute(db, actor, routeId);
};

// The bytes of the route's current photo.
export const readRoutePhoto = async (db: Db, orgId: number, uploadDir: string, routeId: string): Promise<Buffer> => {
  const route = await db.route.findUnique({
    where: { id: requireDbId(routeId, "Route not found"), orgId },
    select: { photoFile: true },
  });
  if (!route) {
    throw new AppError("NOT_FOUND", 404, "Route not found");
  }
  if (!route.photoFile || !isPhotoFile(route.photoFile)) {
    throw new AppError("NOT_FOUND", 404, "The route has no photo");
  }
  try {
    return await readFile(join(routePhotoDir(uploadDir), route.photoFile));
  } catch {
    throw new AppError("NOT_FOUND", 404, "The route has no photo");
  }
};

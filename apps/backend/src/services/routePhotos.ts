import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { RouteDetailResponse, RoutePhotoSize } from "@repo/shared";
import sharp from "sharp";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Actor } from "./audit.js";
import { jpegSize } from "./jpeg.js";
import { getRoute } from "./routes.js";
import { requireDbId } from "./ids.js";

const routePhotoDir = (uploadDir: string): string => join(uploadDir, "routes");

// Photo file names are made here, never taken from a request.
const isPhotoFile = (file: string): boolean => /^[0-9a-f-]{36}\.jpg$/.test(file);

// Sharp enough for a card in the routes list on a high-density screen.
const SMALL_WIDTH = 600;
const SMALL_QUALITY = 75;
// Far above any photo from the web app; stops a small file that unpacks into a huge picture.
const MAX_PIXELS = 50_000_000;

const smallFileOf = (file: string): string => file.replace(/\.jpg$/, "-small.jpg");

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
    for (const old of [route.photoFile, smallFileOf(route.photoFile)]) {
      await rm(join(dir, old), { force: true }).catch(() => undefined);
    }
  }
  return getRoute(db, actor, routeId);
};

// The scaled-down copy beside the photo, made the first time it is asked for.
const readSmallPhoto = async (dir: string, file: string): Promise<Buffer> => {
  const smallPath = join(dir, smallFileOf(file));
  const stored = await readFile(smallPath).catch(() => null);
  if (stored) {
    return stored;
  }
  const photo = await readFile(join(dir, file));
  const small = await sharp(photo, { limitInputPixels: MAX_PIXELS })
    .resize({ width: SMALL_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: SMALL_QUALITY })
    .toBuffer()
    .catch(() => null);
  if (!small) {
    // A photo this cannot read may still show in a browser.
    return photo;
  }
  // Renamed into place, so another request never reads half a file. Without
  // the stored copy the next request just makes it again.
  const draftPath = join(dir, `${randomUUID()}.tmp`);
  try {
    await writeFile(draftPath, small, { flag: "wx" });
    await rename(draftPath, smallPath);
  } catch {
    await rm(draftPath, { force: true }).catch(() => undefined);
  }
  return small;
};

// The bytes of the route's current photo, or of its small copy.
export const readRoutePhoto = async (
  db: Db,
  orgId: number,
  uploadDir: string,
  routeId: string,
  size?: RoutePhotoSize,
): Promise<Buffer> => {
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
    const dir = routePhotoDir(uploadDir);
    return size === "small" ? await readSmallPhoto(dir, route.photoFile) : await readFile(join(dir, route.photoFile));
  } catch {
    throw new AppError("NOT_FOUND", 404, "The route has no photo");
  }
};

import type { AscentStatus } from "@repo/shared";
import { config } from "../config.js";
import type { Db } from "../db/client.js";
import { systemActor } from "../services/audit.js";
import { isoDateIn } from "../services/dates.js";
import { createRouteLog } from "../services/routeLogs.js";
import { createUser } from "../services/users.js";
import { runCommand } from "./run.js";

// Demo climbing activity for the development database: invented climbers
// who logged the routes on the wall and commented on them, together with
// the trainers. Every name is made up. Runs only with NODE_ENV=development
// and only once: it stops when the demo climbers already exist.

// Test password of every demo climber. Development only.
const DEMO_CLIMBER_PASSWORD = "demo-climber-2026";

const CLIMBERS = [
  { name: "Luka", surname: "Babić" },
  { name: "Mia", surname: "Jurić" },
  { name: "Filip", surname: "Novak" },
  { name: "Lana", surname: "Perić" },
  { name: "Karlo", surname: "Matić" },
  { name: "Nika", surname: "Vuković" },
  { name: "Toma", surname: "Šarić" },
  { name: "Ena", surname: "Kovačević" },
] as const;

const COMMENTS = [
  "Prvi korak je najteži, poslije ide lako.",
  "Hvatište iznad krova se malo okreće, javio sam treneru.",
  "Lijepa linija! Top je dalje nego što izgleda.",
  "Za niže penjače je start dosta daleko.",
  "Probajte desnom nogom na volumen, puno lakše.",
  "Meni je ovo više 6c nego 6b+.",
  "Odličan smjer za zagrijavanje.",
  "Pazite na doskok, strunjača je malo pomaknuta.",
  "Treći pokušaj i konačno! Ključ je u kuku.",
  "Top hold is a bit greasy, brush it first.",
  "Fun moves in the middle, the finish is easy.",
  "Heel hook on the yellow volume makes the crux much easier.",
] as const;

// mulberry32: a small seeded generator, so every run makes the same data.
const seededRandom = (seed: number) => {
  let state = seed;
  return (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};
const random = seededRandom(2412);
const between = (min: number, max: number): number => min + Math.floor(random() * (max - min + 1));
const pick = <Item>(items: readonly Item[]): Item => items[between(0, items.length - 1)] as Item;
const shuffled = <Item>(items: readonly Item[]): Item[] =>
  items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);

// Email addresses are ASCII: "Šarić" becomes "saric".
const demoEmail = (name: string, surname: string): string =>
  `${name}.${surname}@climber.demo.example.com`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const DAY = 86_400_000;
const addDays = (isoDate: string, days: number): string =>
  new Date(Date.parse(`${isoDate}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

// A climber's tries on one route, oldest first: a flash only as the first,
// projects and attempts before a send.
const triesOn = (): AscentStatus[] => {
  const roll = random();
  if (roll < 0.2) {
    return ["flash"];
  }
  if (roll < 0.55) {
    return ["sent"];
  }
  if (roll < 0.8) {
    return ["attempt", "sent"];
  }
  return [pick(["project", "attempt"] as const)];
};

const seedRoute = async (db: Db, orgId: number, route: { id: number; setOn: Date }, userIds: number[], now: Date, today: string) => {
  const setOn = route.setOn.toISOString().slice(0, 10);
  const span = Math.max(daysBetween(setOn, today), 0);
  let logs = 0;
  for (const userId of userIds.slice(0, between(2, userIds.length))) {
    const tries = triesOn();
    let day = between(0, span);
    for (const status of tries) {
      await createRouteLog(
        db,
        { orgId, userId },
        String(route.id),
        { status, climbedOn: addDays(setOn, day) },
        now,
        config.GYM_TIME_ZONE,
      );
      logs++;
      day = Math.min(day + between(0, 2), span);
    }
  }

  const authors = shuffled(userIds).slice(0, between(1, 4));
  const texts = shuffled(COMMENTS);
  for (const [index, userId] of authors.entries()) {
    // Written some time after the route was set, never in the future.
    const at = Math.min(Date.parse(`${setOn}T09:00:00.000Z`) + random() * span * DAY + between(0, 12) * 3_600_000, now.getTime());
    await db.routeComment.create({ data: { routeId: route.id, userId, text: texts[index] ?? COMMENTS[0], createdAt: new Date(at) } });
  }
  return { logs, comments: authors.length };
};

await runCommand("pnpm --filter @repo/backend db:seed-climbing", {}, async (db) => {
  if (config.NODE_ENV !== "development") {
    throw new Error("db:seed-climbing runs only with NODE_ENV=development.");
  }
  const emails = CLIMBERS.map((climber) => demoEmail(climber.name, climber.surname));
  if ((await db.user.count({ where: { email: { in: emails } } })) > 0) {
    throw new Error("The demo climbing data is already there: the demo climbers exist.");
  }
  const org = await db.org.findFirst({ orderBy: { id: "asc" }, select: { id: true } });
  if (!org) {
    throw new Error("Create an org and some routes first.");
  }
  const routes = await db.route.findMany({
    where: { orgId: org.id, strippedAt: null },
    select: { id: true, name: true, grade: true, setOn: true },
    orderBy: { id: "asc" },
  });
  if (routes.length === 0) {
    throw new Error("There are no routes on the wall to climb.");
  }

  const actor = systemActor(org.id);
  const climberIds: number[] = [];
  for (const [index, climber] of CLIMBERS.entries()) {
    climberIds.push(await createUser(db, actor, { ...climber, email: emails[index] ?? "" }, "climber", DEMO_CLIMBER_PASSWORD));
  }
  const trainerIds = (
    await db.user.findMany({ where: { orgId: org.id, role: "trainer", deletedAt: null }, select: { id: true } })
  ).map((user) => user.id);

  const now = new Date();
  const today = isoDateIn(now, config.GYM_TIME_ZONE);
  const lines: string[] = [];
  for (const route of routes) {
    const { logs, comments } = await seedRoute(db, org.id, route, shuffled([...climberIds, ...trainerIds]), now, today);
    // The database names grades g6a, g6a_plus, ...
    const grade = route.grade.slice(1).replace("_plus", "+");
    lines.push(`${route.name ?? "(no name)"} ${grade}: ${logs} logs, ${comments} comments`);
  }

  return [
    `Demo climbing data added to org ${org.id}:`,
    ...lines,
    `Climber logins: ${emails.join(", ")}. Password: see DEMO_CLIMBER_PASSWORD in src/cli/seedClimbing.ts.`,
  ].join("\n");
});

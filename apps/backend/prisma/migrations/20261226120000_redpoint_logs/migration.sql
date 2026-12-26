BEGIN;

-- Projects become attempts.
UPDATE "route_log" SET "status" = 'attempt' WHERE "status" = 'project';

-- One send per climber and route: each keeps their first send (earliest
-- climb day), with the newest grade and newest rating from their sends.
WITH "sends" AS (
    SELECT "id", "routeId", "userId", "grade", "rating", "climbedOn"
    FROM "route_log"
    WHERE "status" IN ('flash', 'sent')
),
"keepers" AS (
    SELECT DISTINCT ON ("routeId", "userId") "id", "routeId", "userId"
    FROM "sends"
    ORDER BY "routeId", "userId", "climbedOn" ASC, "id" ASC
)
UPDATE "route_log" AS "log"
SET
    "grade" = (
        SELECT "s"."grade" FROM "sends" AS "s"
        WHERE "s"."routeId" = "k"."routeId" AND "s"."userId" = "k"."userId" AND "s"."grade" IS NOT NULL
        ORDER BY "s"."climbedOn" DESC, "s"."id" DESC LIMIT 1
    ),
    "rating" = (
        SELECT "s"."rating" FROM "sends" AS "s"
        WHERE "s"."routeId" = "k"."routeId" AND "s"."userId" = "k"."userId" AND "s"."rating" IS NOT NULL
        ORDER BY "s"."climbedOn" DESC, "s"."id" DESC LIMIT 1
    )
FROM "keepers" AS "k"
WHERE "log"."id" = "k"."id";

DELETE FROM "route_log" AS "log"
WHERE "log"."status" IN ('flash', 'sent')
  AND EXISTS (
    SELECT 1 FROM "route_log" AS "first"
    WHERE "first"."routeId" = "log"."routeId"
      AND "first"."userId" = "log"."userId"
      AND "first"."status" IN ('flash', 'sent')
      AND ("first"."climbedOn", "first"."id") < ("log"."climbedOn", "log"."id")
  );

-- AlterEnum: sent is renamed redpoint, project is dropped.
CREATE TYPE "ascent_status_new" AS ENUM ('flash', 'redpoint', 'attempt');
ALTER TABLE "route_log" ALTER COLUMN "status" TYPE "ascent_status_new"
    USING (CASE "status"::text WHEN 'sent' THEN 'redpoint' ELSE "status"::text END)::"ascent_status_new";
ALTER TYPE "ascent_status" RENAME TO "ascent_status_old";
ALTER TYPE "ascent_status_new" RENAME TO "ascent_status";
DROP TYPE "public"."ascent_status_old";

COMMIT;

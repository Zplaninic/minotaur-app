-- Switches over to the user columns that add_users created and the
-- users:migrate script filled. Hand-edited from Prisma's output: owner,
-- setter and actor are renamed instead of dropped and added again, so their
-- data stays.

-- DropForeignKey
ALTER TABLE "audit_event" DROP CONSTRAINT "audit_event_actorId_fkey";
ALTER TABLE "group" DROP CONSTRAINT "group_ownerId_fkey";
ALTER TABLE "login" DROP CONSTRAINT "login_memberId_fkey";
ALTER TABLE "route" DROP CONSTRAINT "route_setterId_fkey";
ALTER TABLE "route_log" DROP CONSTRAINT "route_log_memberId_fkey";
ALTER TABLE "session" DROP CONSTRAINT "session_memberId_fkey";

-- DropIndex
DROP INDEX "audit_event_actorId_idx";
DROP INDEX "group_ownerId_idx";
DROP INDEX "route_setterId_idx";
DROP INDEX "route_log_memberId_idx";
DROP INDEX "session_memberId_idx";
DROP INDEX "login_userId_key";
DROP INDEX "member_login_email_key";

-- Group owner changes in the activity log held member ids; they now hold the
-- ids of those members' users.
UPDATE "audit_event"
SET "changes" = jsonb_set(
  jsonb_set(
    "changes",
    '{owner,from}',
    COALESCE((SELECT to_jsonb(u."id") FROM "user" u WHERE u."memberId" = ("changes"->'owner'->>'from')::int), 'null'::jsonb)
  ),
  '{owner,to}',
  COALESCE((SELECT to_jsonb(u."id") FROM "user" u WHERE u."memberId" = ("changes"->'owner'->>'to')::int), 'null'::jsonb)
)
WHERE "changes" ? 'owner' AND "changes"->'owner' ? 'from';

-- Owner, setter and actor: the member columns go, the user columns take their names.
ALTER TABLE "audit_event" DROP COLUMN "actorId";
ALTER TABLE "audit_event" RENAME COLUMN "actorUserId" TO "actorId";
ALTER TABLE "audit_event" RENAME CONSTRAINT "audit_event_actorUserId_fkey" TO "audit_event_actorId_fkey";
ALTER INDEX "audit_event_actorUserId_idx" RENAME TO "audit_event_actorId_idx";

ALTER TABLE "group" DROP COLUMN "ownerId";
ALTER TABLE "group" RENAME COLUMN "ownerUserId" TO "ownerId";
ALTER TABLE "group" ALTER COLUMN "ownerId" SET NOT NULL;
ALTER TABLE "group" RENAME CONSTRAINT "group_ownerUserId_fkey" TO "group_ownerId_fkey";
ALTER INDEX "group_ownerUserId_idx" RENAME TO "group_ownerId_idx";

ALTER TABLE "route" DROP COLUMN "setterId";
ALTER TABLE "route" RENAME COLUMN "setterUserId" TO "setterId";
ALTER TABLE "route" ALTER COLUMN "setterId" SET NOT NULL;
ALTER TABLE "route" RENAME CONSTRAINT "route_setterUserId_fkey" TO "route_setterId_fkey";
ALTER INDEX "route_setterUserId_idx" RENAME TO "route_setterId_idx";

-- AlterTable
ALTER TABLE "login" DROP CONSTRAINT "login_pkey",
DROP COLUMN "memberId",
ALTER COLUMN "userId" SET NOT NULL,
ADD CONSTRAINT "login_pkey" PRIMARY KEY ("userId");

ALTER TABLE "member" DROP COLUMN "role";

ALTER TABLE "org" ALTER COLUMN "joinCode" SET NOT NULL;

ALTER TABLE "route_log" DROP COLUMN "memberId",
ALTER COLUMN "userId" SET NOT NULL;

ALTER TABLE "session" DROP COLUMN "memberId",
ALTER COLUMN "userId" SET NOT NULL;

-- DropEnum
DROP TYPE "member_role";

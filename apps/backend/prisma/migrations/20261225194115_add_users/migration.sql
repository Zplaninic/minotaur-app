-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('climber', 'trainer', 'admin');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "audit_action" ADD VALUE 'user_created';
ALTER TYPE "audit_action" ADD VALUE 'user_role_changed';
ALTER TYPE "audit_action" ADD VALUE 'user_member_linked';
ALTER TYPE "audit_action" ADD VALUE 'user_member_unlinked';
ALTER TYPE "audit_action" ADD VALUE 'user_archived';
ALTER TYPE "audit_action" ADD VALUE 'user_password_set';
ALTER TYPE "audit_action" ADD VALUE 'org_join_code_reset';

-- AlterTable
ALTER TABLE "audit_event" ADD COLUMN     "actorUserId" INTEGER,
ADD COLUMN     "userId" INTEGER;

-- AlterTable
ALTER TABLE "group" ADD COLUMN     "ownerUserId" INTEGER;

-- AlterTable
ALTER TABLE "login" ADD COLUMN     "userId" INTEGER;

-- AlterTable
ALTER TABLE "org" ADD COLUMN     "joinCode" TEXT;

-- AlterTable
ALTER TABLE "route" ADD COLUMN     "setterUserId" INTEGER;

-- AlterTable
ALTER TABLE "route_log" ADD COLUMN     "userId" INTEGER;

-- AlterTable
ALTER TABLE "session" ADD COLUMN     "userId" INTEGER;

-- CreateTable
CREATE TABLE "user" (
    "id" SERIAL NOT NULL,
    "orgId" INTEGER NOT NULL,
    "memberId" INTEGER,
    "name" TEXT NOT NULL,
    "surname" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "user_role" NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,
    "deletedAt" TIMESTAMPTZ,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_memberId_key" ON "user"("memberId");

-- CreateIndex
CREATE INDEX "user_orgId_idx" ON "user"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email") WHERE ("deletedAt" IS NULL);

-- CreateIndex
CREATE INDEX "audit_event_actorUserId_idx" ON "audit_event"("actorUserId");

-- CreateIndex
CREATE INDEX "audit_event_userId_idx" ON "audit_event"("userId");

-- CreateIndex
CREATE INDEX "group_ownerUserId_idx" ON "group"("ownerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "login_userId_key" ON "login"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "org_joinCode_key" ON "org"("joinCode");

-- CreateIndex
CREATE INDEX "route_setterUserId_idx" ON "route"("setterUserId");

-- CreateIndex
CREATE INDEX "route_log_userId_idx" ON "route_log"("userId");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login" ADD CONSTRAINT "login_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group" ADD CONSTRAINT "group_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route" ADD CONSTRAINT "route_setterUserId_fkey" FOREIGN KEY ("setterUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_log" ADD CONSTRAINT "route_log_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


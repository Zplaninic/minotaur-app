-- AlterEnum
ALTER TYPE "audit_action" ADD VALUE 'member_erased';

-- AlterTable
ALTER TABLE "member" ADD COLUMN     "erasedAt" TIMESTAMPTZ;

-- CreateIndex
CREATE UNIQUE INDEX "route_log_one_send_key" ON "route_log"("routeId", "userId") WHERE (status <> 'attempt'::ascent_status);


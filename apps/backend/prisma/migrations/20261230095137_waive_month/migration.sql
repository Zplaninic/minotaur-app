-- AlterEnum
ALTER TYPE "audit_action" ADD VALUE 'month_waived_set';

-- AlterTable
ALTER TABLE "member_month" ADD COLUMN     "waived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "waivedReason" TEXT;

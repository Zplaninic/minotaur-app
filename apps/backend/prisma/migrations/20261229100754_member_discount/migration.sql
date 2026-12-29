-- AlterEnum
ALTER TYPE "audit_action" ADD VALUE 'member_discount_set';

-- AlterTable
ALTER TABLE "member" ADD COLUMN     "discountDescription" TEXT,
ADD COLUMN     "discountPercent" SMALLINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "member_month" ADD COLUMN     "discountPercent" SMALLINT NOT NULL DEFAULT 0;

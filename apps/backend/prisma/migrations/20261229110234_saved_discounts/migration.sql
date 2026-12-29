-- AlterEnum
ALTER TYPE "audit_action" ADD VALUE 'discount_created';
ALTER TYPE "audit_action" ADD VALUE 'discount_updated';

-- AlterTable
ALTER TABLE "audit_event" ADD COLUMN     "discountId" INTEGER;

-- AlterTable
ALTER TABLE "member" ADD COLUMN     "discountId" INTEGER;

-- CreateTable
CREATE TABLE "discount" (
    "id" SERIAL NOT NULL,
    "orgId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "percent" SMALLINT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "discount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "discount_orgId_name_key" ON "discount"("orgId", "name");

-- CreateIndex
CREATE INDEX "audit_event_discountId_idx" ON "audit_event"("discountId");

-- CreateIndex
CREATE INDEX "member_discountId_idx" ON "member"("discountId");

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_discountId_fkey" FOREIGN KEY ("discountId") REFERENCES "discount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount" ADD CONSTRAINT "discount_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_discountId_fkey" FOREIGN KEY ("discountId") REFERENCES "discount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Turn the discounts entered on members into saved ones, one for each
-- description and percent in an org. The description becomes the name, or the
-- percent when there is none. Where one description has several percents, the
-- percent is added to the name, because names are unique within an org.
WITH "entered" AS (
    SELECT DISTINCT "orgId", COALESCE("discountDescription", "discountPercent" || '%') AS "base", "discountPercent" AS "percent"
    FROM "member"
    WHERE "discountPercent" > 0
)
INSERT INTO "discount" ("orgId", "name", "percent", "updatedAt")
SELECT
    "orgId",
    CASE
        WHEN COUNT(*) OVER (PARTITION BY "orgId", "base") > 1 THEN "base" || ' (' || "percent" || '%)'
        ELSE "base"
    END,
    "percent",
    CURRENT_TIMESTAMP
FROM "entered"
ORDER BY "orgId", "base", "percent";

UPDATE "member"
SET "discountId" = "discount"."id"
FROM "discount"
WHERE "member"."discountPercent" > 0
    AND "discount"."orgId" = "member"."orgId"
    AND "discount"."percent" = "member"."discountPercent"
    AND "discount"."name" IN (
        COALESCE("member"."discountDescription", "member"."discountPercent" || '%'),
        COALESCE("member"."discountDescription", "member"."discountPercent" || '%') || ' (' || "member"."discountPercent" || '%)'
    );

-- Stop, and undo everything, rather than lose a discount.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "member" WHERE "discountPercent" > 0 AND "discountId" IS NULL) THEN
        RAISE EXCEPTION 'A member discount was not turned into a saved one';
    END IF;
END $$;

-- AlterTable
ALTER TABLE "member" DROP COLUMN "discountDescription",
DROP COLUMN "discountPercent";

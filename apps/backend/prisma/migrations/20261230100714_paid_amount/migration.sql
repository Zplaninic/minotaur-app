-- AlterTable
ALTER TABLE "member_month" ADD COLUMN     "paidAmount" INTEGER;

-- Months already paid get what they cost now, the same amount shown as collected
-- so far: the price, or for daily the price times the days attended, less the discount.
UPDATE "member_month"
SET "paidAmount" = ROUND(
    COALESCE("member_month"."subscriptionPrice", 0)::numeric
    * (100 - "member_month"."discountPercent")
    * CASE
        WHEN EXISTS (
            SELECT 1 FROM "subscription"
            WHERE "subscription"."id" = "member_month"."subscriptionId" AND "subscription"."billing" = 'daily'
        ) THEN (
            SELECT COUNT(DISTINCT "training_session"."date")
            FROM "attendance"
            JOIN "training_session" ON "training_session"."id" = "attendance"."sessionId"
            WHERE "attendance"."memberId" = "member_month"."memberId"
                AND "training_session"."date" >= "member_month"."month"
                AND "training_session"."date" < "member_month"."month" + INTERVAL '1 month'
        )
        ELSE 1
    END
    / 100
)
WHERE "member_month"."paid";

-- CreateEnum
CREATE TYPE "subscription_billing" AS ENUM ('monthly', 'daily');

-- AlterTable
ALTER TABLE "subscription" ADD COLUMN     "billing" "subscription_billing" NOT NULL DEFAULT 'monthly',
ALTER COLUMN "sessionsPerWeek" DROP NOT NULL;

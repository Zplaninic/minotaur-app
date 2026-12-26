-- DropForeignKey
ALTER TABLE "hold_color" DROP CONSTRAINT "hold_color_orgId_fkey";

-- DropForeignKey
ALTER TABLE "route" DROP CONSTRAINT "route_holdColorId_fkey";

-- DropIndex
DROP INDEX "route_holdColorId_idx";

-- AlterTable
ALTER TABLE "route" DROP COLUMN "holdColorId";

-- DropTable
DROP TABLE "hold_color";

-- CreateTable
CREATE TABLE "grade_band" (
    "id" SERIAL NOT NULL,
    "orgId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "hex" TEXT NOT NULL,
    "gradeFrom" "french_grade" NOT NULL,
    "gradeTo" "french_grade" NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "grade_band_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "grade_band_orgId_name_key" ON "grade_band"("orgId", "name");

-- AddForeignKey
ALTER TABLE "grade_band" ADD CONSTRAINT "grade_band_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Every existing org starts with Minotaur's bands.
INSERT INTO "grade_band" ("orgId", "name", "hex", "gradeFrom", "gradeTo", "updatedAt")
SELECT "org"."id", band.name, band.hex, band."gradeFrom"::"french_grade", band."gradeTo"::"french_grade", CURRENT_TIMESTAMP
FROM "org"
CROSS JOIN (VALUES
    ('Red', '#e53935', '3', '4+'),
    ('Green', '#43a047', '5a', '5c'),
    ('Blue', '#1e88e5', '6a', '6b'),
    ('Yellow', '#fdd835', '6b+', '6c'),
    ('Purple', '#8e24aa', '6c+', '7a'),
    ('Black', '#212121', '7a+', '7b')
) AS band(name, hex, "gradeFrom", "gradeTo");

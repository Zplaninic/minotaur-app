-- CreateEnum
CREATE TYPE "french_grade" AS ENUM ('3a', '3a+', '3b', '3b+', '3c', '3c+', '4a', '4a+', '4b', '4b+', '4c', '4c+', '5a', '5a+', '5b', '5b+', '5c', '5c+', '6a', '6a+', '6b', '6b+', '6c', '6c+', '7a', '7a+', '7b', '7b+', '7c', '7c+', '8a', '8a+', '8b', '8b+', '8c', '8c+', '9a', '9a+', '9b', '9b+', '9c');

-- CreateEnum
CREATE TYPE "hold_role" AS ENUM ('start', 'hand', 'foot', 'finish');

-- CreateEnum
CREATE TYPE "ascent_status" AS ENUM ('flash', 'sent', 'project', 'attempt');

-- CreateTable
CREATE TABLE "sector" (
    "id" SERIAL NOT NULL,
    "orgId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "sector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hold_color" (
    "id" SERIAL NOT NULL,
    "orgId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "hex" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "hold_color_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route" (
    "id" SERIAL NOT NULL,
    "orgId" INTEGER NOT NULL,
    "sectorId" INTEGER NOT NULL,
    "name" TEXT,
    "grade" "french_grade" NOT NULL,
    "holdColorId" INTEGER,
    "setterId" INTEGER NOT NULL,
    "setOn" DATE NOT NULL,
    "strippedAt" TIMESTAMPTZ,
    "photoFile" TEXT,
    "photoWidth" INTEGER,
    "photoHeight" INTEGER,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "route_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_hold" (
    "id" SERIAL NOT NULL,
    "routeId" INTEGER NOT NULL,
    "position" SMALLINT NOT NULL,
    "role" "hold_role" NOT NULL,
    "cx" DOUBLE PRECISION NOT NULL,
    "cy" DOUBLE PRECISION NOT NULL,
    "rx" DOUBLE PRECISION NOT NULL,
    "ry" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "route_hold_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_log" (
    "id" SERIAL NOT NULL,
    "routeId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "status" "ascent_status" NOT NULL,
    "climbedOn" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "route_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sector_orgId_name_key" ON "sector"("orgId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "hold_color_orgId_name_key" ON "hold_color"("orgId", "name");

-- CreateIndex
CREATE INDEX "route_orgId_idx" ON "route"("orgId");

-- CreateIndex
CREATE INDEX "route_sectorId_idx" ON "route"("sectorId");

-- CreateIndex
CREATE INDEX "route_holdColorId_idx" ON "route"("holdColorId");

-- CreateIndex
CREATE INDEX "route_setterId_idx" ON "route"("setterId");

-- CreateIndex
CREATE UNIQUE INDEX "route_hold_routeId_position_key" ON "route_hold"("routeId", "position");

-- CreateIndex
CREATE INDEX "route_log_routeId_idx" ON "route_log"("routeId");

-- CreateIndex
CREATE INDEX "route_log_memberId_idx" ON "route_log"("memberId");

-- AddForeignKey
ALTER TABLE "sector" ADD CONSTRAINT "sector_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hold_color" ADD CONSTRAINT "hold_color_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route" ADD CONSTRAINT "route_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "org"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route" ADD CONSTRAINT "route_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES "sector"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route" ADD CONSTRAINT "route_holdColorId_fkey" FOREIGN KEY ("holdColorId") REFERENCES "hold_color"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route" ADD CONSTRAINT "route_setterId_fkey" FOREIGN KEY ("setterId") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_hold" ADD CONSTRAINT "route_hold_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_log" ADD CONSTRAINT "route_log_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_log" ADD CONSTRAINT "route_log_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "route_comment" (
    "id" SERIAL NOT NULL,
    "routeId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "route_comment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "route_comment_routeId_idx" ON "route_comment"("routeId");

-- CreateIndex
CREATE INDEX "route_comment_userId_idx" ON "route_comment"("userId");

-- AddForeignKey
ALTER TABLE "route_comment" ADD CONSTRAINT "route_comment_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_comment" ADD CONSTRAINT "route_comment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

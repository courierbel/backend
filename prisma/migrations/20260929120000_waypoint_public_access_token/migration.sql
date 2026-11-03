-- AlterTable
ALTER TABLE "waypoints" ADD COLUMN "publicAccessToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "waypoints_publicAccessToken_key" ON "waypoints"("publicAccessToken");

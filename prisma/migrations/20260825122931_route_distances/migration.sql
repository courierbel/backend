/*
  Warnings:

  - You are about to drop the column `distance` on the `routes` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "routes" DROP COLUMN "distance";

-- CreateTable
CREATE TABLE "route_zones" (
    "id" SERIAL NOT NULL,
    "name" TEXT,
    "geojson" JSONB,

    CONSTRAINT "route_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_to_zones" (
    "id" SERIAL NOT NULL,
    "routeId" INTEGER NOT NULL,
    "zoneId" INTEGER NOT NULL,
    "distance" INTEGER NOT NULL,

    CONSTRAINT "route_to_zones_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "route_to_zones" ADD CONSTRAINT "route_to_zones_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_to_zones" ADD CONSTRAINT "route_to_zones_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "route_zones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

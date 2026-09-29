/*
  Warnings:

  - You are about to drop the `route_to_zones` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "route_to_zones" DROP CONSTRAINT "route_to_zones_routeId_fkey";

-- DropForeignKey
ALTER TABLE "route_to_zones" DROP CONSTRAINT "route_to_zones_zoneId_fkey";

-- DropTable
DROP TABLE "route_to_zones";

-- CreateTable
CREATE TABLE "waypoint_to_zones" (
    "id" SERIAL NOT NULL,
    "waypointId" INTEGER NOT NULL,
    "zoneId" INTEGER NOT NULL,
    "distance" INTEGER NOT NULL,
    "path" JSONB,

    CONSTRAINT "waypoint_to_zones_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "waypoint_to_zones" ADD CONSTRAINT "waypoint_to_zones_waypointId_fkey" FOREIGN KEY ("waypointId") REFERENCES "waypoints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waypoint_to_zones" ADD CONSTRAINT "waypoint_to_zones_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "route_zones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "WaypointType" AS ENUM ('DELIVERY', 'PICKUP', 'RETURN');

-- CreateTable
CREATE TABLE "routes" (
    "id" SERIAL NOT NULL,
    "customerId" INTEGER NOT NULL,
    "courierId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waypoints" (
    "id" SERIAL NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "entrance" TEXT NOT NULL,
    "floor" TEXT,
    "apartment" TEXT,
    "waypointType" "WaypointType",
    "arrivalStart" TIMESTAMP(3),
    "arrivalEnd" TIMESTAMP(3),
    "actualArrivalTime" TIMESTAMP(3),
    "comment" TEXT,
    "routeId" INTEGER NOT NULL,

    CONSTRAINT "waypoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" SERIAL NOT NULL,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_on_waypoints" (
    "id" SERIAL NOT NULL,
    "deliveryId" INTEGER NOT NULL,
    "waypointId" INTEGER NOT NULL,

    CONSTRAINT "delivery_on_waypoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_items" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "isPrepared" BOOLEAN NOT NULL DEFAULT false,
    "isReturned" BOOLEAN NOT NULL DEFAULT false,
    "deliveryId" INTEGER NOT NULL,

    CONSTRAINT "delivery_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "routes_customerId_key" ON "routes"("customerId");

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "couriers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waypoints" ADD CONSTRAINT "waypoints_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_on_waypoints" ADD CONSTRAINT "delivery_on_waypoints_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_on_waypoints" ADD CONSTRAINT "delivery_on_waypoints_waypointId_fkey" FOREIGN KEY ("waypointId") REFERENCES "waypoints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_items" ADD CONSTRAINT "delivery_items_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

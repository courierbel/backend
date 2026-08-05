-- CreateEnum
CREATE TYPE "CourierShiftStatus" AS ENUM ('OFFLINE', 'ONLINE', 'BREAK');

-- CreateTable
CREATE TABLE "courier_presences" (
    "id" SERIAL NOT NULL,
    "shiftStatus" "CourierShiftStatus" NOT NULL DEFAULT 'OFFLINE',
    "lastSeenAt" TIMESTAMP(3),
    "courierId" INTEGER NOT NULL,

    CONSTRAINT "courier_presences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "courier_presences_courierId_key" ON "courier_presences"("courierId");

-- AddForeignKey
ALTER TABLE "courier_presences" ADD CONSTRAINT "courier_presences_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "couriers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

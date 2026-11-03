-- CreateTable
CREATE TABLE "courier_shifts" (
    "id" SERIAL NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "courierId" INTEGER NOT NULL,

    CONSTRAINT "courier_shifts_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "courier_shifts" ADD CONSTRAINT "courier_shifts_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "couriers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

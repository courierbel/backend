-- CreateEnum
CREATE TYPE "CourierViehicleType" AS ENUM ('CAR', 'BIKE', 'FOOT');

-- AlterTable
ALTER TABLE "courier_presences" ADD COLUMN     "vehicleType" "CourierViehicleType" NOT NULL DEFAULT 'FOOT';

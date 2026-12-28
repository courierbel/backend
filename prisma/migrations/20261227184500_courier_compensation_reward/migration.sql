-- CreateEnum
CREATE TYPE "CourierCompensationType" AS ENUM ('PERCENT', 'SALARY');

-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'REWARD';

-- AlterTable
ALTER TABLE "couriers" ADD COLUMN "compensationType" "CourierCompensationType" NOT NULL DEFAULT 'PERCENT';

-- AlterTable
ALTER TABLE "routes" ADD COLUMN "rewardTransactionId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "routes_rewardTransactionId_key" ON "routes"("rewardTransactionId");

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_rewardTransactionId_fkey" FOREIGN KEY ("rewardTransactionId") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

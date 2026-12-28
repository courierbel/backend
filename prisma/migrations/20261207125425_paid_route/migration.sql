/*
  Warnings:

  - A unique constraint covering the columns `[paymentTransactionId]` on the table `routes` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "routes" ADD COLUMN     "paymentTransactionId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "routes_paymentTransactionId_key" ON "routes"("paymentTransactionId");

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_paymentTransactionId_fkey" FOREIGN KEY ("paymentTransactionId") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- DropIndex
DROP INDEX "customer_sender_data_customerId_key";

-- AlterTable
ALTER TABLE "customer_sender_data" ADD COLUMN     "displayName" TEXT,
ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "customer_sender_data_customerId_idx" ON "customer_sender_data"("customerId");

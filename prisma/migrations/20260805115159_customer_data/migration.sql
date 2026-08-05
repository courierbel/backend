-- CreateTable
CREATE TABLE "customer_sender_data" (
    "id" SERIAL NOT NULL,
    "address" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "phone" TEXT,
    "entrance" TEXT,
    "floor" TEXT,
    "flat" TEXT,
    "customerId" INTEGER NOT NULL,

    CONSTRAINT "customer_sender_data_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_legal_data" (
    "id" SERIAL NOT NULL,
    "organizationName" TEXT,
    "unp" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "postcode" TEXT,
    "responsiblePerson" TEXT,
    "basedOn" TEXT,
    "currentAccount" TEXT,
    "bankName" TEXT,
    "bankBin" TEXT,
    "bankAddress" TEXT,
    "bankPostcode" TEXT,
    "customerId" INTEGER NOT NULL,

    CONSTRAINT "customer_legal_data_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_sender_data_customerId_key" ON "customer_sender_data"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "customer_legal_data_customerId_key" ON "customer_legal_data"("customerId");

-- AddForeignKey
ALTER TABLE "customer_sender_data" ADD CONSTRAINT "customer_sender_data_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_legal_data" ADD CONSTRAINT "customer_legal_data_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "branchId" INTEGER;

-- AlterTable
ALTER TABLE "Incoming" ADD COLUMN     "branchId" INTEGER,
ADD COLUMN     "jobWorkOutgoingId" INTEGER;

-- AlterTable
ALTER TABLE "Outgoing" ADD COLUMN     "branchId" INTEGER,
ADD COLUMN     "jobWork" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "branchId" INTEGER;

-- AlterTable
ALTER TABLE "ReturnDoc" ADD COLUMN     "branchId" INTEGER;

-- CreateTable
CREATE TABLE "Branch" (
    "id" SERIAL NOT NULL,
    "businessId" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "stateCode" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "pincode" TEXT,
    "invoicePrefix" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemRate" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER NOT NULL,
    "fromDate" TIMESTAMP(3) NOT NULL,
    "gstRate" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "cessRate" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "cessPerUnit" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ItemRate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Branch_businessId_idx" ON "Branch"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "Branch_businessId_gstin_key" ON "Branch"("businessId", "gstin");

-- CreateIndex
CREATE INDEX "ItemRate_itemId_idx" ON "ItemRate"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemRate_itemId_fromDate_key" ON "ItemRate"("itemId", "fromDate");

-- AddForeignKey
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemRate" ADD CONSTRAINT "ItemRate_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;


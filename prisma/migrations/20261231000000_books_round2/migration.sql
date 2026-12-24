-- AlterTable
ALTER TABLE "Incoming" ADD COLUMN     "itcReversed" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "itcReversedAt" TIMESTAMP(3),
ADD COLUMN     "tds" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "tdsRate" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Outgoing" ADD COLUMN     "amendedAt" TIMESTAMP(3),
ADD COLUMN     "originalInvoiceDate" TIMESTAMP(3),
ADD COLUMN     "originalInvoiceNo" TEXT,
ADD COLUMN     "tcs" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "tcsRate" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "adjustedOutgoingId" INTEGER,
ADD COLUMN     "advance" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "advanceCess" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "advanceCgst" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "advanceGstRate" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "advanceIgst" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "advanceSgst" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "advanceTaxable" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "placeOfSupply" TEXT,
ADD COLUMN     "tds" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "tdsSection" TEXT;

-- AlterTable
ALTER TABLE "ReturnDoc" ADD COLUMN     "amendedAt" TIMESTAMP(3),
ADD COLUMN     "originalNoteDate" TIMESTAMP(3),
ADD COLUMN     "originalNoteNo" TEXT;

-- CreateTable
CREATE TABLE "GstFiling" (
    "id" SERIAL NOT NULL,
    "businessId" INTEGER NOT NULL DEFAULT 0,
    "returnType" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "filedAt" TIMESTAMP(3) NOT NULL,
    "arn" TEXT,
    "taxPaid" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "interest" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "lateFee" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GstFiling_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerAccount" (
    "id" SERIAL NOT NULL,
    "businessId" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "openingBalance" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "depreciationRate" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Journal" (
    "id" SERIAL NOT NULL,
    "businessId" INTEGER NOT NULL DEFAULT 0,
    "date" TIMESTAMP(3) NOT NULL,
    "debitAccountId" INTEGER NOT NULL,
    "creditAccountId" INTEGER NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "note" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Journal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GstFiling_businessId_idx" ON "GstFiling"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "GstFiling_businessId_returnType_period_key" ON "GstFiling"("businessId", "returnType", "period");

-- CreateIndex
CREATE INDEX "LedgerAccount_businessId_idx" ON "LedgerAccount"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerAccount_businessId_name_key" ON "LedgerAccount"("businessId", "name");

-- CreateIndex
CREATE INDEX "Journal_date_idx" ON "Journal"("date");

-- CreateIndex
CREATE INDEX "Journal_businessId_idx" ON "Journal"("businessId");

-- AddForeignKey
ALTER TABLE "GstFiling" ADD CONSTRAINT "GstFiling_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Journal" ADD CONSTRAINT "Journal_debitAccountId_fkey" FOREIGN KEY ("debitAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Journal" ADD CONSTRAINT "Journal_creditAccountId_fkey" FOREIGN KEY ("creditAccountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Journal" ADD CONSTRAINT "Journal_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


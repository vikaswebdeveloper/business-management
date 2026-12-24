-- AlterTable
ALTER TABLE "Incoming" ADD COLUMN     "billOfEntryDate" TIMESTAMP(3),
ADD COLUMN     "billOfEntryNo" TEXT,
ADD COLUMN     "portCode" TEXT;

-- AlterTable
ALTER TABLE "IncomingLine" ADD COLUMN     "discountPct" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "cessPerUnit" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "hsnDescription" TEXT,
ADD COLUMN     "isService" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "openingQty" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "openingValue" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Outgoing" ADD COLUMN     "lut" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "OutgoingLine" ADD COLUMN     "discountPct" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ReturnDoc" ADD COLUMN     "originalIncomingId" INTEGER,
ADD COLUMN     "originalOutgoingId" INTEGER,
ADD COLUMN     "reasonCode" TEXT;

-- AlterTable
ALTER TABLE "ReturnLine" ADD COLUMN     "discountPct" DECIMAL(65,30) NOT NULL DEFAULT 0;


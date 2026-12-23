-- DropIndex
DROP INDEX "Option_kind_name_key";

-- DropIndex
DROP INDEX "Item_name_key";

-- AlterTable
ALTER TABLE "Option" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Party" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Staff" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Incoming" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Outgoing" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StaffPayment" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "businessId" INTEGER,
ADD COLUMN     "orgId" INTEGER;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "businessId" INTEGER;

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "businessId" INTEGER;

-- AlterTable
ALTER TABLE "Setting" DROP CONSTRAINT "Setting_pkey",
ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "id" SERIAL NOT NULL,
ADD CONSTRAINT "Setting_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "ReturnDoc" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StockAdjustment" ADD COLUMN     "businessId" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Organization" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "businessLimit" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Business" (
    "id" SERIAL NOT NULL,
    "orgId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'TRANSPORT',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Business_pkey" PRIMARY KEY ("id")
);

-- Backfill: when the database already holds data, move all of it into a first organisation and business.
INSERT INTO "Organization" ("name", "businessLimit")
SELECT 'Demo organisation', 5
WHERE EXISTS (SELECT 1 FROM "User") OR EXISTS (SELECT 1 FROM "Option") OR EXISTS (SELECT 1 FROM "Item")
   OR EXISTS (SELECT 1 FROM "Party") OR EXISTS (SELECT 1 FROM "Setting");

INSERT INTO "Business" ("orgId", "name", "type")
SELECT o."id", COALESCE((SELECT "value" FROM "Setting" WHERE "key" = 'businessName' LIMIT 1), 'My business'), 'TRANSPORT'
FROM "Organization" o ORDER BY o."id" LIMIT 1;

UPDATE "Option" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "Item" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "Party" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "Staff" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "Incoming" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "Outgoing" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "Payment" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "Expense" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "StaffPayment" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "ReturnDoc" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "StockAdjustment" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "Setting" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "AuditLog" SET "businessId" = (SELECT MIN("id") FROM "Business");
UPDATE "User" SET "orgId" = (SELECT MIN("id") FROM "Organization"), "businessId" = (SELECT MIN("id") FROM "Business");

-- CreateIndex
CREATE INDEX "Business_orgId_idx" ON "Business"("orgId");

-- CreateIndex
CREATE INDEX "Option_businessId_idx" ON "Option"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "Option_businessId_kind_name_key" ON "Option"("businessId", "kind", "name");

-- CreateIndex
CREATE INDEX "Item_businessId_idx" ON "Item"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "Item_businessId_name_key" ON "Item"("businessId", "name");

-- CreateIndex
CREATE INDEX "Party_businessId_idx" ON "Party"("businessId");

-- CreateIndex
CREATE INDEX "Staff_businessId_idx" ON "Staff"("businessId");

-- CreateIndex
CREATE INDEX "Incoming_businessId_idx" ON "Incoming"("businessId");

-- CreateIndex
CREATE INDEX "Outgoing_businessId_idx" ON "Outgoing"("businessId");

-- CreateIndex
CREATE INDEX "Payment_businessId_idx" ON "Payment"("businessId");

-- CreateIndex
CREATE INDEX "Expense_businessId_idx" ON "Expense"("businessId");

-- CreateIndex
CREATE INDEX "StaffPayment_businessId_idx" ON "StaffPayment"("businessId");

-- CreateIndex
CREATE INDEX "AuditLog_businessId_idx" ON "AuditLog"("businessId");

-- CreateIndex
CREATE INDEX "Setting_businessId_idx" ON "Setting"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "Setting_businessId_key_key" ON "Setting"("businessId", "key");

-- CreateIndex
CREATE INDEX "ReturnDoc_businessId_idx" ON "ReturnDoc"("businessId");

-- CreateIndex
CREATE INDEX "StockAdjustment_businessId_idx" ON "StockAdjustment"("businessId");

-- AddForeignKey
ALTER TABLE "Option" ADD CONSTRAINT "Option_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Party" ADD CONSTRAINT "Party_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Staff" ADD CONSTRAINT "Staff_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incoming" ADD CONSTRAINT "Incoming_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Outgoing" ADD CONSTRAINT "Outgoing_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffPayment" ADD CONSTRAINT "StaffPayment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReturnDoc" ADD CONSTRAINT "ReturnDoc_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Business" ADD CONSTRAINT "Business_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


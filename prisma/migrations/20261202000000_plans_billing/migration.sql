-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "paidUntil" TIMESTAMP(3),
ADD COLUMN     "planCode" TEXT;

-- CreateTable
CREATE TABLE "PlanOrder" (
    "id" SERIAL NOT NULL,
    "orgId" INTEGER NOT NULL,
    "planCode" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "razorpayOrderId" TEXT NOT NULL,
    "razorpayPaymentId" TEXT,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "PlanOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlanOrder_razorpayOrderId_key" ON "PlanOrder"("razorpayOrderId");

-- CreateIndex
CREATE INDEX "PlanOrder_orgId_createdAt_idx" ON "PlanOrder"("orgId", "createdAt");

-- AddForeignKey
ALTER TABLE "PlanOrder" ADD CONSTRAINT "PlanOrder_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Customers that exist before billing was introduced keep full access for one year.
UPDATE "Organization" SET "paidUntil" = CURRENT_TIMESTAMP + interval '1 year';

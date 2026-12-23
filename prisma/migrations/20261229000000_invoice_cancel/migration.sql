-- AlterTable
ALTER TABLE "Outgoing" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cancelledAt" TIMESTAMP(3);


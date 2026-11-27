-- Trucks are plain text on each entry now (no separate truck list). Keep the numbers already saved.
ALTER TABLE "Incoming" ADD COLUMN "truckNo" TEXT;
ALTER TABLE "Outgoing" ADD COLUMN "truckNo" TEXT;
UPDATE "Incoming" i SET "truckNo" = t."number" FROM "Truck" t WHERE i."truckId" = t."id";
UPDATE "Outgoing" o SET "truckNo" = t."number" FROM "Truck" t WHERE o."truckId" = t."id";
ALTER TABLE "Incoming" DROP CONSTRAINT "Incoming_truckId_fkey";
ALTER TABLE "Outgoing" DROP CONSTRAINT "Outgoing_truckId_fkey";
ALTER TABLE "Incoming" DROP COLUMN "truckId";
ALTER TABLE "Outgoing" DROP COLUMN "truckId";
DROP TABLE "Truck";

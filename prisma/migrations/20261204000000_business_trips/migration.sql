-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "trips" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "type" SET DEFAULT 'GENERAL';


-- Transport businesses keep recording trips
UPDATE "Business" SET "trips" = true WHERE "type" = 'TRANSPORT';

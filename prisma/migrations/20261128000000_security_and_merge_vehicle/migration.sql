-- Vehicle number and truck number were the same thing. Keep one (truckNo).
UPDATE "Incoming" SET "truckNo" = "vehicleNo" WHERE "truckNo" IS NULL AND "vehicleNo" IS NOT NULL;
ALTER TABLE "Incoming" DROP COLUMN "vehicleNo";

-- Login throttling stored in the database so it works on every server.
CREATE TABLE "LoginAttempt" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("key")
);

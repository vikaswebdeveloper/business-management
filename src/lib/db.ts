import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function create() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

const g = globalThis as unknown as { __prisma?: ReturnType<typeof create> };

export const db = g.__prisma ?? create();
if (process.env.NODE_ENV !== "production") g.__prisma = db;

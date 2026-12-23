import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { dbUrl } from "@/lib/db-url";

/**
 * The plain database client. It does NOT filter by business. Only use it for things that are not inside one business:
 * users, sessions, organisations, businesses and login attempts. Everything else goes through `db` from "@/lib/db".
 */
function create() {
  const adapter = new PrismaPg({ connectionString: dbUrl(process.env.DATABASE_URL) });
  return new PrismaClient({ adapter });
}

const g = globalThis as unknown as { __prismaRaw?: PrismaClient };

export const rawDb: PrismaClient = g.__prismaRaw ?? create();
if (process.env.NODE_ENV !== "production") g.__prismaRaw = rawDb;

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { dbUrl } from "../src/lib/db-url";

// The plain client (no business filter) for the command-line scripts.
export const raw = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl(process.env.DATABASE_URL) }) });

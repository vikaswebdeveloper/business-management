import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Neon: DIRECT_URL is the direct (non pooled) connection, used for migrations
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});

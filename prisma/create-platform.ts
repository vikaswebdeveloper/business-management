// Creates the platform owner login (the person who runs the whole service). Safe to run on a real database.
//   PLATFORM_USERNAME=you PLATFORM_NAME="Your Name" PLATFORM_PASSWORD='a-long-password-1' npm run db:create-platform
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { dbUrl } from "../src/lib/db-url";
import { hashPassword } from "../src/lib/password";
import { passwordProblem } from "../src/lib/password-policy";

const raw = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl(process.env.DATABASE_URL) }) });

async function main() {
  const username = (process.env.PLATFORM_USERNAME ?? "").trim().toLowerCase();
  const name = (process.env.PLATFORM_NAME ?? "").trim();
  const password = process.env.PLATFORM_PASSWORD ?? "";
  if (!/^[a-z0-9._-]{3,30}$/.test(username) || !name || !password) {
    console.log("Set PLATFORM_USERNAME (3-30 letters/numbers), PLATFORM_NAME and PLATFORM_PASSWORD, then run again.");
    process.exitCode = 1;
    return;
  }
  const problem = passwordProblem(password, username);
  if (problem) {
    console.log(`Password not accepted: ${problem}`);
    process.exitCode = 1;
    return;
  }
  if (await raw.user.findUnique({ where: { username } })) {
    console.log(`The username "${username}" already exists. Nothing was changed.`);
    process.exitCode = 1;
    return;
  }
  await raw.user.create({ data: { username, name, role: "PLATFORM", passwordHash: await hashPassword(password) } });
  console.log(`Platform owner "${username}" created. Log in at /login.`);
}

main().finally(() => raw.$disconnect());

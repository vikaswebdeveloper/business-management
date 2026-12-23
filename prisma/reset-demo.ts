import { raw } from "./client";
import { resetDemo } from "../src/lib/demo-reset";

// Puts the public demo account back to its starting state now. The website does this by itself every week.
async function main() {
  const done = await resetDemo(raw);
  console.log(done ? `Demo account refreshed (business ${done.businessId}).` : "No demo account found. Nothing was changed.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await raw.$disconnect();
  });

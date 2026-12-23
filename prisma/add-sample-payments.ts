import { raw } from "./client";
import { samplePlanPayments } from "../src/lib/sample-data";

// Adds a sample payment history (marked "sample_") to the customer whose administrator has this email:
//   SAMPLE_PAYMENTS_FOR=admin@example.com npm run db:sample-payments
// Nothing changes if that customer already has payments.
async function main() {
  const email = (process.env.SAMPLE_PAYMENTS_FOR ?? "").trim().toLowerCase();
  if (!email) throw new Error("Set SAMPLE_PAYMENTS_FOR to the administrator's email");
  const admin = await raw.user.findFirst({ where: { OR: [{ username: email }, { email }], role: "ADMIN" } });
  if (!admin?.orgId) throw new Error(`No administrator with the email ${email}`);
  const n = await samplePlanPayments(raw, admin.orgId);
  console.log(n ? `Added ${n} sample payments.` : "This customer already has payments. Nothing was changed.");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await raw.$disconnect();
  });

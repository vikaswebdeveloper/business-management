import "server-only";
import { getCurrentUser } from "@/lib/auth";
import { NoBusinessError } from "@/lib/tenant";

/** The business the logged-in person is working in right now. Throws when there is none. */
export async function activeBusinessId(): Promise<number> {
  const user = await getCurrentUser();
  if (!user?.business) throw new NoBusinessError();
  return user.business.id;
}

/** False once the plan has ended (grace period or locked): the app is then read-only. */
export async function activeCanWrite(): Promise<boolean> {
  const user = await getCurrentUser();
  return !!user?.business && user.plan.state === "ACTIVE";
}

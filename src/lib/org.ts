import "server-only";
import { rawDb } from "@/lib/db-raw";

/** A business of this organisation that is switched on, or null. The only way an admin may pick a business to work in. */
export async function ownBusiness(orgId: number, businessId: number) {
  if (!Number.isInteger(businessId)) return null;
  return rawDb.business.findFirst({ where: { id: businessId, orgId, active: true } });
}

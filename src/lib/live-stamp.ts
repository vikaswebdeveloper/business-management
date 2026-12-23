import { getCurrentUser } from "@/lib/auth";
import { rawDb } from "@/lib/db-raw";

// A tiny "has anything changed?" marker for the open page: only numbers, never any data. Read by /api/live
// and rendered into the page, so the browser knows what it started from.

export async function liveStamp(): Promise<string | null> {
  const me = await getCurrentUser();
  if (!me) return null;
  if (me.role === "PLATFORM") {
    const [orders, enquiries, emails, orgs, users] = await Promise.all([
      rawDb.planOrder.aggregate({ _max: { id: true, paidAt: true } }),
      rawDb.enquiry.aggregate({ _max: { id: true }, _count: { id: true } }),
      rawDb.emailLog.aggregate({ _max: { id: true } }),
      rawDb.organization.aggregate({ _max: { id: true }, _count: { id: true } }),
      rawDb.user.count(),
    ]);
    return [orders._max.id, orders._max.paidAt?.getTime(), enquiries._max.id, enquiries._count.id, emails._max.id, orgs._max.id, orgs._count.id, users].join(".");
  }
  const org = me.orgId ? await rawDb.organization.findUnique({ where: { id: me.orgId }, select: { paidUntil: true, businessLimit: true } }) : null;
  const plan = `${org?.paidUntil?.getTime() ?? 0}.${org?.businessLimit ?? 0}`;
  if (me.business) {
    const last = await rawDb.auditLog.aggregate({ where: { businessId: me.business.id }, _max: { id: true } });
    return `b${me.business.id}.${last._max.id ?? 0}.${plan}`;
  }
  // an administrator who has not opened a business: any change in any of their businesses
  const [last, businesses, logins] = await Promise.all([
    rawDb.auditLog.aggregate({ where: { business: { orgId: me.orgId ?? -1 } }, _max: { id: true } }),
    rawDb.business.count({ where: { orgId: me.orgId ?? -1, active: true } }),
    rawDb.user.count({ where: { orgId: me.orgId ?? -1, active: true } }),
  ]);
  return `o.${last._max.id ?? 0}.${businesses}.${logins}.${plan}`;
}

// Keeps every business's data apart. Plain module (relative imports only) so the seed script and the tests can use it too.
import type { PrismaClient } from "../generated/prisma/client";

/** Models that carry a businessId column. */
export const DIRECT_MODELS = new Set([
  "Option",
  "GstFiling",
  "LedgerAccount",
  "Journal",
  "Branch",
  "Order",
  "Item",
  "Party",
  "Staff",
  "Incoming",
  "Outgoing",
  "Payment",
  "Expense",
  "StaffPayment",
  "ReturnDoc",
  "StockAdjustment",
  "AuditLog",
  "Setting",
]);

/** Line models have no businessId of their own: they belong to a parent document that does. */
export const LINE_MODELS: Record<string, string> = {
  IncomingLine: "incoming",
  OutgoingLine: "outgoing",
  ReturnLine: "returnDoc",
  ItemRate: "item",
  OrderLine: "order",
};

export class NoBusinessError extends Error {
  constructor() {
    super("No business is selected for this request");
    this.name = "NoBusinessError";
  }
}

export class ReadOnlyError extends Error {
  constructor() {
    super("The plan has ended: records can be viewed but not changed");
    this.name = "ReadOnlyError";
  }
}

const WRITE_OPS = new Set(["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]);

const WHERE_OPS = new Set([
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "findUnique",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
]);

const READ_OPS = new Set(["findFirst", "findFirstOrThrow", "findMany", "findUnique", "findUniqueOrThrow", "count", "aggregate", "groupBy"]);

/**
 * A cancelled sales invoice keeps its number but counts nowhere, so every read of sales (and their lines) skips it
 * unless the query says otherwise: wrap an Outgoing where in withCancelled() to include them, or ask for
 * { cancelled: true } to list only cancelled ones.
 */
export function withCancelled<W extends object>(where: W) {
  return { AND: [where, { OR: [{ cancelled: true }, { cancelled: false }] }] };
}
const mentionsCancelled = (where: unknown) => JSON.stringify(where ?? {}).includes("\"cancelled\"");
// Job work (src/lib/job-work.ts): goods sent to a job worker on a challan (Outgoing.jobWork) and received back
// (Incoming.jobWorkOutgoingId) are no sale or purchase, so reads hide them unless the where names the field.
const mentionsJobWork = (where: unknown) => JSON.stringify(where ?? {}).includes("\"jobWork\"");
const mentionsJobWorkReturn = (where: unknown) => JSON.stringify(where ?? {}).includes("\"jobWorkOutgoingId\"");

type Args = Record<string, unknown> & { where?: Record<string, unknown>; data?: unknown; create?: Record<string, unknown> };

/**
 * Returns a client where every query on business data is limited to one business:
 *  - reads, updates and deletes get "businessId = <current>" added, so another business's rows are simply not found
 *  - creates get the current businessId, whatever the caller put in the data
 *  - if no business can be resolved the query fails (it never falls back to "all businesses")
 * `canWrite`, when given, is asked before every change: false means the plan has ended and nothing may be saved.
 * `resolve` says which business is current. In the app it comes from the logged-in session.
 */
export function scopeTo(client: PrismaClient, resolve: () => Promise<number>, canWrite?: () => Promise<boolean>) {
  return client.$extends({
    name: "business-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const a = { ...((args ?? {}) as Args) };
          if (canWrite && WRITE_OPS.has(operation) && (DIRECT_MODELS.has(model) || LINE_MODELS[model]) && !(await canWrite())) {
            throw new ReadOnlyError();
          }
          if (DIRECT_MODELS.has(model)) {
            const businessId = await resolve();
            if (WHERE_OPS.has(operation)) a.where = { ...(a.where ?? {}), businessId };
            if (model === "Outgoing" && READ_OPS.has(operation) && !mentionsCancelled(args && (args as Args).where)) a.where = { ...a.where, cancelled: false };
            if (model === "Outgoing" && READ_OPS.has(operation) && !mentionsJobWork(args && (args as Args).where)) a.where = { ...a.where, jobWork: false };
            if (model === "Incoming" && READ_OPS.has(operation) && !mentionsJobWorkReturn(args && (args as Args).where)) a.where = { ...a.where, jobWorkOutgoingId: null };
            if (operation === "create") a.data = { ...(a.data as object), businessId };
            if (operation === "createMany" || operation === "createManyAndReturn") {
              a.data = Array.isArray(a.data) ? a.data.map((r) => ({ ...r, businessId })) : { ...(a.data as object), businessId };
            }
            if (operation === "upsert") a.create = { ...(a.create ?? {}), businessId };
            return query(a);
          }
          const parent = LINE_MODELS[model];
          if (parent && WHERE_OPS.has(operation)) {
            const businessId = await resolve();
            const read = READ_OPS.has(operation);
            const hideCancelled = model === "OutgoingLine" && read && !mentionsCancelled(a.where);
            const filter: Record<string, unknown> = hideCancelled ? { businessId, cancelled: false } : { businessId };
            if (model === "OutgoingLine" && read && !mentionsJobWork(a.where)) filter.jobWork = false;
            if (model === "IncomingLine" && read && !mentionsJobWorkReturn(a.where)) filter.jobWorkOutgoingId = null;
            a.where = { AND: [a.where ?? {}, { [parent]: filter }] };
          }
          return query(a);
        },
      },
    },
  });
}

export type ScopedClient = ReturnType<typeof scopeTo>;

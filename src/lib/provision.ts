// Default lists and settings for a brand new business. Plain module (relative imports only) so the seed can use it too.
import type { Prisma } from "../generated/prisma/client";
import { DEFAULT_WHATSAPP_TEMPLATE } from "./whatsapp";

/** The type only decides the starting lists; everything can be changed later in Settings. */
export const BUSINESS_TYPES = [
  { value: "GENERAL", label: "General business", hint: "Trading, wholesale, manufacturing or services" },
  { value: "SHOP", label: "Shop or retail", hint: "Counter sales, stock and customer khata" },
  { value: "TRANSPORT", label: "Transport or distribution", hint: "Also records vehicle, driver and route on each order" },
] as const;

export type BusinessKind = (typeof BUSINESS_TYPES)[number]["value"];

const COMMON: Record<string, string[]> = {
  UNIT: ["Pcs", "Kg", "Mtr", "Bag", "Box", "Roll", "Litre"],
  INCOMING_TYPE: ["Purchase", "Stock transfer"],
  OUTGOING_TYPE: ["Sale", "Sample"],
  PAYMENT_MODE: ["Cash", "Online / UPI", "Bank transfer", "Cheque"],
  PAYMENT_TERM: ["Immediate", "Daily", "Monthly", "Partial / credit"],
  STATE: ["Gujarat", "Rajasthan", "Maharashtra", "Madhya Pradesh"],
};

export function defaultOptions(type: BusinessKind): Record<string, string[]> {
  if (type === "SHOP") {
    return {
      ...COMMON,
      EXPENSE_CATEGORY: ["Shop rent", "Electricity", "Tea & refreshments", "Delivery charges", "Maintenance", "Office", "Miscellaneous"],
    };
  }
  if (type === "TRANSPORT") {
    return {
      ...COMMON,
      OUTGOING_TYPE: ["Sale / delivery", "Sample"],
      PLACE: ["Surat", "Navsari", "Bharuch", "Vapi"],
      EXPENSE_CATEGORY: ["Fuel", "Loading / unloading", "Godown rent", "Electricity", "Tea & refreshments", "Maintenance", "Office", "Miscellaneous"],
    };
  }
  return {
    ...COMMON,
    EXPENSE_CATEGORY: ["Rent", "Salaries", "Electricity", "Transport", "Maintenance", "Office", "Marketing", "Miscellaneous"],
  };
}

/** A new business of this type starts with trips switched on. */
export const startsWithTrips = (type: string) => type === "TRANSPORT";

/** Creates the lists and settings a business needs from its first day. */
export async function provisionBusiness(
  tx: Prisma.TransactionClient,
  b: { businessId: number; type: BusinessKind; name: string; extra?: Record<string, string> },
): Promise<void> {
  const rows: { businessId: number; kind: string; name: string; sortOrder: number }[] = [];
  for (const [kind, names] of Object.entries(defaultOptions(b.type))) {
    names.forEach((name, i) => rows.push({ businessId: b.businessId, kind, name, sortOrder: i + 1 }));
  }
  await tx.option.createMany({ data: rows });
  const settings: Record<string, string> = {
    businessName: b.name,
    address: "",
    phone: "",
    email: "",
    gstin: "",
    invoiceFooter: "",
    whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
    ...(b.extra ?? {}),
  };
  await tx.setting.createMany({ data: Object.entries(settings).map(([key, value]) => ({ businessId: b.businessId, key, value })) });
}

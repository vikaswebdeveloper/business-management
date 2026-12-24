import { GST_STATES, clampDiscount, isValidGstin, type GstScheme, type Taxability, type TaxLineInput } from "@/lib/gst";

// Which tax applies to one bill: shared by the entry form (live totals in the browser) and the server (saving), so
// both always agree. Pure functions only.

const STATE_BY_NAME = new Map(Object.entries(GST_STATES).map(([code, name]) => [name.toLowerCase(), code]));

/** GST state code of a party: from its GSTIN, its state code, or the name of its state. */
export function partyStateCode(p: { stateCode?: string | null; state?: string | null; gstin?: string | null }): string | null {
  if (p.gstin && isValidGstin(p.gstin)) return p.gstin.trim().toUpperCase().slice(0, 2);
  if (p.stateCode && p.stateCode in GST_STATES) return p.stateCode;
  if (p.state) return STATE_BY_NAME.get(p.state.trim().toLowerCase()) ?? null;
  return null;
}

export type DocSide = "sale" | "purchase";
export type DocParty = { gstType?: string | null; gstin?: string | null; stateCode?: string | null; state?: string | null };

/** The place of supply a new bill starts with: the client's state for a sale, the business's own state for a purchase. */
export function defaultPlaceOfSupply(side: DocSide, party: DocParty | null, businessState: string | null): string | null {
  if (side === "sale") return party?.gstType === "OVERSEAS" ? "96" : ((party ? partyStateCode(party) : null) ?? businessState);
  return businessState ?? (party ? partyStateCode(party) : null);
}

/**
 * - sale: the business charges GST when it is on the regular scheme; to another state, an SEZ or abroad it is IGST.
 * - purchase: the supplier charges GST when it is a regular or SEZ dealer, or the business pays it under reverse charge.
 * - import (purchase from abroad): IGST is paid at customs, not to the supplier, so it is worked out like reverse charge:
 *   the supplier is owed the taxable value and the IGST is claimed as import ITC.
 * reverseCharge in the result: the tax is not part of what the party is owed (reverse charge or import).
 */
export function docContext(input: {
  side: DocSide;
  business: { scheme: GstScheme; state: string | null };
  party: DocParty | null;
  placeOfSupply: string | null;
  reverseCharge?: boolean;
}): { scheme: GstScheme; sellerState: string | null; placeOfSupply: string | null; reverseCharge: boolean } {
  const party = input.party;
  const pos0 = input.placeOfSupply && input.placeOfSupply in GST_STATES ? input.placeOfSupply : null;
  const special = party?.gstType === "SEZ" || party?.gstType === "OVERSEAS";
  let scheme: GstScheme;
  let seller: string | null;
  let pos = pos0 ?? defaultPlaceOfSupply(input.side, party, input.business.state);
  if (input.side === "sale") {
    scheme = input.business.scheme;
    seller = input.business.state;
  } else {
    const supplierCharges = party?.gstType === "REGULAR" || party?.gstType === "SEZ";
    scheme = supplierCharges || input.reverseCharge || party?.gstType === "OVERSEAS" ? "REGULAR" : "UNREGISTERED";
    seller = party?.gstType === "OVERSEAS" ? "96" : party ? partyStateCode(party) : null;
  }
  // SEZ and export supplies are always inter-state (IGST), even inside the same state
  if (special) {
    pos = pos ?? "96";
    if (!seller || seller === pos) seller = pos === "00" ? "01" : "00";
  }
  const imported = input.side === "purchase" && party?.gstType === "OVERSEAS";
  return { scheme, sellerState: seller, placeOfSupply: pos, reverseCharge: !!input.reverseCharge || imported };
}

// ------------------------------------------------------------------ goods transport agency (GTA)

/**
 * How a transport business charges GST on freight (service items only; goods it sells are taxed normally):
 * - RCM: 5%, paid by a registered client under reverse charge (the usual choice, and the default)
 * - FCM12: 12%, charged on the bill by the transporter (forward charge, with input tax credit)
 * - OFF: freight items use their own GST rate
 */
export type GtaMode = "RCM" | "FCM12" | "OFF";
export const GTA_RATE: Record<Exclude<GtaMode, "OFF">, number> = { RCM: 5, FCM12: 12 };

export function gtaModeOf(v: string | null | undefined): GtaMode {
  return v === "FCM12" || v === "OFF" ? v : "RCM";
}

/** Under GTA reverse charge a registered client pays the tax, so new sales to one start with reverse charge ticked. */
export function gtaDefaultReverseCharge(gta: GtaMode | null, party: DocParty | null): boolean {
  return gta === "RCM" && (party?.gstType === "REGULAR" || party?.gstType === "COMPOSITION");
}

/** An item as the tax needs it (from the item master). */
type Num = number | string | { toString(): string } | null;
export type TaxItem = {
  gstRate?: Num;
  cessRate?: Num;
  cessPerUnit?: Num;
  taxability?: string | null;
  rateIncludesTax?: boolean | null;
  isService?: boolean | null;
};

/**
 * The tax input of one bill line, shared by the entry form (live totals) and the server (saving) so both agree.
 * `gta` is the business's GTA mode on sales of a transport business, null otherwise.
 */
export function lineTaxInput(
  line: { quantity: number | string; rate: number | string; discountPct?: number | string | null },
  item: TaxItem | null | undefined,
  gta: GtaMode | null = null,
): TaxLineInput {
  const gtaRate = gta && gta !== "OFF" && item?.isService ? GTA_RATE[gta] : null;
  return {
    quantity: Number(line.quantity) || 0,
    rate: Number(line.rate) || 0,
    discountPct: clampDiscount(Number(line.discountPct ?? 0)),
    gstRate: gtaRate ?? Number(String(item?.gstRate ?? 0)),
    cessRate: gtaRate !== null ? 0 : Number(String(item?.cessRate ?? 0)),
    cessPerUnit: gtaRate !== null ? 0 : Number(String(item?.cessPerUnit ?? 0)),
    rateIncludesTax: item?.rateIncludesTax ?? false,
    taxability: (gtaRate !== null ? "TAXABLE" : (item?.taxability ?? "TAXABLE")) as Taxability,
  };
}

/** LUT (export without tax) only applies to supplies to an SEZ or abroad. */
export const lutAllowed = (party: DocParty | null) => party?.gstType === "SEZ" || party?.gstType === "OVERSEAS";

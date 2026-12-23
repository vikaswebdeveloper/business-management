import { GST_STATES, isValidGstin, type GstScheme } from "@/lib/gst";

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
 */
export function docContext(input: {
  side: DocSide;
  business: { scheme: GstScheme; state: string | null };
  party: DocParty | null;
  placeOfSupply: string | null;
  reverseCharge?: boolean;
}): { scheme: GstScheme; sellerState: string | null; placeOfSupply: string | null } {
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
    scheme = supplierCharges || input.reverseCharge ? "REGULAR" : "UNREGISTERED";
    seller = party?.gstType === "OVERSEAS" ? "96" : party ? partyStateCode(party) : null;
  }
  // SEZ and export supplies are always inter-state (IGST), even inside the same state
  if (special) {
    pos = pos ?? "96";
    if (!seller || seller === pos) seller = pos === "00" ? "01" : "00";
  }
  return { scheme, sellerState: seller, placeOfSupply: pos };
}

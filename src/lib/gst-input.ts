import { InputError, decimal, oneOf, str } from "@/lib/validate";
import { GST_RATES, GST_STATES, isValidGstin, isValidHsn, normaliseGstin, stateFromGstin, type PartyGstType, type Taxability } from "@/lib/gst";

// Reads and checks the GST fields of the item and party forms (FormData names: hsn, gstRate, cessRate, taxability,
// rateIncludesTax; gstType, gstin, stateCode, pincode). Shared by the settings forms and the quick-add dialogs.

const TAXABILITY = ["TAXABLE", "EXEMPT", "NIL", "NON_GST"] as const satisfies readonly Taxability[];
const PARTY_TYPES = ["REGULAR", "COMPOSITION", "UNREGISTERED", "CONSUMER", "SEZ", "OVERSEAS"] as const satisfies readonly PartyGstType[];

export type ItemGstInput = { hsn: string | null; gstRate: string; cessRate: string; taxability: Taxability; rateIncludesTax: boolean };
export type PartyGstInput = { gstType: PartyGstType; gstin: string | null; stateCode: string | null; pincode: string | null };

export function parseItemGst(fd: FormData): ItemGstInput {
  const hsn = (str(fd, "hsn") ?? "").replace(/\s+/g, "") || null;
  if (hsn && !isValidHsn(hsn)) throw new InputError("HSN or SAC code must be 4, 6 or 8 digits");
  const gstRate = decimal(fd, "gstRate");
  if (!(GST_RATES as readonly number[]).includes(Number(gstRate))) throw new InputError("Choose a valid GST rate");
  const cessRate = decimal(fd, "cessRate");
  if (Number(cessRate) < 0 || Number(cessRate) > 400) throw new InputError("Cess must be between 0 and 400 percent");
  const taxability = oneOf(fd, "taxability", TAXABILITY, "TAXABLE");
  return { hsn, gstRate, cessRate, taxability, rateIncludesTax: fd.get("rateIncludesTax") === "on" || fd.get("rateIncludesTax") === "true" };
}

export function parsePartyGst(fd: FormData): PartyGstInput {
  const gstin = normaliseGstin(str(fd, "gstin")) || null;
  let gstType = oneOf(fd, "gstType", PARTY_TYPES, gstin ? "REGULAR" : "UNREGISTERED");
  if (gstin && !isValidGstin(gstin)) throw new InputError("The GSTIN is not valid. Check the 15 characters.");
  if (!gstin && (gstType === "REGULAR" || gstType === "COMPOSITION" || gstType === "SEZ")) {
    throw new InputError("Enter the GSTIN of a registered party, or choose Unregistered");
  }
  if (gstin && (gstType === "UNREGISTERED" || gstType === "CONSUMER")) gstType = "REGULAR";
  let stateCode = str(fd, "stateCode");
  if (stateCode && !(stateCode in GST_STATES)) throw new InputError("Choose a valid state");
  // the GSTIN decides the state of a registered party
  if (gstin) stateCode = stateFromGstin(gstin);
  if (gstType === "OVERSEAS") stateCode = "96";
  const pincode = str(fd, "pincode");
  if (pincode && !/^\d{6}$/.test(pincode)) throw new InputError("PIN code must be 6 digits");
  return { gstType, gstin, stateCode: stateCode || null, pincode };
}

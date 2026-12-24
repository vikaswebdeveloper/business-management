import "server-only";
import { InputError, decimal, intId, str, type Tx } from "@/lib/action-helpers";
import { GST_RATES, GST_STATES } from "@/lib/gst";
import { businessGst } from "@/lib/gst-server";
import { advanceTax } from "@/lib/advances";
import { isTdsSection } from "@/lib/tds";

/** TDS and advance GST fields of a payment, read from the form and checked. Tax amounts are always worked out here. */
export async function paymentTaxData(tx: Tx, fd: FormData, base: { direction: "IN" | "OUT"; partyId: number; amount: string; date: Date }) {
  const tds = decimal(fd, "tds");
  const amount = Number(base.amount);
  if (Number(tds) > amount) throw new InputError("TDS cannot be more than the amount paid");
  const sectionRaw = str(fd, "tdsSection");
  const tdsSection = Number(tds) > 0 && isTdsSection(sectionRaw) ? sectionRaw : null;

  const none = {
    advance: false,
    advanceTaxable: "0",
    advanceGstRate: "0",
    advanceCgst: "0",
    advanceSgst: "0",
    advanceIgst: "0",
    advanceCess: "0",
    placeOfSupply: null as string | null,
    adjustedOutgoingId: null as number | null,
  };
  const wantsAdvance = base.direction === "IN" && fd.get("advance") === "on";
  if (!wantsAdvance) return { tds, tdsSection, ...none };

  const biz = await businessGst(tx);
  if (biz.scheme !== "REGULAR") return { tds, tdsSection, ...none };
  const rate = Number(str(fd, "advanceGstRate") ?? "");
  if (!(GST_RATES as readonly number[]).includes(rate) || rate <= 0) throw new InputError("Choose the GST rate of the advance");
  const posRaw = str(fd, "placeOfSupply");
  const pos = posRaw && posRaw in GST_STATES ? posRaw : biz.state;
  const t = advanceTax(amount, rate, !!biz.state && !!pos && pos !== biz.state);

  const adjustedOutgoingId = intId(fd, "adjustedOutgoingId");
  if (adjustedOutgoingId !== null) {
    // the scoped db only finds this business's invoices, and hides cancelled ones
    const inv = await tx.outgoing.findFirst({ where: { id: adjustedOutgoingId }, select: { partyId: true, date: true } });
    if (!inv || inv.partyId !== base.partyId) throw new InputError("The invoice must be a sale to the same client");
    if (inv.date.getTime() < base.date.getTime()) throw new InputError("The invoice must be dated on or after the advance");
  }

  return {
    tds,
    tdsSection,
    advance: true,
    advanceTaxable: t.taxable.toFixed(2),
    advanceGstRate: String(rate),
    advanceCgst: t.cgst.toFixed(2),
    advanceSgst: t.sgst.toFixed(2),
    advanceIgst: t.igst.toFixed(2),
    advanceCess: t.cess.toFixed(2),
    placeOfSupply: pos,
    adjustedOutgoingId,
  };
}

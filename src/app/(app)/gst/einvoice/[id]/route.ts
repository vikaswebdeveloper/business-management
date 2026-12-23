import { einvoiceJson } from "@/lib/gst-math";
import { saleForDocs } from "@/lib/gst-reports";
import { gstDownloadGuard, idFromParam, jsonDownload } from "@/lib/gst-download";

// The e-invoice JSON of one sale, to upload on the government portal. Owner only, active business only.
export async function GET(_req: Request, ctx: RouteContext<"/gst/einvoice/[id]">) {
  const denied = await gstDownloadGuard();
  if (denied) return denied;
  const id = idFromParam((await ctx.params).id);
  if (!id) return new Response("Not found", { status: 404 });
  const s = await saleForDocs(id);
  if (!s) return new Response("Not found", { status: 404 });
  if (!s.seller.gstin) return new Response("Add the business GSTIN in Settings first", { status: 409 });
  return jsonDownload(einvoiceJson(s.doc, s.seller, s.buyer), `einvoice-${s.doc.no}.json`);
}

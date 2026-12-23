"use client";

import { FileJson } from "lucide-react";

/** Download buttons for one sale: the e-invoice and e-way bill JSON to upload on the government portals. */
export function GstDocButtons({ id }: { id: number }) {
  const cls = "inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs hover:bg-muted";
  return (
    <div className="flex flex-wrap gap-2" data-gst-doc-buttons>
      <a className={cls} href={`/gst/einvoice/${id}.json`} download title="Download the e-invoice JSON for the IRP portal">
        <FileJson className="size-3.5 text-primary" /> E-invoice JSON
      </a>
      <a className={cls} href={`/gst/ewaybill/${id}.json`} download title="Download the e-way bill JSON for the e-way bill portal">
        <FileJson className="size-3.5 text-primary" /> E-way bill JSON
      </a>
    </div>
  );
}

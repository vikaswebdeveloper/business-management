import { getCurrentUser, isOwner } from "@/lib/auth";
import { addSheet, newWorkbook, workbookResponse, type Cell } from "@/lib/excel";
import { IMPORT_KINDS, columnsFor, type ImportKind } from "@/lib/import-excel";

// Blank Excel templates for importing items or clients and suppliers (Settings, Import from Excel). The first sheet is
// filled in and uploaded; the second explains every column.

export async function GET(_req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please log in", { status: 401 });
  if (!isOwner(user)) return new Response("Not allowed", { status: 403 });
  const { kind } = await ctx.params;
  if (!(IMPORT_KINDS as readonly string[]).includes(kind)) return new Response("Not found", { status: 404 });
  const cols = columnsFor(kind as ImportKind);
  const wb = newWorkbook();
  const sheetName = kind === "items" ? "Items" : "Clients and suppliers";
  addSheet(
    wb,
    sheetName,
    cols.map((c) => ({ header: c.header, width: Math.max(14, c.header.length + 4) })),
    [0, 1].map((i): Cell[] => cols.map((c) => c.examples[i] || null)),
  );
  addSheet(
    wb,
    "How to fill",
    [{ header: "Column", width: 22 }, { header: "Needed", width: 10 }, { header: "What to type", width: 70 }, { header: "Other headings accepted", width: 50 }],
    [
      ...cols.map((c): Cell[] => [c.header, c.required ? "Yes" : "No", c.hint, c.aliases.join(", ")]),
      [],
      ["Notes", null, "Keep the heading row. Replace the two example rows with your own. One row per " + (kind === "items" ? "item." : "client or supplier."), null],
      [null, null, "Columns may be in any order; columns that are not listed here are ignored.", null],
      [null, null, "Formulas are not run: only the value Excel shows is imported. Up to 5000 rows per file.", null],
    ],
  );
  return workbookResponse(wb, `${kind === "items" ? "items" : "clients-suppliers"}-template.xlsx`);
}

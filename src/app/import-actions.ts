"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { InputError } from "@/lib/validate";
import { ReadOnlyError } from "@/lib/tenant";
import { readTable } from "@/lib/import-excel-server";
import { IMPORT_KINDS, checkSheet, nameKey, type ImportKind, type ItemImport, type PartyImport } from "@/lib/import-excel";

/** One row of the preview: what will happen to it. Only plain text goes back to the browser. */
export type ImportPreviewRow = { line: number; name: string; label: string; error: string | null; exists: boolean };
export type ImportCounts = { added: number; updated: number; skipped: number; failed: number };
export type ImportResult = { ok: boolean; error?: string; rows?: ImportPreviewRow[]; ignored?: string[]; counts?: ImportCounts };

function kindOf(fd: FormData): ImportKind {
  const k = fd.get("kind");
  if (typeof k !== "string" || !(IMPORT_KINDS as readonly string[]).includes(k)) throw new InputError("Choose what to import");
  return k as ImportKind;
}

async function existingKeys(kind: ImportKind): Promise<Map<string, number>> {
  if (kind === "items") {
    const rows = await db.item.findMany({ select: { id: true, name: true } });
    return new Map(rows.map((r) => [nameKey("items", r.name), r.id]));
  }
  const rows = await db.party.findMany({ select: { id: true, name: true, type: true } });
  return new Map(rows.map((r) => [nameKey("parties", r.name, r.type), r.id]));
}

const keyOf = (kind: ImportKind, data: ItemImport | PartyImport) => nameKey(kind, data.name, kind === "parties" ? (data as PartyImport).type : undefined);

function failure(e: unknown): ImportResult {
  if (e instanceof InputError) return { ok: false, error: e.message };
  if (e instanceof ReadOnlyError) return { ok: false, error: "Your plan has ended, so records can only be viewed. Renew your plan to make changes." };
  if ((e as { code?: string })?.code === "P2002") return { ok: false, error: "A name in the file was added by someone else just now. Check the list and try again." };
  console.error(e);
  return { ok: false, error: "Could not import. Please try again." };
}

/** Reads the file and checks every row, without saving anything. */
export async function previewImport(fd: FormData): Promise<ImportResult> {
  await requireOwner();
  try {
    const kind = kindOf(fd);
    const sheet = checkSheet(kind, await readTable(fd.get("file")));
    if (!sheet.rows.length) throw new InputError("The file has no rows below the heading row");
    const existing = await existingKeys(kind);
    return {
      ok: true,
      ignored: sheet.ignored,
      rows: sheet.rows.map((r) => ({ line: r.line, name: r.name, label: r.label, error: r.error, exists: !!r.data && existing.has(keyOf(kind, r.data)) })),
    };
  } catch (e) {
    return failure(e);
  }
}

/**
 * Imports every valid row of the file in one transaction: new names are added, names already there are updated only
 * when "update existing" is ticked. The file is read and checked again here; nothing from the preview is trusted.
 */
export async function runImport(fd: FormData): Promise<ImportResult> {
  const user = await requireOwner();
  try {
    const kind = kindOf(fd);
    const update = fd.get("updateExisting") === "on" || fd.get("updateExisting") === "true";
    const file = fd.get("file");
    const fileName = file instanceof File ? file.name.slice(0, 80) : "";
    const sheet = checkSheet(kind, await readTable(file));
    const valid = sheet.rows.filter((r) => r.data);
    if (!valid.length) throw new InputError(sheet.rows.length ? "No row can be imported. Fix the rows marked in red and try again." : "The file has no rows below the heading row");
    const counts: ImportCounts = { added: 0, updated: 0, skipped: 0, failed: sheet.rows.length - valid.length };

    await db.$transaction(
      async (tx) => {
        const existing = new Map<string, number>();
        if (kind === "items") for (const r of await tx.item.findMany({ select: { id: true, name: true } })) existing.set(nameKey("items", r.name), r.id);
        else for (const r of await tx.party.findMany({ select: { id: true, name: true, type: true } })) existing.set(nameKey("parties", r.name, r.type), r.id);

        if (kind === "items") {
          const rows = valid.map((r) => r.data as ItemImport);
          // units typed in the file join the Units list, so the item forms can show them
          const units = await tx.option.findMany({ where: { kind: "UNIT" }, select: { name: true, sortOrder: true } });
          const known = new Map(units.map((u) => [u.name.toLowerCase(), u.name]));
          // "pcs" in the file becomes the list's own "Pcs"
          for (const r of rows) r.unit = known.get(r.unit.toLowerCase()) ?? r.unit;
          let order = units.reduce((m, u) => Math.max(m, u.sortOrder), 0);
          const newUnits = [...new Map(rows.filter((r) => !known.has(r.unit.toLowerCase())).map((r) => [r.unit.toLowerCase(), r.unit])).values()];
          if (newUnits.length) await tx.option.createMany({ data: newUnits.map((name) => ({ kind: "UNIT", name, sortOrder: ++order })) });

          const fresh: ItemImport[] = [];
          for (const r of rows) {
            const id = existing.get(nameKey("items", r.name));
            if (id === undefined) fresh.push(r);
            else if (update) {
              // the saved name keeps its spelling; everything else comes from the file
              const { name: _n, ...data } = r;
              void _n;
              await tx.item.update({ where: { id }, data });
              counts.updated++;
            } else counts.skipped++;
          }
          if (fresh.length) await tx.item.createMany({ data: fresh });
          counts.added = fresh.length;
        } else {
          const rows = valid.map((r) => r.data as PartyImport);
          const fresh: PartyImport[] = [];
          for (const r of rows) {
            const id = existing.get(nameKey("parties", r.name, r.type));
            if (id === undefined) fresh.push(r);
            else if (update) {
              const { name: _n, type: _t, ...data } = r;
              void _n;
              void _t;
              await tx.party.update({ where: { id }, data });
              counts.updated++;
            } else counts.skipped++;
          }
          if (fresh.length) await tx.party.createMany({ data: fresh });
          counts.added = fresh.length;
        }

        const what = kind === "items" ? "items" : "clients and suppliers";
        await audit(tx, {
          userId: user.id,
          action: "CREATE",
          entity: kind === "items" ? "item" : "party",
          summary: `Imported ${what} from Excel: ${counts.added} added, ${counts.updated} updated, ${counts.skipped} already there, ${counts.failed} rows with errors`,
          after: JSON.stringify({ file: fileName, ...counts }),
        });
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
    revalidatePath("/", "layout");
    return { ok: true, counts };
  } catch (e) {
    return failure(e);
  }
}

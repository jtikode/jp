import type { getOrgScopedDb } from "@/lib/orgScopedDb";
import type { MargOutstandingReport } from "@/lib/margOutstanding";

type OrgDb = ReturnType<typeof getOrgScopedDb>;

export interface NewBill {
  storeId: string;
  invoiceNo?: string;
  invoiceDate?: Date;
  dueDate?: Date;
  amount: number;
  outstandingAmount: number;
}

export const UPLOAD_NOT_SAVED =
  "The new outstanding could not be saved, so your old outstanding is unchanged. Please try the upload again.";

/**
 * Swaps old bills for new ones in a single transaction: if any new bill fails
 * to save, the old bills stay and no upload is recorded. `storeIds` limits the
 * replacement to those shops; without it the whole ledger is replaced.
 * Returns false when nothing was changed.
 */
export async function replaceOutstanding(
  db: OrgDb,
  opts: { orgId: string; uploadedById: string; fileName: string; bills: NewBill[]; storeIds?: string[] },
): Promise<boolean> {
  try {
    await db.$transaction(
      async (tx) => {
        const batch = await tx.importBatch.create({
          data: {
            orgId: opts.orgId,
            importType: "OUTSTANDING",
            fileName: opts.fileName,
            rowCount: opts.bills.length,
            uploadedById: opts.uploadedById,
          },
        });
        await tx.ledgerEntry.deleteMany({
          where: opts.storeIds ? { storeId: { in: opts.storeIds } } : {},
        });
        const data = opts.bills.map((bill) => ({ ...bill, orgId: opts.orgId, uploadBatchId: batch.id }));
        for (let i = 0; i < data.length; i += 500) {
          await tx.ledgerEntry.createMany({ data: data.slice(i, i + 500) });
        }
      },
      // A full report is a few thousand bills; the 5-second default is too short.
      { maxWait: 10_000, timeout: 60_000 },
    );
    await recordSalesBills(db, opts.orgId, opts.bills);
    return true;
  } catch (error) {
    console.error("Outstanding upload not saved:", error);
    return false;
  }
}

// Keeps a lasting note of every bill seen, so the telecaller's order stars stay
// current after a bill is paid and drops off the outstanding. Never allowed to
// fail an upload.
async function recordSalesBills(db: OrgDb, orgId: string, bills: NewBill[]) {
  try {
    const data = bills
      .filter((b) => b.invoiceDate && /^[A-Z]{1,6}\d+$/.test(b.invoiceNo ?? ""))
      .map((b) => ({ orgId, storeId: b.storeId, billNo: b.invoiceNo as string, billDate: b.invoiceDate as Date }));
    for (let i = 0; i < data.length; i += 500) {
      await db.salesBill.createMany({ data: data.slice(i, i + 500), skipDuplicates: true });
    }
  } catch (error) {
    console.error("Sales bills not recorded:", error);
  }
}

export interface SnapshotResult {
  ok: boolean;
  error?: string;
  imported: number;
  skippedUnknownCodes: string[];
  // Codes the report listed with no existing store on file — a new Store
  // was created for each (best-effort name/address/phone parsed off the
  // report itself), rather than silently dropping that party's bills.
  createdStores: { code: string; name: string }[];
}

/**
 * Replaces the whole outstanding ledger with a MARG "Debtors Outstanding"
 * report. That report lists every party with dues, so a party missing from it
 * has nothing outstanding any more — its old entries are cleared too.
 *
 * Refuses to touch live data unless the parsed bills and balance match the
 * count and grand total the report prints about itself.
 */
export async function applyMargOutstandingSnapshot(
  db: OrgDb,
  opts: { orgId: string; uploadedById: string; fileName: string; report: MargOutstandingReport },
): Promise<SnapshotResult> {
  const { report } = opts;
  const total = report.rows.reduce((sum, r) => sum + r.outstandingAmount, 0);

  if (report.rows.length === 0) {
    return { ok: false, error: "No outstanding bills could be read from that file.", imported: 0, skippedUnknownCodes: [], createdStores: [] };
  }
  if (
    (report.expectedBills !== null && report.expectedBills !== report.rows.length) ||
    (report.expectedTotal !== null && Math.abs(report.expectedTotal - total) > 1)
  ) {
    return {
      ok: false,
      error: `File looks incomplete: read ${report.rows.length} bills / ${Math.round(total)} but the report says ${report.expectedBills} bills / ${report.expectedTotal}. Nothing was changed.`,
      imported: 0,
      skippedUnknownCodes: [],
      createdStores: [],
    };
  }

  const codes = [...new Set(report.rows.map((r) => r.code))];
  const stores = await db.store.findMany({
    where: { externalCode: { in: codes } },
    select: { id: true, externalCode: true },
  });
  const storeByCode = new Map(stores.map((s) => [s.externalCode as string, s.id]));
  const partyByCode = new Map(report.parties.map((p) => [p.code, p]));

  // A code the report lists that has no matching store yet — rather than
  // drop that party's bills, create the store now from what the report
  // itself printed about it (name/address/phone), same as it would be if
  // an admin had added it by hand. Genuinely unmatchable codes (no party
  // metadata at all — shouldn't happen, but the report's own text is the
  // only source) are the only ones still skipped.
  const unknownCodes = codes.filter((c) => !storeByCode.has(c));
  const createdStores: { code: string; name: string }[] = [];
  const skippedUnknownCodes: string[] = [];
  for (const code of unknownCodes) {
    const party = partyByCode.get(code);
    if (!party) {
      skippedUnknownCodes.push(code);
      continue;
    }
    const name = party.name ?? `Store ${code}`;
    const created = await db.store.create({
      data: {
        orgId: opts.orgId,
        externalCode: code,
        name,
        address: party.address ?? "Address not on file — added from outstanding report",
        phone: party.phone ?? undefined,
      },
      select: { id: true },
    });
    storeByCode.set(code, created.id);
    createdStores.push({ code, name });
  }

  const bills = report.rows
    .filter((r) => storeByCode.has(r.code))
    .map((r) => ({
      storeId: storeByCode.get(r.code) as string,
      invoiceNo: r.invoiceNo ?? undefined,
      invoiceDate: r.invoiceDate ?? undefined,
      dueDate: r.dueDate ?? undefined,
      amount: r.billAmount,
      outstandingAmount: r.outstandingAmount,
    }));

  const saved = await replaceOutstanding(db, {
    orgId: opts.orgId,
    uploadedById: opts.uploadedById,
    fileName: opts.fileName,
    bills,
  });
  if (!saved) {
    return { ok: false, error: UPLOAD_NOT_SAVED, imported: 0, skippedUnknownCodes, createdStores };
  }

  return { ok: true, imported: bills.length, skippedUnknownCodes, createdStores };
}

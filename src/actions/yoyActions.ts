"use server";

import { revalidatePath } from "next/cache";
import * as XLSX from "xlsx";
import { db } from "@/lib/db";
import { assertRole } from "@/lib/permissions";
import { getOrgScopedDb } from "@/lib/orgScopedDb";
import type { Prisma } from "@/generated/prisma/client";
import { fyOf, itemKey, parseItemWiseReport, type YoyPeriod } from "@/lib/yoyParse";
import type { Yoy } from "@/lib/yoy";

type Result = { ok: boolean; error?: string; rowCount?: number; note?: string };

export async function uploadItemWiseSale(_prev: Result | null, formData: FormData): Promise<Result> {
  const session = await assertRole(["ADMIN"]);
  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) return { ok: false, error: "Please choose a file to upload." };

  let report: ReturnType<typeof parseItemWiseReport> = null;
  try {
    const book = XLSX.read(await file.arrayBuffer(), { type: "array", raw: true });
    report = parseItemWiseReport(XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, defval: "" }));
  } catch {
    report = null;
  }
  if (!report || report.items.length === 0) {
    return { ok: false, error: "This is not an Item Wise Sale Analysis report with a PERIOD line." };
  }

  const products = await getOrgScopedDb(session.orgId).product.findMany({ select: { name: true, company: true } });
  const companyOf = new Map(products.map((p) => [itemKey(p.name), p.company ?? ""]));
  const period: YoyPeriod = {
    from: report.from,
    to: report.to,
    items: report.items.map(([name, qty, amount]) => [name, companyOf.get(itemKey(name)) ?? "", qty, amount]),
  };

  const row = await db.businessSnapshot.findUnique({ where: { orgId: session.orgId } });
  if (!row) return { ok: false, error: "The business data has not been set up yet." };
  const content = row.content as unknown as Record<string, unknown> & { yoy?: Yoy };
  const yoy: Yoy = { ...content.yoy };

  // The newest financial year is "this year"; anything older is "last year".
  const fy = fyOf(period.from);
  if (!yoy.current || fy >= fyOf(yoy.current.from)) {
    if (yoy.current && fy > fyOf(yoy.current.from)) yoy.last = yoy.current;
    yoy.current = period;
  } else {
    yoy.last = period;
  }

  await db.businessSnapshot.update({
    where: { orgId: session.orgId },
    data: { content: { ...content, yoy } as unknown as Prisma.InputJsonValue },
  });
  revalidatePath("/team/admin/year-on-year");
  return { ok: true, rowCount: period.items.length, note: `Period ${period.from} to ${period.to}.` };
}

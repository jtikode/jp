/**
 * Wholesale offer list.
 *
 * Pulls every product we hold enough of to be worth offering to another
 * distribution house. A product qualifies on either leg:
 *
 *   - quantity: more than 100 units on the shelf, or
 *   - value:    stock x selling rate above Rs 10,000
 *
 * Writes Wholesale-Offer-List-<date>.xlsx to the repo root and prints a
 * summary. Read-only: this script never writes to the database.
 *
 * Run:  npx tsx scripts/wholesale-offer-list.ts
 *       npx tsx scripts/wholesale-offer-list.ts --qty 150 --value 25000
 */
import "dotenv/config";
import * as XLSX from "xlsx";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL as string });
const db = new PrismaClient({ adapter });

function arg(flag: string, fallback: number): number {
  const i = process.argv.indexOf(flag);
  if (i === -1) return fallback;
  const n = Number(process.argv[i + 1]);
  return Number.isFinite(n) ? n : fallback;
}

const QTY_MIN = arg("--qty", 100);
const VALUE_MIN = arg("--value", 10000);

const num = (d: unknown): number => (d == null ? 0 : Number(d));
const money = (n: number) => Math.round(n * 100) / 100;

async function main() {
  const products = await db.product.findMany({
    where: {
      active: true,
      onRequest: false,
      stock: { gt: 0 },
    },
    select: {
      name: true,
      company: true,
      category: true,
      composition: true,
      unit: true,
      stock: true,
      price: true,
      purchaseRate: true,
      mrp: true,
      scheme: true,
      nearestExpiry: true,
    },
    orderBy: { name: "asc" },
  });

  const today = new Date();
  const rows = products
    .map((p) => {
      const stock = p.stock ?? 0;
      const rate = num(p.price);
      const cost = num(p.purchaseRate);
      const saleValue = stock * rate;
      const costValue = stock * cost;

      const byQty = stock > QTY_MIN;
      const byValue = saleValue > VALUE_MIN;

      const daysToExpiry = p.nearestExpiry
        ? Math.round((p.nearestExpiry.getTime() - today.getTime()) / 86_400_000)
        : null;

      return {
        Product: p.name,
        Company: p.company ?? "",
        Category: p.category ?? "",
        Salt: p.composition ?? "",
        Pack: p.unit ?? "",
        Stock: stock,
        Rate: money(rate),
        MRP: money(num(p.mrp)),
        "P.Rate": cost ? money(cost) : "",
        "Stock Value": money(saleValue),
        "Cost Value": cost ? money(costValue) : "",
        Scheme: p.scheme ?? "",
        "Nearest Expiry": p.nearestExpiry ? p.nearestExpiry.toISOString().slice(0, 10) : "",
        "Days To Expiry": daysToExpiry ?? "",
        Qualifies:
          byQty && byValue ? "Qty + Value" : byQty ? `Qty >${QTY_MIN}` : `Value >${VALUE_MIN}`,
        _byQty: byQty,
        _byValue: byValue,
        _days: daysToExpiry,
        _keep: byQty || byValue,
      };
    })
    .filter((r) => r._keep)
    .sort((a, b) => b["Stock Value"] - a["Stock Value"]);

  const strip = (rs: typeof rows) =>
    rs.map(({ _byQty, _byValue, _days, _keep, ...rest }) => {
      void _byQty;
      void _byValue;
      void _days;
      void _keep;
      return rest;
    });

  const nearExpiry = rows.filter((r) => r._days !== null && (r._days as number) <= 180);

  // Company roll-up: who we are heaviest in, which is how you would pitch a
  // bulk lot to another house.
  const byCompany = new Map<string, { items: number; stock: number; value: number }>();
  for (const r of rows) {
    const key = r.Company || "(no company)";
    const agg = byCompany.get(key) ?? { items: 0, stock: 0, value: 0 };
    agg.items += 1;
    agg.stock += r.Stock;
    agg.value += r["Stock Value"];
    byCompany.set(key, agg);
  }
  const companyRows = [...byCompany.entries()]
    .map(([Company, a]) => ({
      Company,
      Products: a.items,
      "Total Units": a.stock,
      "Total Value": money(a.value),
    }))
    .sort((a, b) => b["Total Value"] - a["Total Value"]);

  const wb = XLSX.utils.book_new();
  const add = (name: string, data: Record<string, unknown>[]) =>
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), name);

  add("Offer List", strip(rows));
  add("By Company", companyRows);
  add("Qty Over " + QTY_MIN, strip(rows.filter((r) => r._byQty)));
  add("Value Over " + VALUE_MIN, strip(rows.filter((r) => r._byValue)));
  add("Near Expiry 180d", strip(nearExpiry));

  const stamp = today.toISOString().slice(0, 10);
  const file = `Wholesale-Offer-List-${stamp}.xlsx`;
  XLSX.writeFile(wb, file);

  const totalValue = rows.reduce((s, r) => s + r["Stock Value"], 0);
  const totalCost = rows.reduce((s, r) => s + (Number(r["Cost Value"]) || 0), 0);
  const nearValue = nearExpiry.reduce((s, r) => s + r["Stock Value"], 0);

  console.log("");
  console.log(`Scanned ${products.length} active in-stock products.`);
  console.log(`Qualifying: ${rows.length}`);
  console.log(`  by quantity only: ${rows.filter((r) => r._byQty && !r._byValue).length}`);
  console.log(`  by value only:    ${rows.filter((r) => !r._byQty && r._byValue).length}`);
  console.log(`  by both:          ${rows.filter((r) => r._byQty && r._byValue).length}`);
  console.log("");
  console.log(`Total stock value at selling rate: Rs ${money(totalValue).toLocaleString("en-IN")}`);
  console.log(`Total at purchase rate:            Rs ${money(totalCost).toLocaleString("en-IN")}`);
  console.log(`Expiring within 180 days: ${nearExpiry.length} items, Rs ${money(nearValue).toLocaleString("en-IN")}`);
  console.log("");
  console.log("Top 15 by stock value:");
  for (const r of rows.slice(0, 15)) {
    console.log(
      `  ${String(r.Stock).padStart(6)} x ${String(r.Rate).padStart(8)}  =  ${String(
        money(r["Stock Value"]).toLocaleString("en-IN"),
      ).padStart(12)}   ${r.Product}`,
    );
  }
  console.log("");
  console.log(`Written: ${file}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());

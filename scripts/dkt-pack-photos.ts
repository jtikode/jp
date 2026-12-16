/**
 * Link DKT India pack photos (public/product-images/dkt/*.webp) to products.
 *
 * Dry run by default: prints what would change and writes nothing.
 * Run:  npx tsx scripts/dkt-pack-photos.ts            (dry run)
 *       npx tsx scripts/dkt-pack-photos.ts --apply    (writes imageUrl, saves a backup JSON first)
 */
import "dotenv/config";
import fs from "node:fs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const ORG_ID = "cmslgqtxb0000ewtcvq1dcxs1";
const COMPANY = "DKT INDIA";
const APPLY = process.argv.includes("--apply");

// image slug -> exact product names (company DKT INDIA)
const MAP: Record<string, string[]> = {
  zaroor: ["ZAROOR 3S MRP10 PTR8.83 SCH3+1 720+240", "ZAROOR 6S MRP20 PTR17.55 SC3+1 360+120"],
  choice: [
    "CHOICE NEW 55BOX CASE 21+7",
    "CHOICE TAB MRP35PTR31.5SCH3+1 33 STR",
    "CHOICE TAB MRP35PTR31.5SCH3+1 33S",
  ],
  "choice-72": ["CHOICE 72", "CHOICE 72 (NEW)"],
  "zaroor-plus-timemax": [
    "ZAROOR PLUS 3-S PTR15.55 600S",
    "ZAROOR PLUS 6-S PTR30.45 300S",
    "TIMEMAX 10-S 120+60 180 S",
    "TIMEMAX 3-S 400+200 600 S",
  ],
  xxx: ["XXX 10-S 120+60 180 S", "XXX 3-S 400+200 600 S"],
  stamina: ["XXX STAMINA 4S MRP37 PTR30.27 600"],
  "timemax-1500": ["TIMEMAX 1500 10S EXTRA DOT 120S", "TIMEMAX 1500 3S EXTRA DOT 400S"],
  "fiesta-banana": ["FIESTA 12S BANANA 12S", "FIESTA 3S BANANA 3'S", "FIESTA BANANA 12S 12S", "FIESTA BANANA 3'S"],
  "fiesta-chocolate": ["FIESTA 12S CHOCOLATE 12S", "FIESTA 3S CHOCOLATE 3'S", "FIESTA CHOCOLATE 12S", "FIESTA CHOCOLATE 3'S"],
  "fiesta-strawberry": ["FIESTA 12S STRAWBERRY 12S", "FIESTA 3S STRAWBERRY 3'S", "FIESTA STRAWBERRY 12S 12S", "FIESTA STRAWBERRY 3'S"],
  "fiesta-ultra-thin": ["FIESTA 12S ULTRA 12S", "FIESTA 3S ULTRA THIN 3'S", "FIESTA ULTRA 12S 12S", "FIESTA ULTRA THIN 3'S"],
  "fiesta-extreme": ["FIESTA 12S EXTREME 12S", "FIESTA 3S EXTREME 3'S", "FIESTA EXTREME 12S 12S", "FIESTA EXTREME 3'S"],
  "fiesta-lube-natural": ["FIESTA LUBRICANT NATURAL 60ML"],
  "fiesta-lube-strawberry": ["FIESTA LUBRICANT STRAWBERRY 60ML"],
  "a-kare": ["A-KARE 1'S"],
  "depo-kare": ["DEPO-KARE INJ. 1 S"],
  "calci-kare": ["CALCI KARE"],
  "fe-kare": ["FE KARE 10 S"],
};

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL as string });
const db = new PrismaClient({ adapter });

async function main() {
  const rows = await db.product.findMany({
    where: { orgId: ORG_ID, company: COMPANY },
    select: { id: true, name: true, imageUrl: true },
  });
  const byName = new Map<string, typeof rows>();
  for (const r of rows) byName.set(r.name, [...(byName.get(r.name) ?? []), r]);

  const plan: { id: string; name: string; before: string | null; after: string }[] = [];
  const problems: string[] = [];
  for (const [slug, names] of Object.entries(MAP)) {
    const file = `public/product-images/dkt/${slug}.webp`;
    if (!fs.existsSync(file)) problems.push(`missing file ${file}`);
    for (const n of names) {
      const hit = byName.get(n);
      if (!hit) problems.push(`no product named "${n}"`);
      else if (hit.length > 1) problems.push(`"${n}" matches ${hit.length} products`);
      else plan.push({ id: hit[0].id, name: n, before: hit[0].imageUrl, after: `/product-images/dkt/${slug}.webp` });
    }
  }

  const mapped = new Set(plan.map((p) => p.name));
  const unmapped = rows.filter((r) => !mapped.has(r.name)).map((r) => r.name);

  for (const p of plan) console.log(`${p.after.split("/").pop()!.padEnd(28)} <- ${p.name}${p.before ? `   (already has ${p.before})` : ""}`);
  console.log(`\n${plan.length} products would get a photo.`);
  if (problems.length) console.log("\nPROBLEMS:\n" + problems.join("\n"));
  console.log(`\nDKT INDIA products left without a photo (${unmapped.length}):\n` + unmapped.join("\n"));

  if (!APPLY) {
    console.log("\nDry run only. Nothing written.");
  } else if (problems.length) {
    console.log("\nNot applying: fix the problems above first.");
  } else {
    const stamp = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(`DKT-Photos-BACKUP-${stamp}.json`, JSON.stringify(plan.map(({ id, name, before }) => ({ id, name, before })), null, 2));
    for (const p of plan) await db.product.update({ where: { id: p.id }, data: { imageUrl: p.after } });
    console.log(`\nApplied ${plan.length} image links. Backup: DKT-Photos-BACKUP-${stamp}.json`);
  }
  await db.$disconnect();
}
main();

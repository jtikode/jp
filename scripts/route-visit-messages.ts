// Builds the "visit today + outstanding" WhatsApp messages for one route.
// Read-only: it sends nothing and changes nothing.
//   npx tsx scripts/route-visit-messages.ts "<route name>" <output folder>
// The output holds shop names, phones and dues, so keep it out of the repo.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { toWhatsAppNumber } from "../src/lib/waLink";

const orgId = "cmslgqtxb0000ewtcvq1dcxs1";
// Visit day: "आज" by default; --tomorrow gives "उद्या"; --date=DD-MM-YYYY names that date.
const TOMORROW = process.argv.includes("--tomorrow");
const DATE_ARG = process.argv.find((a) => a.startsWith("--date="))?.slice(7);
const BATCH = 10;
const BREAK_MINUTES = 20;

const MONTHS = ["जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल", "मे", "जून", "जुलै", "ऑगस्ट", "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"];
function visitWord(): string {
  if (DATE_ARG) {
    const m = DATE_ARG.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (!m || +m[2] < 1 || +m[2] > 12) throw new Error("--date must be DD-MM-YYYY");
    return `${+m[1]} ${MONTHS[+m[2] - 1]} रोजी`;
  }
  return TOMORROW ? "उद्या" : "आज";
}
const VISIT = visitWord();

// Wording rotates from message to message so no two neighbours read the same.
// The facts (visit day, bills, total, app link) never change.
const GREET = ["नमस्कार", "नमस्ते", "सप्रेम नमस्कार", "राम राम", "नमस्कार 🙏"];
const VISIT_LINE = [
  (v: string) => `${v} जे. पी. ट्रेडर्सचे प्रतिनिधी आपल्या दुकानात भेट देतील.`,
  (v: string) => `आमचे प्रतिनिधी ${v} आपल्याकडे येणार आहेत.`,
  (v: string) => `${v} आमच्या रूटवर आपली भेट ठरली आहे.`,
  (v: string) => `जे. पी. ट्रेडर्सकडून ${v} आपल्याला भेट दिली जाईल.`,
  (v: string) => `${v} आमचा माणूस आपल्या मेडिकलवर येईल.`,
];
const BILLS_LINE = ["आपली बिलनिहाय थकबाकी:", "थकीत बिलांचा तपशील:", "आपल्या खात्यातील बाकी बिले:", "बिलवार बाकी रक्कम:"];
const APP_LINE = [
  "ऑर्डर आधीच app.jpkop.in वर टाकू शकता, म्हणजे माल लवकर तयार होईल.",
  "app.jpkop.in वर थेट ऑर्डर करता येते — आधी ऑर्डर टाकल्यास डिलिव्हरी लवकर.",
  "ऑर्डर तयार ठेवा किंवा app.jpkop.in वर पाठवा.",
  "सोयीसाठी ऑर्डर app.jpkop.in वरूनही देता येईल.",
];
const CLOSE = [
  "पेमेंट केले असल्यास कृपया कळवा. धन्यवाद!",
  "काही बिल जुळत नसल्यास रिप्लाय करा. आभारी आहोत.",
  "पेमेंटबद्दल काही असल्यास कळवा. 🙏",
  "शक्य असल्यास पेमेंट तयार ठेवावे. धन्यवाद.",
];
const pick = <T,>(list: T[], i: number, shift: number) => list[(i * (shift + 1) + shift) % list.length];

const inr = (n: number) => `₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}${n < 0 ? " (जमा)" : ""}`;
const day = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" }).replace(/\//g, "-");

async function main() {
  const [wanted, outDir] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!wanted || !outDir) throw new Error('Usage: route-visit-messages.ts "<route name>" <output folder>');

  const routes = await db.route.findMany({ where: { orgId }, select: { id: true, name: true } });
  const q = wanted.trim().toLowerCase();
  let hits = routes.filter((r) => r.name.toLowerCase() === q);
  if (!hits.length) hits = routes.filter((r) => r.name.toLowerCase().includes(q));
  if (hits.length !== 1) {
    console.log("Pick one route:", (hits.length ? hits : routes).map((r) => r.name).join(", "));
    return;
  }
  const route = hits[0];

  const stores = await db.store.findMany({
    where: { orgId, OR: [{ routeId: route.id }, { routeStores: { some: { routeId: route.id } } }] },
    orderBy: [{ visitSequence: "asc" }, { name: "asc" }],
    include: {
      ledgerEntries: { where: { outstandingAmount: { not: 0 } } },
      paymentReports: { orderBy: { createdAt: "desc" }, take: 1 },
      paymentFollowUps: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  type Shop = { name: string; code: string; phone: string; alt: string | null; total: number; lines: string[]; asOn: string; flags: string[] };
  const shops: Shop[] = [];
  const skipped: string[] = [];
  const codeCount = new Map<string, number>();
  for (const s of stores) if (s.externalCode) codeCount.set(s.externalCode, (codeCount.get(s.externalCode) ?? 0) + 1);
  for (const s of stores) {
    const bills = s.ledgerEntries
      .map((e) => ({ no: e.invoiceNo ?? "-", date: e.invoiceDate, dueOn: e.dueDate ?? e.invoiceDate, due: Number(e.outstandingAmount), at: e.importedAt }))
      .sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));
    const total = bills.reduce((sum, b) => sum + b.due, 0);
    if (total < 1) continue;
    const own = s.phone ? toWhatsAppNumber(s.phone) : null;
    const giver = s.orderGiverWhatsapp ? toWhatsAppNumber(s.orderGiverWhatsapp) : null;
    const phone = own ?? giver;
    const alt = own && giver && giver !== own ? giver : null;
    if (!phone) {
      skipped.push(`${s.name} (${inr(total)}): no valid phone`);
      continue;
    }
    const asOn = new Date(Math.max(...bills.map((b) => b.at.getTime())));
    const asOnDate = asOn;
    // Invoice No | Date | Balance | Due Days | Running Total, oldest first.
    let running = 0;
    const lines = bills.map((b) => {
      running += b.due;
      const days = b.dueOn ? Math.max(0, Math.floor((asOnDate.getTime() - b.dueOn.getTime()) / 86400000)) : "-";
      return `${b.no} | ${b.date ? day(b.date) : "-"} | ${inr(b.due)} | ${days} दिवस | ${inr(running)}`;
    });
    const flags: string[] = [];
    if (s.externalCode && (codeCount.get(s.externalCode) ?? 0) > 1) flags.push(`account code ${s.externalCode} is on more than one shop`);
    const report = s.paymentReports[0];
    if (report && report.createdAt > asOn) flags.push(`shop reported a payment on ${day(report.createdAt)}`);
    const follow = s.paymentFollowUps[0];
    if (follow && follow.createdAt > asOn) flags.push(`follow-up on ${day(follow.createdAt)}: ${follow.outcome}`);

    shops.push({ name: s.name.replace(/\s+/g, " ").trim(), code: s.externalCode ?? "", phone, alt, total: Math.round(total), lines, asOn: day(asOn), flags });
  }

  // One message per phone number, even when two shops share it.
  const byPhone = new Map<string, Shop[]>();
  for (const s of shops) byPhone.set(s.phone, [...(byPhone.get(s.phone) ?? []), s]);
  const send = [...byPhone.entries()].map(([phone, group], i) => {
    const message = [
      `${pick(GREET, i, 0)}, ${group.map((s) => s.name).join(" / ")}`,
      pick(VISIT_LINE, i, 1)(VISIT),
      "",
      `${pick(BILLS_LINE, i, 2)} (${group[0].asOn} पर्यंत)`,
      "बिल नं. | तारीख | बाकी | दिवस | एकूण",
      ...group.flatMap((s) => [...(group.length > 1 ? [`— ${s.name}`] : []), ...s.lines, `लेजर एकूण थकबाकी: ${inr(s.total)}`]),
      "",
      pick(APP_LINE, i, 3),
      pick(CLOSE, i, 4),
    ].join("\n");
    const alts = [...new Set(group.map((s) => s.alt).filter((a): a is string => !!a && a !== phone))];
    return {
      name: group.map((s) => s.name).join(" / "),
      phone,
      alts,
      total: group.reduce((a, s) => a + s.total, 0),
      flags: group.flatMap((s) => s.flags),
      message,
    };
  });

  fs.mkdirSync(outDir, { recursive: true });
  const slug = route.name.replace(/[^A-Za-z0-9]+/g, "-");
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const rows = send.map((m, i) => {
    const gap = i > 0 && i % BATCH === 0 ? `<h2>Stop. Take a ${BREAK_MINUTES}-minute break, then batch ${i / BATCH + 1}.</h2>` : "";
    const link = `https://wa.me/${m.phone}?text=${encodeURIComponent(m.message)}`;
    const note = m.flags.length ? `<br><b style="color:#b91c1c">Check first: ${esc(m.flags.join("; "))}</b>` : "";
    const altLinks = m.alts
      .map((a) => ` · <a href="https://wa.me/${a}?text=${encodeURIComponent(m.message)}" target="_blank" rel="noopener">Not on WhatsApp? Try +${a}</a>`)
      .join("");
    return `${gap}<p>${i + 1}. <b>${esc(m.name)}</b> ${inr(m.total)}${note}<br><a href="${link}" target="_blank" rel="noopener">Open in WhatsApp</a>${altLinks}<br><small>Before sending, check the saved contact name. If it says "Do Not Pick" or looks wrong, skip it and tell the office.</small></p>`;
  });
  // Same list as data, for a supervised send run.
  fs.writeFileSync(path.join(outDir, `${slug}.json`), JSON.stringify(send, null, 2));
  const total = inr(send.reduce((a, m) => a + m.total, 0));
  const title = `${route.name}: ${send.length} messages, ${total}`;
  fs.writeFileSync(
    path.join(outDir, `${slug}.html`),
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><body style="font-family:sans-serif;max-width:640px;margin:auto;padding:16px;line-height:1.6"><h1>${esc(title)}</h1>${rows.join("")}${skipped.length ? `<h2>Not sending</h2><ul>${skipped.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</body>`,
  );
  console.log(title, `| batches of ${BATCH}: ${Math.ceil(send.length / BATCH)}`);
  console.log("flagged:", send.filter((m) => m.flags.length).map((m) => `${m.name}: ${m.flags.join("; ")}`));
  console.log("not sending:", skipped);
  if (send.length) console.log(`--- sample\n${send[0].message}`);
}

main().finally(() => db.$disconnect());

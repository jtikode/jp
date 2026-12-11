// Marathi WhatsApp texts the salesman sends from the Home screen: a
// "visit tomorrow" note with the bill-wise outstanding, or an outstanding
// reminder on its own. Pure functions, so the client builds them on tap.

export interface MessageBill {
  no: string;
  /** dd-mm-yyyy */
  date: string;
  amount: number;
  days: number | null;
}

export interface MessageParty {
  name: string;
  total: number;
  bills: MessageBill[];
}

const inr = (n: number) => `₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}${n < 0 ? " (जमा)" : ""}`;

// The wording rotates by party, so the messages a salesman sends in one sitting
// don't all read the same. The bills and totals never change.
const GREET = ["नमस्कार", "नमस्ते", "सप्रेम नमस्कार", "राम राम"];
const VISIT_LINE = [
  "उद्या जे. पी. ट्रेडर्सचे प्रतिनिधी आपल्या दुकानात भेट देतील.",
  "आमचे प्रतिनिधी उद्या आपल्याकडे येणार आहेत.",
  "उद्या आमच्या रूटवर आपली भेट ठरली आहे.",
  "जे. पी. ट्रेडर्सकडून उद्या आपल्याला भेट दिली जाईल.",
];
const BILLS_LINE = ["आपली बिलनिहाय थकबाकी:", "थकीत बिलांचा तपशील:", "आपल्या खात्यातील बाकी बिले:", "बिलवार बाकी रक्कम:"];
const ORDER_LINE = [
  "ऑर्डर आधीच app.jpkop.in वर टाकू शकता, म्हणजे माल लवकर तयार होईल.",
  "app.jpkop.in वर थेट ऑर्डर करता येते. आधी ऑर्डर टाकल्यास डिलिव्हरी लवकर.",
  "ऑर्डर तयार ठेवा किंवा app.jpkop.in वर पाठवा.",
];
const PAY_LINE = [
  "कृपया पेमेंट लवकर करावे. पेमेंट केले असल्यास कळवा. धन्यवाद!",
  "शक्य तितक्या लवकर पेमेंट करावे ही विनंती. 🙏",
  "पेमेंटबद्दल काही असल्यास कळवा. धन्यवाद.",
  "काही बिल जुळत नसल्यास रिप्लाय करा. आभारी आहोत.",
];
const pick = (list: string[], seed: number) => list[Math.abs(seed) % list.length];

function billLines(p: MessageParty, seed: number): string[] {
  if (p.bills.length === 0) return [];
  let running = 0;
  return [
    pick(BILLS_LINE, seed),
    "बिल नं. | तारीख | बाकी | दिवस | एकूण",
    ...p.bills.map((b) => {
      running += b.amount;
      return `${b.no} | ${b.date} | ${inr(b.amount)} | ${b.days ?? "-"} दिवस | ${inr(running)}`;
    }),
    `एकूण थकबाकी: ${inr(p.total)}`,
  ];
}

export function visitTomorrowMessage(p: MessageParty, seed: number): string {
  return [
    `${pick(GREET, seed)}, ${p.name}`,
    pick(VISIT_LINE, seed + 1),
    "",
    ...billLines(p, seed + 2),
    ...(p.bills.length ? [""] : []),
    pick(ORDER_LINE, seed + 3),
    ...(p.total > 0 ? [pick(PAY_LINE, seed + 4)] : []),
  ].join("\n");
}

export function outstandingReminderMessage(p: MessageParty, seed: number): string {
  return [
    `${pick(GREET, seed)}, ${p.name}`,
    "जे. पी. ट्रेडर्सकडून थकबाकीची आठवण.",
    "",
    ...billLines(p, seed + 2),
    "",
    pick(PAY_LINE, seed + 4),
  ].join("\n");
}

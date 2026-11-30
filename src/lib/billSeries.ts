// A bill's series is the letters in front of its number as MARG prints it:
// "JP09389" -> JP, "DKT415" -> DKT, "M049" -> M. MARG puts a "*" in front of
// some bills ("*JP13625"); those belong to the same series. Lines with no series
// ("Balance", "*", "0", blank) belong to none, so no series login ever sees them.
export function billSeries(invoiceNo: string | null | undefined): string | null {
  const match = (invoiceNo ?? "")
    .trim()
    .toUpperCase()
    .replace(/^\*+\s*/, "")
    .match(/^([A-Z]+)[\s\-/]*\d/);
  return match ? match[1] : null;
}

import Papa from "papaparse";
import * as XLSX from "xlsx";

export type RawRow = Record<string, string>;

/**
 * Parses a CSV or Excel file buffer into an array of header->value row objects.
 * Name any date columns in `keepAsWritten`: some ".xls" exports are really text,
 * and XLSX would otherwise turn their 05-10-2026 into 10 May on its own.
 */
export function parseSpreadsheet(
  fileName: string,
  buffer: ArrayBuffer,
  options: { keepAsWritten?: string[] } = {},
): RawRow[] {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".csv")) {
    const text = new TextDecoder().decode(buffer);
    const result = Papa.parse<RawRow>(text, { header: true, skipEmptyLines: true });
    return result.data;
  }

  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];

  // Some distributor exports (e.g. Mankind's rate list) have a blank banner
  // row before the real header row. Treating row 0 as headers unconditionally
  // means the real column names ("BRAND NAME", "MRP", ...) get read as a data
  // row under auto-generated __EMPTY keys instead — findColumn never matches
  // any alias against those, so every row is silently skipped. Scan for the
  // first row with at least two non-empty cells and start parsing there.
  const rowsAsArrays = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
  const headerRowIndex = rowsAsArrays.findIndex(
    (row) => row.filter((cell) => cell !== undefined && cell !== "").length >= 2,
  );

  const toRows = (from: XLSX.WorkSheet) =>
    XLSX.utils.sheet_to_json<RawRow>(from, {
      defval: "",
      range: headerRowIndex >= 0 ? headerRowIndex : 0,
    });

  const rows = toRows(sheet);
  const keep = options.keepAsWritten?.map((name) => name.toLowerCase());
  if (!keep?.length) return rows;

  // `raw` only changes text files; real Excel cells come through the same.
  const written = XLSX.read(buffer, { type: "array", raw: true });
  const writtenRows = toRows(written.Sheets[written.SheetNames[0]]);
  rows.forEach((row, i) => {
    for (const key of Object.keys(row)) {
      const value = writtenRows[i]?.[key];
      if (value !== undefined && keep.includes(key.trim().toLowerCase())) row[key] = value;
    }
  });
  return rows;
}

/**
 * Finds a value in a row by trying each alias case-insensitively against the
 * row's own headers, since master-data exports may not use exact column names.
 */
export function findColumn(row: RawRow, aliases: string[]): string | undefined {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const match = keys.find((k) => k.trim().toLowerCase() === alias.toLowerCase());
    if (match && row[match]?.toString().trim() !== "") {
      return row[match].toString().trim();
    }
  }
  return undefined;
}

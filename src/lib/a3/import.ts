// Turns an uploaded table (CSV, or an Excel sheet read on the server) into a
// metric series. Pure functions: no file system, no database.

export type Cell = string | number;
export type Table = { columns: string[]; rows: Cell[][] };

export const MAX_IMPORT_ROWS = 5000;
export const MAX_COLUMNS = 256;
export const MAX_CELLS = 100_000;
export class TableLimitError extends Error {
  constructor() { super("Import up to 5,000 data rows, 256 columns and 100,000 cells at a time."); }
}

/** Parses CSV text (comma, semicolon or tab separated; quoted fields allowed). */
export function parseCsv(text: string): Table {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [",", ";", "\t"]
    .map((d) => ({ d, n: firstLine.split(d).length }))
    .sort((a, b) => b.n - a.n)[0].d;

  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;
  let cells = 0;
  function pushCell() {
    if (++cells > MAX_CELLS || record.length >= MAX_COLUMNS) throw new TableLimitError();
    record.push(field);
    field = "";
  }
  function pushRow() {
    pushCell();
    if (record.some(c => c.trim())) records.push(record);
    if (records.length > MAX_IMPORT_ROWS + 1) throw new TableLimitError();
    record = [];
  }
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      pushCell();
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      pushRow();
    } else field += ch;
  }
  if (field !== "" || record.length > 0) {
    pushRow();
  }
  return toTable(records);
}

/** Uses the first non-empty row as column names and drops empty rows. */
export function toTable(records: Cell[][]): Table {
  const [header = [], ...rows] = records.filter(row => row.some(c => String(c).trim() !== ""));
  if (rows.length > MAX_IMPORT_ROWS) throw new TableLimitError();
  const width = rows.reduce((n, row) => Math.max(n, row.length), header.length);
  if (width > MAX_COLUMNS) throw new TableLimitError();
  const columns = Array.from({ length: width }, (_, i) => String(header[i] ?? "").trim() || `Column ${i + 1}`);
  return { columns, rows: rows.map(row => row.map(c => typeof c === "string" ? c.trim() : c)) };
}

export type DateOrder = "day_first" | "month_first";

/** Reads a date cell as YYYY-MM-DD. Accepts ISO dates and dd/mm/yyyy or mm/dd/yyyy. */
export function parseDateCell(value: string, order: DateOrder): string | null {
  const v = value.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (iso) return validDate(+iso[1], +iso[2], +iso[3]);
  const parts = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(v);
  if (parts) {
    const [a, b] = [+parts[1], +parts[2]];
    const year = parts[3].length === 2 ? 2000 + +parts[3] : +parts[3];
    return order === "day_first" ? validDate(year, b, a) : validDate(year, a, b);
  }
  return null;
}

function validDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

export type NumberFormat = "decimal_dot" | "decimal_comma";

export function parseNumberCell(value: Cell, format: NumberFormat = "decimal_dot"): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const raw = value.trim().replace(/%$/, "").trim();
  const valid = format === "decimal_dot"
    ? /^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
    : /^[+-]?(?:(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d*)?|,\d+)(?:e[+-]?\d+)?$/i;
  if (!valid.test(raw)) return null;
  const n = Number(format === "decimal_dot" ? raw.replace(/,/g, "") : raw.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export type SeriesImport = {
  series: { date: string; value: number }[];
  /** Rows that could not be read, by 1-based row number after the header. */
  skipped: number[];
};

/** Builds a date-sorted series from two columns. Later rows win for a repeated date. */
export function tableToSeries(table: Table, dateColumn: number, valueColumn: number, order: DateOrder, format: NumberFormat = "decimal_dot"): SeriesImport {
  const byDate = new Map<string, number>();
  const skipped: number[] = [];
  table.rows.forEach((row, i) => {
    const date = parseDateCell(String(row[dateColumn] ?? ""), order);
    const value = parseNumberCell(row[valueColumn] ?? "", format);
    if (date === null || value === null) skipped.push(i + 1);
    else byDate.set(date, value);
  });
  const series = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
  return { series, skipped };
}

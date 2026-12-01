import "server-only";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { Readable } from "node:stream";
import { SaxesParser } from "saxes";
import { MAX_CELLS, MAX_COLUMNS, MAX_IMPORT_ROWS, TableLimitError, toTable, type Cell, type Table } from "./import";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
/** A 2 MB .xlsx can unpack to gigabytes (a "zip bomb"). Real metric sheets stay far below these. */
export const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 1000;

export class UnsafeWorkbookError extends Error {}

/** Checks directory sizes first, then counts actual decoded bytes and worksheet
 * dimensions before ExcelJS creates its in-memory workbook. */
export async function checkXlsxSize(bytes: ArrayBuffer): Promise<void> {
  const zip = await JSZip.loadAsync(bytes);
  const entries = Object.values(zip.files);
  if (entries.length > MAX_ZIP_ENTRIES) throw new UnsafeWorkbookError("too many parts");
  let total = 0;
  for (const entry of entries) {
    // JSZip keeps the size from the zip directory here; it is not part of its typed API.
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
    if (typeof size !== "number" || size < 0) {
      if (entry.dir) continue;
      throw new UnsafeWorkbookError("unknown part size");
    }
    total += size;
    if (total > MAX_UNPACKED_BYTES) throw new UnsafeWorkbookError("unpacks too large");
  }
  let decoded = 0;
  let cells = 0;
  let rowCount = 0;
  for (const entry of entries) {
    if (entry.dir) continue;
    const worksheet = /^xl\/worksheets\/[^/]+\.xml$/i.test(entry.name);
    const parser = worksheet ? new SaxesParser() : undefined;
    const decoder = new TextDecoder();
    parser?.on("opentag", tag => {
      const name = tag.name.split(":").pop();
      if (name === "row" && (++rowCount > MAX_IMPORT_ROWS + 1 || Number(tag.attributes.r) > MAX_IMPORT_ROWS + 1)) throw new TableLimitError();
      if (name === "c") {
        if (++cells > MAX_CELLS) throw new TableLimitError();
        const ref = String(tag.attributes.r ?? "");
        if (ref) {
          const { row, col } = cellPosition(ref);
          if (row > MAX_IMPORT_ROWS + 1 || col > MAX_COLUMNS) throw new TableLimitError();
        }
      }
      if (name === "col" && Number(tag.attributes.max) > MAX_COLUMNS) throw new TableLimitError();
      if (name === "mergeCell") {
        const [from, to] = String(tag.attributes.ref).split(":").map(cellPosition);
        if (to) {
          if (to.col > MAX_COLUMNS || to.row > MAX_IMPORT_ROWS + 1) throw new TableLimitError();
          cells += (to.col - from.col + 1) * (to.row - from.row + 1);
          if (cells > MAX_CELLS) throw new TableLimitError();
        }
      }
    });
    // JSZip supplies a legacy Node readable. Wrap it for async iteration and backpressure.
    const stream = new Readable().wrap(entry.nodeStream());
    for await (const chunk of stream) {
      decoded += chunk.length;
      if (decoded > MAX_UNPACKED_BYTES) throw new UnsafeWorkbookError("decoded byte limit exceeded");
      if (parser) parser.write(decoder.decode(chunk, { stream: true }));
    }
    if (parser) parser.write(decoder.decode()).close();
  }
}

function cellPosition(ref: string) {
  const match = /^([A-Z]{1,3})([1-9][0-9]*)$/i.exec(ref);
  if (!match) throw new TableLimitError();
  const col = [...match[1].toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  return { col, row: Number(match[2]) };
}

/** Reads the first worksheet, retaining native numeric values. Dates become YYYY-MM-DD. */
export async function readXlsx(bytes: ArrayBuffer): Promise<Table & { sheet: string }> {
  await checkXlsxSize(bytes);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  const sheet = workbook.worksheets[0];
  if (!sheet) return { sheet: "", columns: [], rows: [] };
  const records: Cell[][] = [];
  let outputCells = 0;
  sheet.eachRow({ includeEmpty: false }, (row) => {
    outputCells += row.cellCount;
    if (outputCells > MAX_CELLS) throw new TableLimitError();
    const cells: Cell[] = [];
    for (let c = 1; c <= row.cellCount; c++) cells.push(cellText(row.getCell(c).value));
    records.push(cells);
  });
  return { sheet: sheet.name, ...toTable(records) };
}

function cellText(value: ExcelJS.CellValue): Cell {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return String(value);
  if (typeof value === "string") return value;
  if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
  if ("richText" in value) return value.richText.map((r) => r.text).join("");
  if ("text" in value) return String(value.text);
  return "";
}

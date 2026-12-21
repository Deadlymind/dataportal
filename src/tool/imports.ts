import type { WorkBook } from "xlsx";
import { convert, DataError } from "./catalog";

export function decodeText(buffer: ArrayBuffer) {
  const b = new Uint8Array(buffer);
  const encoding = b[0] === 255 && b[1] === 254 ? "utf-16le"
    : b[0] === 254 && b[1] === 255 ? "utf-16be" : "utf-8";
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(buffer);
  } catch {
    throw new DataError("Save the table as UTF-8 CSV or Unicode text and try again.");
  }
}

// Use the header as the hint, so commas in prices and addresses don't
// outweigh the tabs or semicolons separating the actual columns.
function guess(text: string) {
  const counts = new Map([["\t", 0], [";", 0], [",", 0], ["|", 0]]);
  let quoted = false;
  for (const ch of text.replace(/^(?:[ \t]*\n)+/, "")) {
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (ch === "\n") break;
    if (counts.has(ch)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  return Array.from(counts).sort((a, b) => b[1] - a[1])[0][0];
}

// Keep delimited files as literal text, including IDs, dates and "=" fields.
// Bound the matrix during parsing, before allocating a workbook or padding.
export function parseText(input: string, delimiter = "") {
  if (input.includes("\0")) throw new DataError("This looks like binary data. Choose a text file or an Excel workbook.");
  let text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const hint = /^sep=([,;|\t])\n/i.exec(text);
  if (hint) text = text.slice(hint[0].length);
  const sep = delimiter || hint?.[1] || guess(text);
  const lines: string[][] = [];
  let row: string[] = [];
  let start = 0, width = 0;
  let quoted = false, closed = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') i++;
        else {
          quoted = false;
          closed = true;
        }
      }
      continue;
    }
    if (ch === '"' && i === start) {
      quoted = true;
      continue;
    }
    if (i !== text.length && ch !== sep && ch !== "\n") {
      if (closed && ch.trim()) throw new DataError("Check the separator or text after a closing quote.");
      continue;
    }
    const value = text.slice(start, i).trim();
    row.push(closed ? value.slice(1, -1).replaceAll('""', '"') : value);
    start = i + 1;
    closed = false;
    if (row.length > 80) throw new DataError("Limit the table to 80 columns.");
    if (ch === sep) continue;
    if (row.some(Boolean)) {
      lines.push(row);
      width = Math.max(width, row.length);
      if (lines.length > 10001 || width * lines.length > 300000)
        throw new DataError("Limit the table to 10,000 records and 300,000 cells.");
    }
    row = [];
  }
  if (quoted) throw new DataError("Close the quoted field before importing the table.");
  return convert(lines);
}

// Check the declared expanded size before handing a compressed workbook
// to the reader. This is a resource guard, not full ZIP validation.
function checkContainer(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const u32 = (i: number) => view.getUint32(i, true);
  const u16 = (i: number) => view.getUint16(i, true);
  const invalid = "This file does not look like a workbook. Try exporting it as CSV.";
  if (buffer.byteLength < 22) throw new DataError(invalid);
  if (u32(0) === 0xe011cfd0 && u32(4) === 0xe11ab1a1) return;
  if (u32(0) !== 0x04034b50) throw new DataError(invalid);
  let end = buffer.byteLength - 22;
  while (end >= 0 && u32(end) !== 0x06054b50) end--;
  if (end < 0) throw new DataError(invalid);
  let offset = u32(end + 16), bytes = 0;
  for (let i = 0; i < u16(end + 10); i++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) throw new DataError(invalid);
    bytes += u32(offset + 24);
    if (bytes > 64 * 1024 * 1024) throw new DataError("Workbook expands beyond 64 MB. Export one sheet as CSV.");
    offset += 46 + u16(offset + 28) + u16(offset + 30) + u16(offset + 32);
  }
}

export async function readBook(buffer: ArrayBuffer) {
  checkContainer(buffer);
  const { read } = await import("xlsx");
  try {
    return read(buffer, {
      type: "array", cellHTML: false, cellStyles: true, cellFormula: false,
      cellNF: true, sheetRows: 10002,
    });
  } catch {
    throw new DataError("Could not open this workbook. Try an unencrypted Excel file or UTF-8 CSV.");
  }
}

export function visibleSheets(book: WorkBook) {
  return book.SheetNames.filter((_, i) => !book.Workbook?.Sheets?.[i]?.Hidden);
}

export async function getSheet(book: WorkBook, name: string) {
  const { utils } = await import("xlsx");
  if (!visibleSheets(book).includes(name)) throw new DataError("Choose a visible worksheet.");
  const sheet = book.Sheets[name];
  const ref = sheet?.["!ref"];
  if (!ref) throw new DataError("That sheet is empty. Choose a different worksheet.");
  const { s, e } = utils.decode_range(sheet["!fullref"] || ref);
  if (e.r >= 10001 || e.c - s.c >= 80 || (e.r - s.r + 1) * (e.c - s.c + 1) > 300000)
    throw new DataError("Use a sheet with up to 10,000 records, 80 columns and 300,000 cells.");
  const lines: string[][] = [];
  let chars = 0;
  for (let r = s.r; r <= e.r; r++) {
    if (sheet["!rows"]?.[r]?.hidden) continue;
    const row: string[] = [];
    for (let c = s.c; c <= e.c; c++) {
      if (sheet["!cols"]?.[c]?.hidden) continue;
      const cell = sheet[utils.encode_cell({ r, c })];
      const value = cell?.v == null ? "" : cell.t === "n" && (!cell.z || cell.z === "General")
        ? String(cell.v) : utils.format_cell(cell);
      chars += value.length;
      if (chars > 8000000) throw new DataError("Limit a sheet to 8 million characters.");
      row.push(value);
    }
    lines.push(row);
  }
  return convert(lines);
}

// Reads tables: delimited text of every kind, and workbooks.
import type { CellObject, WorkBook } from "xlsx";
import { DataError, headed, limits, toSheet } from "./table";
import type { Sheet } from "./types";
import { shownNumber } from "./values";

/* Text */

export function decodeText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(buffer);
  } catch {
    // Older spreadsheets on Windows still save this one. It has a letter for nearly every byte,
    // so a file full of control characters is something else.
    const text = new TextDecoder("windows-1252").decode(buffer);
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this looks for
    if (/[\u0000-\u0008\u000e-\u001f]/.test(text)) throw new DataError("Save the table as UTF-8 CSV or Unicode text and try again.");
    return text;
  }
}

const separators = ["\t", ";", ",", "|"];

/** The first lines with something in them, each cut at one separator. Quotes are left as they are. */
function firstLines(text: string): string[] {
  const lines: string[] = [];
  let start = 0;
  let inside = false;
  for (let at = 0; at <= text.length && lines.length < 12; at += 1) {
    if (text[at] === '"') inside = !inside;
    if (at < text.length && (inside || text[at] !== "\n")) continue;
    const line = text.slice(start, at);
    if (line.trim()) lines.push(line.replace(/"[^"]*"/g, '"'));
    start = at + 1;
  }
  return lines;
}

/** The header tells the separator best: commas in prices and addresses come later. */
function guess(text: string): string {
  const lines = firstLines(text);
  const often = (line: string, sign: string) => line.split(sign).length - 1;
  const best = (line = "") => [...separators].sort((a, b) => often(line, b) - often(line, a))[0];
  const first = best(lines[0]);
  // A title above the table has no separator in it, or one that no other line has.
  const at = lines.findIndex((line, index) => often(line, best(line)) > 0 && lines.slice(index + 1).some((other) => often(other, best(line)) > 0));
  if (at < 1) return first;
  const sign = best(lines[at]);
  const cells = lines.slice(at).map((line) => line.split(sign));
  const even = cells.every((row) => row.length === cells[0].length);
  // It could also be a list with one column and commas in its texts.
  return even && (sign !== "," || headed(cells)) ? sign : first;
}

/** Cells stay the texts they are, with leading zeros, dates and "=" as written. */
export function parseText(input: string, separator = ""): Sheet {
  if (input.includes("\0")) throw new DataError("This looks like binary data. Choose a text file or an Excel workbook.");
  let text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const hint = /^sep=([,;|\t])\n/i.exec(text);
  if (hint) text = text.slice(hint[0].length);
  const between = separator || hint?.[1] || guess(text);
  const lines: string[][] = [];
  let row: string[] = [];
  let start = 0;
  let width = 0;
  let quoted = false;
  let closed = false;
  for (let index = 0; index <= text.length; index += 1) {
    const sign = text[index];
    if (quoted) {
      if (sign === '"') {
        if (text[index + 1] === '"') index += 1;
        else {
          quoted = false;
          closed = true;
        }
      }
      continue;
    }
    if (sign === '"' && !text.slice(start, index).trim()) {
      quoted = true;
      continue;
    }
    if (index !== text.length && sign !== between && sign !== "\n") {
      if (closed && sign.trim()) throw new DataError("Check the separator or text after a closing quote.");
      continue;
    }
    const value = text.slice(start, index).trim();
    row.push(closed ? value.slice(1, -1).replaceAll('""', '"') : value);
    start = index + 1;
    closed = false;
    if (row.length > limits.columns) throw new DataError("Limit the table to 80 columns.");
    if (sign === between) continue;
    if (row.some(Boolean)) {
      lines.push(row);
      width = Math.max(width, row.length);
      if (lines.length > limits.rows + 1 || width * lines.length > limits.cells) throw new DataError("Limit the table to 10,000 records and 300,000 cells.");
    }
    row = [];
  }
  if (quoted) throw new DataError("Close the quoted field before importing the table.");
  return toSheet(lines);
}

/* Workbooks */

/** Looks at the declared size before the reader unpacks anything. A guard, not a full check of the archive. */
function checkContainer(buffer: ArrayBuffer): void {
  const view = new DataView(buffer);
  const u32 = (at: number) => view.getUint32(at, true);
  const u16 = (at: number) => view.getUint16(at, true);
  const invalid = "This file does not look like a workbook. Try exporting it as CSV.";
  if (buffer.byteLength < 22) throw new DataError(invalid);
  if (u32(0) === 0xe011cfd0 && u32(4) === 0xe11ab1a1) return;
  if (u32(0) !== 0x04034b50) throw new DataError(invalid);
  let end = buffer.byteLength - 22;
  while (end >= 0 && u32(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new DataError(invalid);
  let offset = u32(end + 16);
  let bytes = 0;
  for (let index = 0; index < u16(end + 10); index += 1) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) throw new DataError(invalid);
    bytes += u32(offset + 24);
    if (bytes > 64 * 1024 * 1024) throw new DataError("Workbook expands beyond 64 MB. Export one sheet as CSV.");
    offset += 46 + u16(offset + 28) + u16(offset + 30) + u16(offset + 32);
  }
}

export async function readBook(buffer: ArrayBuffer): Promise<WorkBook> {
  checkContainer(buffer);
  const { read } = await import("xlsx");
  try {
    return read(buffer, { type: "array", cellHTML: false, cellStyles: true, cellFormula: false, cellNF: true, sheetRows: limits.rows + 2 });
  } catch {
    throw new DataError("Could not open this workbook. Try an unencrypted Excel file or UTF-8 CSV.");
  }
}

export const visibleSheets = (book: WorkBook): string[] => book.SheetNames.filter((_, index) => !book.Workbook?.Sheets?.[index]?.Hidden);

/** A number as a cell without a format shows it: whole numbers in full, others without the noise of the arithmetic. */
const general = (value: number): string => String(Number.isInteger(value) ? value : Number(value.toPrecision(11)));

/** The reader writes all numbers the English way. People see them in their workbook as their own language does. */
function signsOf(language?: string): (text: string) => string {
  const parts = new Intl.NumberFormat(language, { numberingSystem: "latn" }).formatToParts(1234567.5);
  const sign = (type: "group" | "decimal") => parts.find((part) => part.type === type)?.value ?? "";
  const [group, decimal] = [sign("group"), sign("decimal")];
  if (group === "," && decimal === ".") return (text) => text;
  return (text) => text.replace(/\d[\d,]*(?:\.\d+)?/g, (number) => number.replace(/[,.]/g, (mark) => (mark === "," ? group : decimal)));
}

/** Excel writes this format as the country of the reader does, so a fixed text would be wrong. */
const localDate = /^m\/d\/yy( h:mm)?$/i;

type Shown = { text: string; day: number | null; amount: number | null };
const nothing: Shown = { text: "", day: null, amount: null };

export async function getSheet(book: WorkBook, name: string, language?: string): Promise<Sheet> {
  const { utils, SSF } = await import("xlsx");
  if (!visibleSheets(book).includes(name)) throw new DataError("Choose a visible worksheet.");
  const sheet = book.Sheets[name];
  const area = sheet?.["!ref"];
  if (!area) throw new DataError("That sheet is empty. Choose a different worksheet.");
  const { s, e } = utils.decode_range(sheet["!fullref"] || area);
  if (e.r - s.r > limits.rows || e.c - s.c >= limits.columns || (e.r - s.r + 1) * (e.c - s.c + 1) > limits.cells) throw new DataError("Use a sheet with up to 10,000 records, 80 columns and 300,000 cells.");
  const shift = book.Workbook?.WBProps?.date1904 ? 1462 : 0;
  const short = new Intl.DateTimeFormat(language, { dateStyle: "short", timeZone: "UTC" });
  const local = signsOf(language);
  const filled = (r: number, c: number) => {
    const { v } = (sheet[utils.encode_cell({ r, c })] ?? {}) as Partial<CellObject>;
    return v !== undefined && v !== null && v !== "";
  };
  const across = Array.from({ length: e.c - s.c + 1 }, (_, at) => s.c + at);
  const down = Array.from({ length: e.r - s.r + 1 }, (_, at) => s.r + at);
  const places = across.filter((c) => !sheet["!cols"]?.[c]?.hidden);
  const lines: Shown[][] = [];
  /** Where each line stands in the workbook. */
  const origins: number[] = [];
  let letters = 0;
  for (const r of down) {
    if (sheet["!rows"]?.[r]?.hidden) continue;
    const line = places.map((c) => shown(sheet[utils.encode_cell({ r, c })]));
    letters += line.reduce((sum, { text }) => sum + text.length, 0);
    if (letters > limits.letters) throw new DataError("Limit a sheet to 8 million characters.");
    if (!line.some(({ text }) => text)) continue;
    lines.push(line);
    origins.push(r);
  }
  const table = toSheet(lines.map((line) => line.map(({ text }) => text)));
  const first = 1 + (table.above?.length ?? 0);
  const body = lines.slice(first);
  // A cell merged over several rows stands in the first of them only, but it is meant for all.
  for (const { s: start, e: end } of sheet["!merges"] ?? []) {
    const column = places.indexOf(start.c);
    if (end.r === start.r || column < 0 || column >= table.headers.length || start.r <= origins[first - 1]) continue;
    const cell = shown(sheet[utils.encode_cell(start)]);
    origins.slice(first).forEach((r, row) => {
      if (r <= start.r || r > end.r) return;
      table.rows[row][column] = cell.text;
      body[row][column] = cell;
    });
  }
  const known = (what: "day" | "amount") => {
    const own = table.headers.flatMap((_, column) => (body.some((line) => (line[column]?.[what] ?? null) !== null) ? [column] : []));
    return own.length ? Object.fromEntries(own.map((column) => [column, body.map((line) => line[column]?.[what] ?? null)])) : undefined;
  };
  const days = known("day");
  const amounts = known("amount");
  const left = {
    rows: down.filter((r) => sheet["!rows"]?.[r]?.hidden && places.some((c) => filled(r, c))).length,
    columns: across.filter((c) => sheet["!cols"]?.[c]?.hidden && down.some((r) => filled(r, c))).length,
  };
  return { ...table, ...(days ? { days } : {}), ...(amounts ? { amounts } : {}), ...(left.rows || left.columns ? { left } : {}) };

  function shown(cell: CellObject | undefined): Shown {
    if (!cell) return nothing;
    const [text, day] = textOf(cell);
    const amount = cell.t === "n" && day === null && !isTime(cell) ? (shownNumber(text) ?? Number(cell.v)) : null;
    return { text: (amount === null ? text : local(text)).trim(), day, amount };
  }
  /** Times of day are texts. */
  function isTime({ z }: CellObject): boolean {
    return Boolean(z && z !== "General" && SSF.is_date(String(z)));
  }
  function textOf(cell: CellObject | undefined): [text: string, day: number | null] {
    if (cell?.v === undefined || cell.v === null) return ["", null];
    if (cell.t !== "n" || typeof cell.v !== "number") return [utils.format_cell(cell), null];
    if (!cell.z || cell.z === "General") return [general(cell.v), null];
    const format = String(cell.z);
    // 25569 is 1 January 1970. Times of day without a date stay texts.
    if (!SSF.is_date(format) || cell.v < 61) return [utils.format_cell(cell), null];
    // Behind the year 9999 there are no dates any more, whatever the format of the cell says.
    if (cell.v + shift >= 2958466) return [general(cell.v), null];
    const day = Math.floor(cell.v) - 25569 + shift;
    const inShort = () => short.format(new Date(day * 864e5));
    if (localDate.test(format)) return [inShort(), day];
    try {
      // The reader stumbles over "dd.mm.yyyy" and would hand out the bare day number.
      return [cell.w ?? SSF.format(format.replace(/(?<!\\)\.(?!0)/g, "\\."), cell.v, { date1904: shift > 0 }), day];
    } catch {
      return [inShort(), day];
    }
  }
}

// What it takes to read a table, wherever it runs.
import { decodeText, getSheet, parseText, readBook, visibleSheets } from "./read";
import { DataError, limits } from "./table";
import type { Sheet } from "./types";

export type Order = { file?: File; text?: string; separator?: string; worksheet?: string; language: string };
export type Opened = {
  sheet: Sheet;
  /** Worksheets to choose from, for workbooks. */
  worksheets: string[];
  worksheet?: string;
};
export const tableFiles = ".csv,.tsv,.tab,.txt,.xlsx,.xlsm,.xls,.ods";

/** What a file holds counts, not what it is called: an export named ".xls" is often plain text, and a workbook may arrive as ".csv". */
function holdsBook(buffer: ArrayBuffer, name: string): boolean {
  const start = new Uint8Array(buffer, 0, Math.min(2000, buffer.byteLength));
  const begins = (...bytes: number[]) => bytes.every((byte, at) => start[at] === byte);
  if (begins(0x50, 0x4b, 3, 4) || begins(0xd0, 0xcf, 0x11, 0xe0)) return true;
  if (!/\.(xlsx|xlsm|xls|ods)$/i.test(name) || begins(0xff, 0xfe) || begins(0xfe, 0xff)) return false;
  // Markup or a damaged archive under the name of a workbook: the reader of workbooks says what is wrong with it.
  return start.includes(0) || /^\s*</.test(new TextDecoder().decode(start));
}

export async function readTable({ file, text, separator, worksheet, language }: Order): Promise<Opened> {
  if (!file) {
    if (!text?.trim()) throw new DataError("Include a header row and at least one row of data.");
    if (text.length > limits.paste) throw new DataError("Choose a file under 8 MB or paste up to 2 million characters.");
    return { sheet: parseText(text, separator), worksheets: [] };
  }
  if (!file.size) throw new DataError("That file is empty.");
  if (file.size > limits.file) throw new DataError("Choose a file under 8 MB or paste up to 2 million characters.");
  const buffer = await file.arrayBuffer();
  if (!holdsBook(buffer, file.name)) return { sheet: parseText(decodeText(buffer), separator || (/\.(tsv|tab)$/i.test(file.name) ? "\t" : "")), worksheets: [] };
  const book = await readBook(buffer);
  const worksheets = visibleSheets(book);
  if (!worksheets.length) throw new DataError("No visible sheets found.");
  // The first sheet is often a title page: take the first one that holds a table.
  let problem: unknown;
  for (const name of worksheet ? [worksheet] : worksheets) {
    try {
      return { sheet: await getSheet(book, name, language), worksheets, worksheet: name };
    } catch (error) {
      problem ??= error;
    }
  }
  throw problem;
}

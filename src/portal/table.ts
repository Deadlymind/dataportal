// From raw lines to a table with headings.
import { t } from "../i18n";
import type { Sheet } from "./types";

/** A problem worth telling people about, in words for them. */
export class DataError extends Error {}

export const limits = { rows: 10_000, columns: 80, cells: 300_000, letters: 8_000_000, file: 8 * 1024 * 1024, paste: 2_000_000 } as const;

/** Whether the first of these rows names the columns: there are words in it, and only numbers below one of them. */
export const headed = ([first, ...rest]: readonly (readonly string[])[]): boolean =>
  rest.length > 0 && first.some((heading, column) => heading && !/\d/.test(heading) && rest.every((row) => /^\W*\d/.test(row[column] ?? "")));

/** Reports begin with a line or two that only say what the table is about: one cell each, and then a whole row of headings. */
function linesAbove(data: readonly (readonly string[])[]): number {
  const filled = (row: readonly string[]) => row.filter(Boolean).length;
  const at = data.slice(0, 10).findIndex((row) => filled(row) > 1);
  if (at < 1 || data.length < at + 2) return 0;
  // With two columns it could be that only the first one has a name.
  return filled(data[at]) > 2 || headed(data.slice(at, at + 40)) ? at : 0;
}

export function toSheet(lines: readonly (readonly unknown[])[]): Sheet {
  const all = lines.map((row) => row.map((cell) => String(cell ?? "").trim())).filter((row) => row.some(Boolean));
  const first = linesAbove(all);
  const data = all.slice(first);
  if (data.length < 2) throw new DataError("Include a header row and at least one row of data.");
  let width = data.reduce((most, row) => Math.max(most, row.length), 0);
  while (width > 1 && data.every((row) => !row[width - 1])) width -= 1;
  if (data.length > limits.rows + 1 || width > limits.columns || width * data.length > limits.cells) throw new DataError("Limit a worksheet to 10,000 rows, 80 columns and 300,000 cells.");
  const seen = new Set<string>();
  const generated: number[] = [];
  const headers = Array.from({ length: width }, (_, index) => {
    const own = data[0][index]?.replace(/\s+/g, " ") ?? "";
    if (!own) generated.push(index);
    const base = own || `Column ${index + 1}`;
    let name = base;
    for (let copy = 2; seen.has(name.toLowerCase()); copy += 1) name = `${base} (${copy})`;
    seen.add(name.toLowerCase());
    return name;
  });
  return {
    headers,
    rows: data.slice(1).map((row) => headers.map((_, index) => row[index] ?? "")),
    ...(generated.length ? { generated } : {}),
    ...(first ? { above: all.slice(0, first).map((row) => row.join(" ").trim()) } : {}),
  };
}

/** Headings as people see them: only the ones we made up follow the language. */
export function headingsOf(sheet: Sheet): string[] {
  const { headers, generated } = sheet;
  if (!generated?.length) return headers;
  const used = new Set(headers.filter((_, index) => !generated.includes(index)).map((name) => name.toLowerCase()));
  return headers.map((name, index) => {
    if (!generated.includes(index)) return name;
    const base = t("Column {number}", { number: index + 1 });
    let own = base;
    for (let copy = 2; used.has(own.toLowerCase()); copy += 1) own = `${base} (${copy})`;
    used.add(own.toLowerCase());
    return own;
  });
}

const quoted = (cell: string) => (/[",;\n\r]|^\s|\s$/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);
/** Comma separated values. A cell that a spreadsheet would run as a formula gets an apostrophe. */
export const toCsv = (lines: readonly (readonly string[])[]): string => `\uFEFF${lines.map((row) => row.map((cell) => quoted(/^[=+@\t\r]|^-(?![\d.,\s]*$)/.test(cell) ? `'${cell}` : cell)).join(",")).join("\r\n")}\r\n`;

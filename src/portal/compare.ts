// The next version of a table against the one that is open: what came, what
// changed, what is gone. And how the settings move over.
import { isCode } from "./detect";
import { headingsOf } from "./table";
import type { Publish, Settings, Sheet } from "./types";
import { alike, shownNumber } from "./values";

export type Change = { row: number; before: number; cells: { column: number; from: string; to: string }[] };
export type Comparison = {
  /** For each column of the new table, the same one in the old. */
  columns: (number | null)[];
  /** Columns of the new table that had another heading before. Their cells gave them away. */
  renamed: number[];
  /** The new column by which entries are recognised, or null when only whole rows can be compared. */
  key: number | null;
  /** Rows of the new table. */
  added: number[];
  changed: Change[];
  /** Rows of the old table. */
  gone: number[];
  newColumns: number[];
  /** Columns of the old table. */
  lostColumns: number[];
  same: number;
};

const plain = (text: string) => text.trim().toLowerCase();

/** Columns whose cells are filled and all different. */
const uniqueIn = (sheet: Sheet, column: number): boolean => {
  const cells = sheet.rows.map((row) => plain(row[column])).filter(Boolean);
  return cells.length >= sheet.rows.length * 0.9 && new Set(cells).size >= cells.length * 0.98;
};
const cellOf = (sheet: Sheet, row: number, column: number) => ({ text: sheet.rows[row][column], amount: sheet.amounts?.[column]?.[row] ?? null, day: sheet.days?.[column]?.[row] ?? null });

type Shared = { column: number; before: number };
type Pairs = { pairs: [before: number, row: number][]; added: number[]; gone: number[] };

/** Finds pairs of rows with the same mark. A mark that stands there twice is paired in order. */
function pair(old: readonly string[], next: readonly string[]): Pairs {
  const waiting = new Map<string, number[]>();
  old.forEach((mark, row) => {
    const rows = waiting.get(mark);
    if (rows) rows.push(row);
    else waiting.set(mark, [row]);
  });
  const pairs: [number, number][] = [];
  const added: number[] = [];
  next.forEach((mark, row) => {
    const before = waiting.get(mark)?.shift();
    if (before === undefined) added.push(row);
    else pairs.push([before, row]);
  });
  return { pairs, added, gone: [...waiting.values()].flat().sort((a, b) => a - b) };
}

/** What a row is recognised by. A workbook may write the number 1001 as "1,001" in one version and as "1001" in the next. */
function marks(old: Sheet, next: Sheet, { before, column }: Shared): [old: string[], next: string[]] {
  const numbered = Boolean(old.amounts?.[before] ?? next.amounts?.[column]);
  const of = (sheet: Sheet, at: number) =>
    sheet.rows.map((row, line) => {
      const amount = numbered ? (sheet.amounts?.[at]?.[line] ?? (/^[\d\s.,'’-]+$/.test(row[at]) ? shownNumber(row[at]) : null)) : null;
      return amount === null ? plain(row[at]) : String(amount);
    });
  return [of(old, before), of(next, column)];
}
function pairRows(old: Sheet, next: Sheet, shared: readonly Shared[], key: Shared | undefined): Pairs {
  if (key) return pair(...marks(old, next, key));
  // Without a common column no row can be the same as another.
  if (!shared.length) return { pairs: [], added: next.rows.map((_, row) => row), gone: old.rows.map((_, row) => row) };
  const whole = (sheet: Sheet, side: keyof Shared) => sheet.rows.map((row) => shared.map((one) => row[one[side]]).join("\u0001"));
  return pair(whole(old, "before"), whole(next, "column"));
}

/** The common column that tells the entries apart: their names, then codes, then other words, and numbers last, because prices change. */
function keyOf(old: Sheet, next: Sheet, shared: readonly Shared[], title: number | undefined): Shared | undefined {
  const rank = ({ before }: Shared) => (before === title ? 0 : isCode(old.headers[before]) ? 1 : old.rows.some((row) => /\p{L}{2}/u.test(row[before])) ? 2 : 3);
  return [...shared].sort((a, b) => rank(a) - rank(b)).find(({ column, before }) => uniqueIn(old, before) && uniqueIn(next, column));
}

/** How far two columns agree in the same rows, beyond what chance would give: always is 1, no better than dice is 0. */
function agreement(old: Sheet, next: Sheet, { before, column }: Shared, pairs: Pairs["pairs"]): number {
  const filled = pairs.slice(0, 2000).filter(([from, row]) => old.rows[from][before] || next.rows[row][column]);
  const same = filled.filter(([from, row]) => alike(cellOf(old, from, before), cellOf(next, row, column))).length;
  const count = (list: readonly string[]) => {
    const counts = new Map<string, number>();
    for (const cell of list) counts.set(cell, (counts.get(cell) ?? 0) + 1);
    return counts;
  };
  const one = count(filled.map(([from]) => old.rows[from][before]));
  const two = count(filled.map(([, row]) => next.rows[row][column]));
  const chance = [...one].reduce((sum, [cell, times]) => sum + times * (two.get(cell) ?? 0), 0) / Math.max(1, filled.length) ** 2;
  return filled.length && chance < 1 ? (same / filled.length - chance) / (1 - chance) : 0;
}
/** How many names of the shorter column are in the other one. Numbers alone prove nothing: every list has a 1, 2 and 3. */
function overlap(old: Sheet, next: Sheet, { before, column }: Shared): number {
  if (!uniqueIn(old, before) || !uniqueIn(next, column)) return 0;
  const names = (sheet: Sheet, at: number) => new Set(sheet.rows.map((row) => plain(row[at])).filter(Boolean));
  const [one, two] = [names(old, before), names(next, column)];
  return [...two].filter((name) => /\p{L}/u.test(name) && one.has(name)).length / Math.min(one.size, two.size);
}

/** For each column of the new table the same one in the old: by its heading, or by its cells when the heading is another one now. */
function match(old: Sheet, next: Sheet, title: number | undefined): (number | null)[] {
  const made = (sheet: Sheet, column: number) => sheet.generated?.includes(column) ?? false;
  const headings = new Map(old.headers.map((heading, column) => [plain(heading), column]));
  const same = next.headers.map((heading) => headings.get(plain(heading)) ?? null);
  // "Column 3" is our own name for an empty heading and says nothing about the cells.
  const columns = same.map((before, column) => (before !== null && (made(next, column) || made(old, before)) ? null : before));
  const settle = (sure: (one: Shared) => number) => {
    const open = next.headers.flatMap((_, column) => (columns[column] === null ? old.headers.flatMap((_heading, before) => (columns.includes(before) ? [] : [{ before, column }])) : []));
    const far = ({ before, column }: Shared) => Math.abs(before - column);
    const found = open.map((one) => ({ ...one, sure: sure(one) })).filter((one) => one.sure >= 0.6);
    for (const { before, column } of found.sort((a, b) => b.sure - a.sure || far(a) - far(b))) if (columns[column] === null && !columns.includes(before)) columns[column] = before;
  };
  const shared = () => columns.flatMap((before, column) => (before === null ? [] : [{ column, before }]));
  // Without a name in common the names themselves may stand under another heading. Then the rows can be paired by them.
  if (!keyOf(old, next, shared(), title)) settle((one) => overlap(old, next, one));
  const { pairs } = pairRows(old, next, shared(), keyOf(old, next, shared(), title));
  settle((one) => agreement(old, next, one, pairs));
  return columns.map((before, column) => before ?? (columns.includes(same[column]) ? null : same[column]));
}

/** `title` is the old column that names the entries: it is asked first. `key` is a column somebody chose. */
export function compare(old: Sheet, next: Sheet, title?: number, key?: number | null): Comparison {
  const columns = match(old, next, title);
  const shared = columns.flatMap((before, column) => (before === null ? [] : [{ column, before }]));
  const chosen = key === undefined ? keyOf(old, next, shared, title) : key === null ? undefined : shared.find(({ column }) => column === key);
  const { pairs, added, gone } = pairRows(old, next, shared, chosen);
  const changed = pairs.flatMap(([before, row]): Change[] => {
    const cells = shared.flatMap((one) => {
      const [from, to] = [cellOf(old, before, one.before), cellOf(next, row, one.column)];
      return alike(from, to) ? [] : [{ column: one.column, from: from.text, to: to.text }];
    });
    return cells.length ? [{ row, before, cells }] : [];
  });
  return {
    columns,
    renamed: shared.flatMap(({ column, before }) => (plain(next.headers[column]) === plain(old.headers[before]) ? [] : [column])),
    key: chosen?.column ?? null,
    added,
    changed,
    gone,
    newColumns: columns.flatMap((before, column) => (before === null ? [column] : [])),
    lostColumns: old.headers.flatMap((_, column) => (columns.includes(column) ? [] : [column])),
    same: pairs.length - changed.length,
  };
}

/** The same settings for the new table. Columns nobody has seen before start hidden. */
export function carry(settings: Settings, { columns, newColumns }: Comparison, old: Sheet, next: Sheet): Settings {
  const now = (before: number) => columns.indexOf(before);
  /** The rule for the rows follows its column. Without that column nothing goes out until somebody has decided again. */
  const follow = (publish: Publish): Publish => {
    const { column, lost } = publish;
    const back = lost === undefined ? -1 : next.headers.findIndex((heading) => plain(heading) === plain(lost));
    const known = publish.known ?? [...new Set(old.rows.map((row) => row[column]))];
    if (column < 0) return back < 0 ? publish : { column: back, values: publish.values, known };
    return now(column) < 0 ? { ...publish, column: -1, known, lost: headingsOf(old)[column] } : { ...publish, column: now(column), known };
  };
  const slots = settings.slots.flatMap((slot) => {
    const source = now(slot.source);
    return source < 0 ? [] : [{ ...slot, source }];
  });
  return { ...settings, publish: settings.publish && follow(settings.publish), slots: [...slots, ...newColumns.map((source) => ({ source, role: "hidden" as const, card: true, because: "new" as const }))] };
}

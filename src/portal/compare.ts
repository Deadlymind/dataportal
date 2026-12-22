// The next version of a table against the one that is open: what came, what
// changed, what is gone. And how the settings move over.
import type { Settings, Sheet } from "./types";

export type Change = { row: number; before: number; cells: { column: number; from: string; to: string }[] };
export type Comparison = {
  /** For each column of the new table, the same one in the old. */
  columns: (number | null)[];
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

/** Without a common column no row can be the same as another. */
const apart = (old: Sheet, next: Sheet): Pairs => ({ pairs: [], added: next.rows.map((_, row) => row), gone: old.rows.map((_, row) => row) });

/** `title` is the old column that names the entries: it is asked first. `key` is a column somebody chose. */
export function compare(old: Sheet, next: Sheet, title?: number, key?: number | null): Comparison {
  const headings = new Map(old.headers.map((heading, column) => [plain(heading), column]));
  const columns = next.headers.map((heading) => headings.get(plain(heading)) ?? null);
  const shared = columns.flatMap((before, column) => (before === null ? [] : [{ column, before }]));
  const recognised = [...shared].sort((a, b) => Number(b.before === title) - Number(a.before === title)).find(({ column, before }) => uniqueIn(old, before) && uniqueIn(next, column));
  const chosen = key === undefined ? recognised : key === null ? undefined : shared.find(({ column }) => column === key);
  const newColumns = columns.flatMap((before, column) => (before === null ? [column] : []));
  const lostColumns = old.headers.flatMap((_, column) => (columns.includes(column) ? [] : [column]));

  const whole = (sheet: Sheet, side: "column" | "before") => sheet.rows.map((row) => shared.map((one) => row[one[side]]).join("\u0001"));
  const { pairs, added, gone } = chosen
    ? pair(
        old.rows.map((row) => plain(row[chosen.before])),
        next.rows.map((row) => plain(row[chosen.column])),
      )
    : shared.length
      ? pair(whole(old, "before"), whole(next, "column"))
      : apart(old, next);
  const changed = pairs.flatMap(([before, row]): Change[] => {
    const cells = shared.flatMap((one) => {
      const from = old.rows[before][one.before];
      const to = next.rows[row][one.column];
      return from === to ? [] : [{ column: one.column, from, to }];
    });
    return cells.length ? [{ row, before, cells }] : [];
  });
  return { columns, key: chosen?.column ?? null, added, changed, gone, newColumns, lostColumns, same: pairs.length - changed.length };
}

/** The same settings for the new table. Columns nobody has seen before start hidden. */
export function carry(settings: Settings, { columns, newColumns }: Comparison): Settings {
  const now = (before: number) => columns.indexOf(before);
  const slots = settings.slots.flatMap((slot) => {
    const source = now(slot.source);
    return source < 0 ? [] : [{ ...slot, source }];
  });
  const publish = settings.publish && now(settings.publish.column) >= 0 ? { ...settings.publish, column: now(settings.publish.column) } : null;
  return { ...settings, publish, slots: [...slots, ...newColumns.map((source) => ({ source, role: "hidden" as const, card: true, because: "new" as const }))] };
}

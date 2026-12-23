// Turns a table and its settings into the data of the page. What is hidden is
// left out here, so nothing after this point can give it away.
import { type Reading, readingOf } from "./detect";
import { headingsOf } from "./table";
import type { Labels, PortalColumn, PortalPage, Settings, Sheet, Slot } from "./types";

export type Source = {
  sheet: Sheet;
  settings: Settings;
  /** The embedded picture for a cell, when there is one. */
  picture: (cell: string) => string | undefined;
  /** Rows that came with the last version. */
  fresh?: readonly number[];
};
export type Built = PortalPage & {
  /** Table row of each entry. */
  origin: number[];
  /** Names in the picture column that no file was found for. */
  missing: string[];
  /** Pictures that stay at their address on the web. */
  away: string[];
};

export const slug = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

/** Short names for addresses, each of them once. */
export function unique(names: readonly string[], fallback: string, taken: readonly string[] = []): string[] {
  const used = new Set(taken);
  return names.map((name, at) => {
    const base = slug(name) || `${fallback}-${at + 1}`;
    let own = base;
    for (let copy = 2; used.has(own); copy += 1) own = `${base}-${copy}`;
    used.add(own);
    return own;
  });
}
/** Words that addresses need themselves, and the one name that every object has already. */
const reserved = ["q", "sort", "view", "page", "entry", "list", "constructor"];

/** A short number for a text, always the same one. */
function mark(text: string): string {
  let value = 2166136261;
  for (let at = 0; at < text.length; at += 1) value = Math.imul(value ^ text.charCodeAt(at), 16777619);
  return (value >>> 0).toString(36);
}

/** What the shortlists of visitors are kept under, as long as the settings do not say it. */
export function pageId(sheet: Sheet, { title, slots }: Settings): string {
  const headings = headingsOf(sheet);
  return mark([title, ...slots.filter(({ role }) => role !== "hidden").map((slot) => slot.name?.trim() || headings[slot.source])].join("\n"));
}

export const webAddress = /^(https?:\/\/|data:image\/)/i;

/** The rows that will be on the page. Without the column that decides it, there are none. */
export function publishedRows(sheet: Sheet, { publish }: Pick<Settings, "publish">): number[] {
  const all = sheet.rows.map((_, row) => row);
  if (!publish) return all;
  const wanted = new Set(publish.values);
  return all.filter((row) => wanted.has(sheet.rows[row][publish.column]));
}
/** Values that came after the maker decided which rows go out, with their number of rows. They stay out until they are ticked. */
export function undecided(sheet: Sheet, { publish }: Pick<Settings, "publish">): [value: string, rows: number][] {
  if (!publish?.known || publish.column < 0) return [];
  const seen = new Set([...publish.known, ...publish.values]);
  const waiting = new Map<string, number>();
  for (const row of sheet.rows) if (!seen.has(row[publish.column])) waiting.set(row[publish.column], (waiting.get(row[publish.column]) ?? 0) + 1);
  return [...waiting];
}

export function buildPage(source: Source, lang: string, rtl: boolean, labels: Labels): Built {
  const { sheet, settings } = source;
  const headings = headingsOf(sheet);
  const shown = settings.slots.filter(({ role }) => role !== "hidden");
  const names = shown.map((slot) => slot.name?.trim() || headings[slot.source]);
  const keys = unique(names, "column", reserved);
  const origin = publishedRows(sheet, settings);
  const all = shown.map((slot) => origin.map((row) => sheet.rows[row][slot.source]));

  const pictures: string[] = [];
  const places = new Map<string, string>();
  const missing = new Set<string>();
  const away = new Set<string>();
  const pictureCell = (cell: string): string => {
    if (!cell) return "";
    const known = places.get(cell);
    if (known !== undefined) return known;
    const embedded = source.picture(cell);
    let place = "";
    if (embedded) place = `#${pictures.push(embedded) - 1}`;
    else if (webAddress.test(cell)) {
      place = cell;
      if (/^http/i.test(cell)) away.add(cell);
    } else missing.add(cell);
    places.set(cell, place);
    return place;
  };

  const columns = shown.map((slot, at): PortalColumn => {
    const base = { name: names[at], key: keys[at], card: slot.card, source: slot.source };
    return { ...base, ...workOf(sheet, slot, origin, lang) };
  });
  const rows = origin.map((_, row) => columns.map((column, at) => (column.role === "picture" ? pictureCell(all[at][row]) : all[at][row])));
  const title = columns.findIndex(({ role }) => role === "title");
  const added = new Set(source.fresh);
  const fresh = origin.flatMap((row, at) => (added.has(row) ? [at] : []));

  return {
    data: {
      id: settings.id || pageId(sheet, settings),
      lang,
      rtl,
      columns,
      rows,
      slugs: unique(
        rows.map((row) => row[title] ?? ""),
        "entry",
      ),
      pictures,
      ...(fresh.length ? { fresh } : {}),
    },
    labels,
    options: {
      title: settings.title.trim() || labels.results,
      summary: settings.summary.trim(),
      look: settings.look,
      scheme: settings.scheme,
      accent: settings.accent,
      tab: settings.tab,
      views: settings.views.filter((view) => (view === "gallery" ? columns.some(({ role }) => role === "picture") : view === "timeline" ? columns.some(({ role, plain }) => role === "date" || plain) : true)),
      pageSize: settings.pageSize,
      shortlist: settings.shortlist,
      letters: settings.letters,
    },
    origin,
    missing: [...missing],
    away: [...away],
  };
}

function workOf(sheet: Sheet, slot: Slot, origin: readonly number[], lang: string): Pick<PortalColumn, "role"> & Partial<PortalColumn> {
  const reading = readingOf(sheet, slot.source, lang, slot);
  const { profile, dates, numbers } = reading;
  if (slot.role === "range" && dates) return { role: "date", step: 1, values: origin.map((row) => dates.values[row]) };
  if (slot.role === "range" && numbers) {
    const { values, plain, step, before, after } = numbers;
    return { role: "number", step, values: origin.map((row) => values[row]), ...(plain ? { plain } : {}), ...(before ? { before } : {}), ...(after ? { after } : {}) };
  }
  if (slot.role === "picture") return { role: "picture" };
  const sorts = slot.split ? undefined : sortsOf(reading, (row) => sheet.rows[row][slot.source], origin, lang);
  if (slot.role === "category") return { role: "category", ...(slot.split ? { split: slot.split } : {}), ...(sorts ? { sorts } : {}) };
  if (slot.role === "title") return { role: "title", ...(sorts ? { sorts } : {}) };
  // Also what was meant as a range and cannot be read as one. The editor says so.
  return { role: "text", ...(profile.average > 48 || profile.longest > 110 ? { long: true } : {}), ...(sorts ? { sorts } : {}) };
}

/** What the cells of a text column mean, when they are amounts or dates and their letters would be put in a wrong order: 950 comes before 1,200. */
function sortsOf({ dates, numbers, profile }: Reading, cell: (row: number) => string, origin: readonly number[], lang: string): (number | null)[] | undefined {
  // A text with a year here and there stays a text.
  const values = [dates?.values, numbers?.values].find((list) => list && list.slice(0, 1500).filter((value) => value !== null).length >= Math.max(1, profile.filled * 0.8));
  if (!values) return undefined;
  const collator = new Intl.Collator(lang, { numeric: true, sensitivity: "base" });
  const list = origin.filter((row) => values[row] !== null).sort((a, b) => Number(values[a]) - Number(values[b]));
  const wrong = list.some((row, at) => at > 0 && Number(values[list[at - 1]]) < Number(values[row]) && collator.compare(cell(list[at - 1]), cell(row)) >= 0);
  return wrong ? origin.map((row) => values[row]) : undefined;
}

/** What leaves this computer: the page without the notes only the editor needs. */
export function forFile({ data, labels, options }: PortalPage): PortalPage {
  return { data: { ...data, columns: data.columns.map(({ source: _, ...column }) => column) }, labels, options };
}

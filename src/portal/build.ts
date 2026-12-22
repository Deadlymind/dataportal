// Turns a table and its settings into the data of the page. What is hidden is
// left out here, so nothing after this point can give it away.
import { readingOf } from "./detect";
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

export const webAddress = /^(https?:\/\/|data:image\/)/i;

/** The rows that will be on the page. */
export function publishedRows(sheet: Sheet, { publish }: Pick<Settings, "publish">): number[] {
  const all = sheet.rows.map((_, row) => row);
  if (!publish) return all;
  const wanted = new Set(publish.values);
  return all.filter((row) => wanted.has(sheet.rows[row][publish.column]));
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
      id: mark([settings.title, ...names].join("\n")),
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
  const { profile, dates, numbers } = readingOf(sheet, slot.source, lang, slot.order);
  if (slot.role === "range") {
    if (dates) return { role: "date", step: 1, values: origin.map((row) => dates.values[row]) };
    if (numbers) {
      const { values, plain, step, before, after } = numbers;
      return { role: "number", step, values: origin.map((row) => values[row]), ...(plain ? { plain } : {}), ...(before ? { before } : {}), ...(after ? { after } : {}) };
    }
    return { role: "text" };
  }
  if (slot.role === "category") return { role: "category", ...(slot.split ? { split: slot.split } : {}) };
  if (slot.role === "text") return { role: "text", ...(profile.average > 48 || profile.longest > 110 ? { long: true } : {}) };
  return { role: slot.role === "title" ? "title" : "picture" };
}

/** What leaves this computer: the page without the notes only the editor needs. */
export function forFile({ data, labels, options }: PortalPage): PortalPage {
  return { data: { ...data, columns: data.columns.map(({ source: _, ...column }) => column) }, labels, options };
}

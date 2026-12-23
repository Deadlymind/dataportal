// What is being worked on: the table, its settings and its pictures. Every
// change gives a new project, so undo only has to remember the old ones.
import { t } from "../i18n";
import { slug, webAddress } from "../portal/build";
import { type Comparison, carry } from "../portal/compare";
import { defaults, place, suggest } from "../portal/detect";
import type { Opened } from "../portal/open.shared";
import { type Album, finder, folderOf, joined, nameIn, type PictureSize } from "../portal/pictures";
import { headingsOf } from "../portal/table";
import { type Settings, type Sheet, type View, views } from "../portal/types";
import { pictureName } from "../portal/values";
import { museum, pictureFor } from "../sample/museum";
import { sampleSettings, sampleTitle } from "../sample/settings";

export type Origin = {
  kind: "sample" | "file" | "paste";
  name: string;
  worksheet?: string;
  worksheets: string[];
  /** The workbook itself, for its other worksheets. It belongs to the project, so undo brings the right one back. */
  file?: File;
};
export type Project = {
  sheet: Sheet;
  settings: Settings;
  origin: Origin;
  album: Album;
  pictureSize: PictureSize;
  /** Rows that came with the last version, to be marked as new. */
  fresh: readonly number[];
};

export const sampleProject = (sheet: Sheet = museum()): Project => ({
  sheet,
  settings: sampleSettings(),
  origin: { kind: "sample", name: sampleTitle(), worksheets: [] },
  album: {},
  pictureSize: "medium",
  fresh: [],
});

/** Whether this is the sample as it was, in the language of the visitor. */
export function isUntouched({ sheet, settings, origin, album }: Project): boolean {
  if (origin.kind !== "sample" || Object.keys(album).length) return false;
  const first = sampleProject();
  return JSON.stringify([sheet.rows, settings]) === JSON.stringify([first.sheet.rows, first.settings]);
}

export function openedProject({ sheet, worksheet, worksheets }: Opened, name: string, title: string, language: string, kind: Origin["kind"] = "file", file?: File): Project {
  return {
    sheet,
    settings: defaults(sheet, title, language),
    origin: { kind, name, worksheets, ...(worksheet ? { worksheet } : {}), ...(worksheets.length > 1 && file ? { file } : {}) },
    album: {},
    pictureSize: "medium",
    fresh: [],
  };
}

export const pictureOf = ({ album, origin }: Project): ((cell: string) => string | undefined) => {
  const find = finder(album);
  return (cell) => {
    // Pictures from the web are kept under their whole address.
    const key = Object.hasOwn(album, cell) ? cell : find(cell);
    return key ? album[key].data : origin.kind === "sample" ? pictureFor(cell) : undefined;
  };
};

/** How many headings two tables share, from 0 to 1. */
export function likeness(one: Sheet, two: Sheet): number {
  const known = new Set(one.headers.map((heading) => heading.toLowerCase()));
  return two.headers.filter((heading) => known.has(heading.toLowerCase())).length / Math.max(one.headers.length, two.headers.length);
}

type Known = NonNullable<Sheet["days"]>;
/** What a workbook told about its days and numbers has to stay beside the right rows. */
function knownWith(sheet: Sheet, edit: (values: (number | null)[], column: number) => (number | null)[]): Pick<Sheet, "days" | "amounts"> {
  const all = (known: Known): Known => Object.fromEntries(Object.entries(known).map(([column, values]) => [column, edit(values, Number(column))]));
  return { ...(sheet.days ? { days: all(sheet.days) } : {}), ...(sheet.amounts ? { amounts: all(sheet.amounts) } : {}) };
}

export function setCell(project: Project, row: number, column: number, text: string): Project {
  const { sheet } = project;
  if (sheet.rows[row]?.[column] === text) return project;
  const rows = sheet.rows.map((cells, at) => (at === row ? cells.map((cell, place) => (place === column ? text : cell)) : cells));
  // A changed date or number is read again from what was written.
  return { ...project, sheet: { ...sheet, rows, ...knownWith(sheet, (values, own) => (own === column ? values.map((value, at) => (at === row ? null : value)) : values)) } };
}
export const addRow = (project: Project): Project => {
  const { sheet } = project;
  return { ...project, sheet: { ...sheet, rows: [...sheet.rows, sheet.headers.map(() => "")], ...knownWith(sheet, (values) => [...values, null]) } };
};
export function dropRow(project: Project, row: number): Project {
  const { sheet, fresh } = project;
  if (sheet.rows.length < 2) return project;
  const without = <T>(list: readonly T[]) => list.filter((_, at) => at !== row);
  return {
    ...project,
    sheet: { ...sheet, rows: without(sheet.rows), ...knownWith(sheet, without) },
    fresh: fresh.flatMap((one) => (one === row ? [] : [one > row ? one - 1 : one])),
  };
}

/** Puts the next version of the table in the place of this one. Settings and pictures stay. */
export function withVersion(project: Project, sheet: Sheet, comparison: Comparison, origin: Origin, language: string): Project {
  const has = (slots: Settings["slots"], role: "title" | "picture") => slots.some((slot) => slot.role === role);
  let settings = carry(project.settings, comparison, project.sheet, sheet);
  const suggested = suggest(sheet, language);
  const isPrivate = (slots: Settings["slots"], source: number) => slots.some((slot) => slot.source === source && slot.because === "private");
  // A column that was recognised by its cells, but is called "Internal" now, is not for everybody any more.
  const before = suggest(project.sheet, language);
  const closed = comparison.renamed.filter((column) => isPrivate(suggested, column) && !isPrivate(before, comparison.columns[column] ?? -1));
  if (closed.length) settings = { ...settings, slots: settings.slots.map((slot) => (closed.includes(slot.source) && slot.role !== "hidden" ? { ...slot, role: "hidden", because: "private" } : slot)) };
  // The column with the names is gone.
  const named = has(settings.slots, "title") ? undefined : suggested.find(({ role }) => role === "title");
  if (named) settings = { ...settings, slots: place(settings.slots, named.source, "title") };
  const next: Project = { ...project, sheet, settings, origin, fresh: comparison.added };
  // Pictures that were matched by name have no column in the file.
  const lost = has(project.settings.slots, "picture") && !has(settings.slots, "picture");
  return lost && Object.keys(project.album).length ? withPictures(next, project.album).project : next;
}

/** The first layout is the one a visitor starts with, so the gallery comes behind it, at its usual place. */
const withGallery = ([first, ...rest]: readonly View[]): View[] => (first === "gallery" || rest.includes("gallery") ? [first, ...rest] : [first ?? "cards", ...views.filter((view) => view !== first && (view === "gallery" || rest.includes(view)))]);

/**
 * Puts new pictures in and finds out which entries they belong to: by the file
 * names in a column or by what the entries are called. "Grey Heron.png" and
 * "grey-heron.png" are both meant for the entry "Grey Heron".
 */
export function withPictures(project: Project, added: Album): { project: Project; found: number } {
  const next: Project = { ...project, album: joined(project.album, added) };
  const { sheet, settings, album } = next;
  const find = finder(added);
  const own = settings.slots.find(({ role }) => role === "picture");
  const named = own ? sheet.rows.filter((row) => row[own.source] && find(row[own.source])).length : 0;
  if (named) return { project: next, found: named };

  // Two files with one name in two folders: nobody knows which one an entry of that name means.
  const loose = new Map<string, string>();
  for (const key of Object.keys(added)) {
    const name = slug(nameIn(key));
    const other = loose.get(name);
    if (other === undefined) loose.set(name, key);
    else if (folderOf(other) !== folderOf(key)) loose.set(name, "");
  }
  const meant = (cell: string) => (cell && (find(cell) ?? (slug(cell) && loose.get(slug(cell))))) || "";
  const best = sheet.headers
    .map((_, column) => {
      const files = sheet.rows.map((row) => meant(row[column]));
      return { column, files, count: files.filter(Boolean).length };
    })
    .sort((a, b) => b.count - a.count)[0];
  if (!best.count) return { project: next, found: 0 };
  const using = (source: number, slots = settings.slots): Settings => ({
    ...settings,
    slots: place(slots, source, "picture"),
    views: withGallery(settings.views),
  });
  // A column of file names was there all along.
  if (sheet.rows.some((row, at) => best.files[at] && pictureName.test(row[best.column]))) return { project: { ...next, settings: using(best.column) }, found: best.count };
  // Names and numbers keep their job. The files go where no picture was found so far, or into a column of their own.
  if (own) {
    const known = finder(album);
    const open = (cell: string) => !cell || (!Object.hasOwn(album, cell) && !known(cell) && !webAddress.test(cell));
    const rows = sheet.rows.map((row, at) => (best.files[at] && open(row[own.source]) ? row.map((cell, column) => (column === own.source ? best.files[at] : cell)) : row));
    return { project: { ...next, sheet: { ...sheet, rows } }, found: rows.filter((row, at) => row !== sheet.rows[at]).length };
  }
  const taken = headingsOf(sheet).map((heading) => heading.toLowerCase());
  let heading = t("Picture");
  for (let copy = 2; taken.includes(heading.toLowerCase()); copy += 1) heading = `${t("Picture")} (${copy})`;
  const source = sheet.headers.length;
  return {
    project: {
      ...next,
      sheet: { ...sheet, headers: [...sheet.headers, heading], rows: sheet.rows.map((row, at) => [...row, best.files[at]]) },
      settings: using(source, [...settings.slots, { source, role: "hidden", card: true }]),
    },
    found: best.count,
  };
}

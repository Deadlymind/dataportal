// What is being worked on: the table, its settings and its pictures. Every
// change gives a new project, so undo only has to remember the old ones.
import { slug } from "@/portal/build";
import { defaults, place } from "@/portal/detect";
import type { Opened } from "@/portal/open.shared";
import { type Album, finder, type PictureSize } from "@/portal/pictures";
import { headingsOf } from "@/portal/table";
import type { Settings, Sheet } from "@/portal/types";
import { museum, pictureFor } from "@/sample/museum";
import { sampleSettings, sampleTitle } from "@/sample/settings";

export type Origin = { kind: "sample" | "file" | "paste"; name: string; worksheet?: string; worksheets: string[] };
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

export function openedProject({ sheet, worksheet, worksheets }: Opened, name: string, title: string, language: string, kind: Origin["kind"] = "file"): Project {
  return {
    sheet,
    settings: defaults(sheet, title, language),
    origin: { kind, name, worksheets, ...(worksheet ? { worksheet } : {}) },
    album: {},
    pictureSize: "medium",
    fresh: [],
  };
}

export const pictureOf = ({ album, origin }: Project): ((cell: string) => string | undefined) => {
  const find = finder(album);
  return (cell) => album[cell]?.data ?? find(cell) ?? (origin.kind === "sample" ? pictureFor(cell) : undefined);
};

/** How many headings two tables share, from 0 to 1. */
export function likeness(one: Sheet, two: Sheet): number {
  const known = new Set(one.headers.map((heading) => heading.toLowerCase()));
  return two.headers.filter((heading) => known.has(heading.toLowerCase())).length / Math.max(one.headers.length, two.headers.length);
}

export function setCell(project: Project, row: number, column: number, text: string): Project {
  const { sheet } = project;
  if (sheet.rows[row]?.[column] === text) return project;
  const rows = sheet.rows.map((cells, at) => (at === row ? cells.map((cell, place) => (place === column ? text : cell)) : cells));
  const days = sheet.days?.[column];
  // A changed date is read again from what was written.
  return { ...project, sheet: { ...sheet, rows, ...(days ? { days: { ...sheet.days, [column]: days.map((day, at) => (at === row ? null : day)) } } : {}) } };
}
export const addRow = (project: Project): Project => {
  const { sheet } = project;
  return { ...project, sheet: { ...sheet, rows: [...sheet.rows, sheet.headers.map(() => "")], ...(sheet.days ? { days: Object.fromEntries(Object.entries(sheet.days).map(([column, days]) => [column, [...days, null]])) } : {}) } };
};
export function dropRow(project: Project, row: number): Project {
  const { sheet, fresh } = project;
  if (sheet.rows.length < 2) return project;
  const without = <T>(list: readonly T[]) => list.filter((_, at) => at !== row);
  return {
    ...project,
    sheet: { ...sheet, rows: without(sheet.rows), ...(sheet.days ? { days: Object.fromEntries(Object.entries(sheet.days).map(([column, days]) => [column, without(days)])) } : {}) },
    fresh: fresh.flatMap((one) => (one === row ? [] : [one > row ? one - 1 : one])),
  };
}

/**
 * Puts new pictures in. When no column names them yet, looks for one that
 * does; failing that, matches the files with the names of the entries.
 */
export function withPictures(project: Project, added: Album): { project: Project; found: number } {
  const next: Project = { ...project, album: { ...project.album, ...added } };
  const { sheet, settings } = next;
  const find = finder(added);
  const hits = (column: number) => sheet.rows.filter((row) => row[column] && find(row[column])).length;
  const own = settings.slots.find(({ role }) => role === "picture");
  if (own && hits(own.source)) return { project: next, found: hits(own.source) };
  const best = sheet.headers.map((_, column) => ({ column, count: hits(column) })).sort((a, b) => b.count - a.count)[0];
  if (best.count) return { project: { ...next, settings: withGallery({ ...settings, slots: place(settings.slots, best.column, "picture") }) }, found: best.count };

  const title = settings.slots.find(({ role }) => role === "title");
  if (!title) return { project: next, found: 0 };
  const names = new Map(Object.keys(added).map((key) => [slug(key.replace(/\.\w+$/, "")), key]));
  const cells = sheet.rows.map((row) => names.get(slug(row[title.source])) ?? "");
  const found = cells.filter(Boolean).length;
  if (!found) return { project: next, found: 0 };
  let heading = "Picture";
  for (let copy = 2; headingsOf(sheet).some((name) => name.toLowerCase() === heading.toLowerCase()); copy += 1) heading = `Picture (${copy})`;
  const source = sheet.headers.length;
  return {
    project: {
      ...next,
      sheet: { ...sheet, headers: [...sheet.headers, heading], rows: sheet.rows.map((row, at) => [...row, cells[at]]) },
      settings: withGallery({ ...settings, slots: place([...settings.slots, { source, role: "hidden", card: true }], source, "picture") }),
    },
    found,
  };
}
const withGallery = (settings: Settings): Settings => (settings.views.includes("gallery") ? settings : { ...settings, views: [...settings.views, "gallery"] });

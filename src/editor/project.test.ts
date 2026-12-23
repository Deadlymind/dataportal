import { expect, it } from "vitest";
import type { Album } from "../portal/pictures";
import { compare } from "../portal/compare";
import { parseText } from "../portal/read";
import { addRow, dropRow, isUntouched, openedProject, pictureOf, sampleProject, setCell, withPictures, withVersion } from "./project";

const boats = () => openedProject({ sheet: parseText("Boat,Type,Sail no\nGrey Heron,Ketch,K-1\nTwo Brothers,Lugger,K-2\nLittle Auk,Ketch,K-3"), worksheets: [] }, "boats.csv", "Boats", "en");
const files = (...names: string[]): Album => Object.fromEntries(names.map((name) => [name, { name, data: `data:${name}`, width: 1, height: 1 }]));
const roleOf = (project: ReturnType<typeof boats>, heading: string) => project.settings.slots.find(({ source }) => source === project.sheet.headers.indexOf(heading))?.role;

it("matches pictures with the names of the entries and leaves the names alone", () => {
  const { project, found } = withPictures(boats(), files("grey heron.png", "two-brothers.jpg"));
  expect(found).toBe(2);
  expect(project.sheet.headers).toEqual(["Boat", "Type", "Sail no", "Picture"]);
  expect(project.sheet.rows.map((row) => row[3])).toEqual(["grey heron.png", "two-brothers.jpg", ""]);
  expect([roleOf(project, "Boat"), roleOf(project, "Picture")]).toEqual(["title", "picture"]);
  expect(project.settings.views).toContain("gallery");
  expect(pictureOf(project)("two-brothers.jpg")).toBe("data:two-brothers.jpg");

  // The rest of the pictures can come later.
  const later = withPictures(project, files("little auk.webp"));
  expect(later.found).toBe(1);
  expect(later.project.sheet.headers).toHaveLength(4);
  expect(later.project.sheet.rows.map((row) => row[3])).toEqual(["grey heron.png", "two-brothers.jpg", "little auk.webp"]);
});

it("matches pictures with any column that fits", () => {
  const { project, found } = withPictures(boats(), files("k-1.jpg", "k-2.jpg", "k-3.jpg", "little auk.jpg"));
  expect(found).toBe(3);
  expect(project.sheet.rows.map((row) => row[3])).toEqual(["k-1.jpg", "k-2.jpg", "k-3.jpg"]);
  expect(roleOf(project, "Sail no")).not.toBe("picture");
  expect(withPictures(boats(), files("holiday.jpg")).found).toBe(0);
});

it("uses the file names of a column that was there all along", () => {
  const sheet = parseText("Boat,File\nGrey Heron,photos/one.jpg\nTwo Brothers,photos/two.jpg\nLittle Auk,");
  const { project, found } = withPictures(openedProject({ sheet, worksheets: [] }, "boats.csv", "Boats", "en"), files("one.jpg", "two.jpg"));
  expect(found).toBe(2);
  expect(project.sheet).toBe(sheet);
  expect(roleOf(project, "File")).toBe("picture");
});

it("keeps the pictures and the names when the next version comes in", () => {
  const { project } = withPictures(boats(), files("grey heron.png", "two-brothers.jpg"));
  const read = (text: string) => {
    const sheet = parseText(text);
    return withVersion(project, sheet, compare(project.sheet, sheet, 0), { ...project.origin, name: "june.csv" }, "en");
  };
  const next = read("Boat,Type,Sail no\nPelican,Ketch,K-4\nTwo Brothers,Lugger,K-2");
  expect(next.sheet.rows.map((row) => row[3])).toEqual(["", "two-brothers.jpg"]);
  expect([roleOf(next, "Picture"), roleOf(next, "Boat")]).toEqual(["picture", "title"]);
  expect(next.fresh).toEqual([0]);
  // Another heading for the names: they still are the names.
  expect(roleOf(read("Name,Type,Sail no\nPelican,Ketch,K-4\nTwo Brothers,Lugger,K-2"), "Name")).toBe("title");
});

it("does not show a column that was public when its new heading says it is private", () => {
  const before = openedProject({ sheet: parseText("Boat,Note\nGrey Heron,Never late\nTwo Brothers,Three owners\nLittle Auk,Rows well"), worksheets: [] }, "boats.csv", "Boats", "en");
  const sheet = parseText("Boat,Internal note\nGrey Heron,Never late\nTwo Brothers,Three owners\nLittle Auk,Rows well");
  expect(roleOf(before, "Note")).toBe("text");
  const next = withVersion(before, sheet, compare(before.sheet, sheet, 0), before.origin, "en");
  expect(next.settings.slots.find(({ source }) => source === 1)).toMatchObject({ role: "hidden", because: "private" });
});

it("gives the entries of two folders with equal file names their own pictures", () => {
  const sheet = parseText("Boat,File\nGrey Heron,red/1.jpg\nTwo Brothers,blue/1.jpg");
  const { project, found } = withPictures(openedProject({ sheet, worksheets: [] }, "boats.csv", "Boats", "en"), files("photos/red/1.jpg", "photos/blue/1.jpg"));
  expect(found).toBe(2);
  expect(sheet.rows.map((row) => pictureOf(project)(row[1]))).toEqual(["data:photos/red/1.jpg", "data:photos/blue/1.jpg"]);
  // An entry called "One" could mean either of two files with that name.
  const boatsOne = openedProject({ sheet: parseText("Boat,Type\nOne,Ketch\nTwo,Ketch"), worksheets: [] }, "boats.csv", "Boats", "en");
  const loose = withPictures(boatsOne, files("photos/red/one.jpg", "photos/blue/one.jpg", "photos/blue/two.jpg"));
  expect(loose.found).toBe(1);
  // The gallery comes behind the layout visitors start with, at its usual place.
  expect(withPictures({ ...boatsOne, settings: { ...boatsOne.settings, views: ["cards", "table", "timeline"] } }, files("one.jpg")).project.settings.views).toEqual(["cards", "table", "gallery", "timeline"]);
});

it("knows the sample as it was, also after it was stored", () => {
  const sample = sampleProject();
  expect(isUntouched(structuredClone(sample))).toBe(true);
  expect(isUntouched(setCell(sample, 0, 0, "Somebody"))).toBe(false);
  expect(isUntouched({ ...sample, settings: { ...sample.settings, look: "ledger" } })).toBe(false);
  expect(isUntouched({ ...sample, album: files("one.jpg") })).toBe(false);
  expect(isUntouched(boats())).toBe(false);
});

it("changes, adds and removes rows without touching the table before", () => {
  const before = { ...boats(), fresh: [2] };
  const changed = setCell(before, 0, 1, "Yawl");
  expect(changed.sheet.rows[0]).toEqual(["Grey Heron", "Yawl", "K-1"]);
  expect(before.sheet.rows[0][1]).toBe("Ketch");
  expect(setCell(before, 0, 1, "Ketch")).toBe(before);
  const shorter = dropRow(before, 0);
  expect(shorter.sheet.rows).toHaveLength(2);
  expect(shorter.fresh).toEqual([1]);
  expect(addRow(before).sheet.rows.at(-1)).toEqual(["", "", ""]);
  // What a workbook told about its numbers and days stays with its rows.
  const known = { ...before, sheet: { ...before.sheet, days: { 1: [1, 2, 3] }, amounts: { 2: [10, 20, 30] } } };
  expect(dropRow(known, 1).sheet).toMatchObject({ days: { 1: [1, 3] }, amounts: { 2: [10, 30] } });
  expect(addRow(known).sheet).toMatchObject({ days: { 1: [1, 2, 3, null] }, amounts: { 2: [10, 20, 30, null] } });
  expect(setCell(known, 0, 2, "K-9").sheet).toMatchObject({ days: { 1: [1, 2, 3] }, amounts: { 2: [null, 20, 30] } });
});

import { expect, it } from "vitest";
import { createPortal } from "./core";
import type { PortalColumn, PortalData } from "./types";

const column = (name: string, role: PortalColumn["role"], more: Partial<PortalColumn> = {}): PortalColumn => ({ name, key: name.toLowerCase(), role, card: true, ...more });
const data: PortalData = {
  id: "test",
  lang: "en",
  rtl: false,
  columns: [column("Name", "title"), column("Kind", "category"), column("Colour", "category", { split: "," }), column("Year", "number", { values: [1931, 1958, null, 1987, 1958], plain: true })],
  rows: [
    ["Café Umbrella", "Stick", "Red, White", "1931"],
    ["Straße", "Stick", "Blue", "1958"],
    ["Undated", "Folding", "red", ""],
    ["Zebra 10", "Folding", "White", "1987"],
    ["Zebra 9", "Paper", "", "1958"],
  ],
  slugs: ["cafe-umbrella", "strasse", "undated", "zebra-10", "zebra-9"],
  pictures: [],
};
const portal = createPortal(data);
const find = (address: string) => portal.survey(portal.parse(address)).rows;

it("finds every word anywhere, whatever the accents", () => {
  expect(find("#q=cafe")).toEqual([0]);
  expect(find("#q=STRASSE")).toEqual([1]);
  expect(find("#q=stick+blue")).toEqual([1]);
  expect(find('#q="zebra 9"')).toEqual([4]);
  expect(find("#q=nothing")).toEqual([]);
});

it("marks what was found in the original letters", () => {
  expect(portal.find("Café Straße", portal.wordsOf("cafe strasse"))).toEqual([
    [0, 4],
    [5, 11],
  ]);
  expect(portal.find("aaa", ["aa", "a"])).toEqual([[0, 3]]);
  const turkish = createPortal({ ...data, lang: "tr" });
  expect(turkish.find("İstanbul ışık", turkish.wordsOf("istanbul isik"))).toEqual([
    [0, 8],
    [9, 13],
  ]);
});

it("joins values of one filter with or, and filters with and", () => {
  expect(find("#kind=Stick&kind=Paper")).toEqual([0, 1, 4]);
  expect(find("#kind=Stick&kind=Paper&year=1958..")).toEqual([1, 4]);
  // Cells with several values count for each of them, and spelling does not split a value.
  expect(find("#colour=Red")).toEqual([0, 2]);
  expect(portal.facets[1].values).toEqual([
    { text: "Red", total: 2 },
    { text: "White", total: 2 },
    { text: "Blue", total: 1 },
  ]);
});

it("counts what each value would show, given the other filters", () => {
  const { counts, bins } = portal.survey(portal.parse("#kind=Stick&year=1900..1960"));
  // Kind ignores its own choice, colour does not.
  expect(counts.kind).toEqual([2, 0, 1]);
  expect(counts.colour).toEqual([1, 1, 1]);
  expect(bins.year.reduce((sum, count) => sum + count)).toBe(2);
});

it("sorts numbers as numbers and puts empty cells last, both ways", () => {
  expect(find("#sort=year")).toEqual([0, 1, 4, 3, 2]);
  expect(find("#sort=-year")).toEqual([3, 1, 4, 0, 2]);
  expect(find("#sort=name").slice(-2)).toEqual([4, 3]);
  expect(find("#sort=colour").at(-1)).toBe(4);
});

it("writes everything into the address and reads it back", () => {
  const address = '#q=red+"a b"&kind=Stick&kind=Folding&year=1931..1960&sort=-year&view=gallery&page=2&entry=zebra-9';
  const query = portal.parse(address);
  expect(query).toMatchObject({ words: 'red "a b"', picks: { kind: ["Stick", "Folding"] }, sort: "-year", view: "gallery", page: 2, entry: 4, list: null });
  // The lower limit is the very end of the range, so it is none.
  expect(query.ranges.year).toEqual([null, 1960]);
  expect(portal.parse(portal.address(query))).toEqual(query);
  expect(portal.address(portal.blank())).toBe("");
  expect(portal.address({ ...portal.blank(), list: [0, 3] })).toBe("#list=cafe-umbrella,zebra-10");
});

it("ignores what is not in the table", () => {
  expect(portal.parse("#kind=Rocket&year=a..b&sort=price&view=map&page=-4&entry=none&list=undated,none&x=1")).toEqual({ ...portal.blank(), list: [2] });
  expect(portal.parse("#kind=sTiCk").picks).toEqual({ kind: ["Stick"] });
});

it("keeps a range in order", () => {
  expect(portal.limit(portal.blank(), "year", 1980, 1940).ranges).toEqual({ year: [1940, 1980] });
  expect(portal.limit(portal.blank(), "year", 1900, 2100).ranges).toEqual({});
});

it("groups entries along the time", () => {
  expect(portal.periods(portal.ordered("year")).map(({ name, rows }) => [name, rows.length])).toEqual([
    ["1931", 1],
    ["1958", 2],
    ["1987", 1],
    ["", 1],
  ]);
});

it("shows everything when an address makes no sense", () => {
  for (const address of ["#", "#entry=nobody", "#page=-4", "#page=1e9", "#view=nonsense", "#sort=nonsense", "#sort=-", "#year=abc..def", "#year=..", "#year=1e400..", "#kind=nothing", "#constructor=x&__proto__=y", '#q="'])
    expect(find(address), address).toHaveLength(5);
  // Half of a sign is not a sign, and nothing contains it.
  expect(find("#q=%E0%A4%A")).toEqual([]);
  expect(portal.parse("#list=zebra-9,nobody,zebra-9,cafe-umbrella").list).toEqual([4, 0]);
});

it("works from its source text alone, as it has to in the finished file", () => {
  const alone = new Function(`return (${createPortal.toString()})`)() as typeof createPortal;
  expect(alone(data).survey(portal.parse("#q=zebra")).rows).toEqual([3, 4]);
});

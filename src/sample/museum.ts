// The table everyone starts with: the Museum of Lost Umbrellas. Sixty rows and
// ten columns, all made up. The texts are looked up in the dictionary, so the
// collection reads in the visitor's own language and can be searched in it.
import { t } from "../i18n";
import type { Sheet } from "../portal/types";
import { type Art, asAddress, type Damage, type Kind, type Pattern, umbrella } from "./umbrella";

const types: Record<Kind, string> = {
  stick: "Stick umbrella",
  folding: "Folding",
  parasol: "Parasol",
  storm: "Storm umbrella",
  child: "Children’s",
  cane: "Walking stick",
  dome: "Clear dome",
  paper: "Paper",
};
const states: Record<Damage, string> = { whole: "Whole", rib: "One rib short", inside: "Inside out", holes: "Holes" };

/** Where it was found, and who handed it in. The second one is nobody else's business. */
const places = {
  tram: ["Tram 9", "Casimir Pell"],
  bus: ["Night bus", "Ida Nox"],
  opera: ["Opera cloakroom", "Usher Bray"],
  bakery: ["Bakery queue", "Marta Loom"],
  ferry: ["Ferry", "Captain Ebb"],
  library: ["Reading room", "Miss Quill"],
  dentist: ["Dentist", "Nurse Feather"],
  lighthouse: ["Lighthouse", "Keeper Wick"],
} as const;
type Place = keyof typeof places;

const inks = {
  Black: "#23292c",
  Red: "#c23127",
  Blue: "#2b5788",
  Green: "#2f6b4c",
  Yellow: "#edbd33",
  White: "#f7f6f0",
  Ivory: "#f0e4c9",
  Grey: "#7d898e",
  Brown: "#87552f",
  Orange: "#dc7a26",
  Pink: "#e08a99",
  Violet: "#6a4a86",
  Teal: "#2b8f8f",
  Transparent: "#ffffff",
  Gold: "#cf9a22",
} as const;
type Ink = keyof typeof inks;

const grounds = ["#dbe7e8", "#efe2c6", "#e8d8cd", "#dbe5d3", "#efdcc9", "#cfdedb", "#e3e0ec", "#e9e6d3"];

type Entry = readonly [name: string, kind: Kind, place: Place, year: number, length: number, damage: Damage, inks: readonly [Ink, Ink?], note: string, pattern?: Pattern, shade?: string];

// biome-ignore format: a table reads best as a table
const entries: readonly Entry[] = [
  ["The Silver Gentleman", "stick", "opera", 1931, 92, "whole", ["Grey"], "Left in the second act. Never asked how it ended."],
  ["Tuesday’s Thunder", "stick", "tram", 1958, 90, "rib", ["Blue"], "Opens only on Tuesdays, or when it feels like it.", "plain", "#28406e"],
  ["The Long Apology", "stick", "bakery", 1987, 94, "whole", ["Black"], "Waited outside for an hour. The bread was worth it."],
  ["Old Bottle Green", "stick", "library", 1924, 91, "whole", ["Green"], "Fell asleep in the poetry section and stayed."],
  ["Second Best", "stick", "dentist", 1996, 88, "whole", ["Violet"], "Its owner took a better one by mistake.", "plain", "#7b3350"],
  ["The Punctual One", "stick", "tram", 1962, 90, "whole", ["Black", "Gold"], "Handed in at 8:14, missed at 8:15.", "edge"],
  ["Cloud Twelve", "stick", "ferry", 1979, 93, "rib", ["Blue", "White"], "Three clouds higher than advertised.", "band", "#6fa9cc"],
  ["The Red Exit", "stick", "opera", 1969, 92, "whole", ["Red"], "Left in a hurry, to loud applause."],
  ["Grandfather’s Excuse", "stick", "bus", 1949, 95, "holes", ["Brown"], "“It was not raining inside,” he said for forty years."],
  ["Mustard Weather", "stick", "bakery", 1974, 89, "whole", ["Yellow"], "Matches the sofa it was bought for.", "plain", "#cfa02a"],
  ["The Quiet Drizzle", "stick", "lighthouse", 1955, 91, "inside", ["Grey"], "Met the north wind once. The north wind won.", "plain", "#566d78"],
  ["Plum Job", "stick", "library", 2003, 88, "whole", ["Violet"], "Brought back two books and forgot itself."],
  ["Pocket Storm", "folding", "bus", 1999, 24, "inside", ["Blue"], "Small umbrella, large opinions.", "plain", "#26396a"],
  ["The Commuter", "folding", "tram", 2008, 25, "whole", ["Black"], "One of many. It would like you to look twice."],
  ["Emergency Dots", "folding", "dentist", 2012, 26, "whole", ["Red", "White"], "Brave face, weak hinge.", "dots"],
  ["Nearly Waterproof", "folding", "ferry", 2016, 25, "holes", ["Green"], "It says so on the label, in very small print.", "plain", "#6f7d3a"],
  ["The Understudy", "folding", "opera", 2001, 27, "whole", ["Violet"], "Never went on. It stayed dry every night."],
  ["Loose Change", "folding", "bakery", 1994, 24, "rib", ["Orange"], "Bought with small coins. Broke in small steps.", "plain", "#b5652c"],
  ["The Stowaway", "folding", "ferry", 1991, 26, "whole", ["Teal"], "Crossed nine times before anyone noticed."],
  ["Interview Blue", "folding", "tram", 2019, 25, "whole", ["Blue"], "Got the job. Forgot the umbrella."],
  ["The Argument", "folding", "bus", 2005, 24, "inside", ["Orange"], "It began with directions."],
  ["Kiosk Special", "folding", "tram", 2022, 23, "rib", ["Green", "Yellow"], "Lasted exactly one shower.", "panels", "#86ab35"],
  ["The Bookmark", "folding", "library", 2010, 24, "whole", ["Pink"], "Found between two pages of a very large atlas."],
  ["Second Opinion", "folding", "dentist", 2017, 25, "whole", ["Teal", "White"], "Left right after the first.", "edge", "#69b4a6"],
  ["Night Shift", "folding", "bus", 2014, 26, "holes", ["Black", "Violet"], "Has seen every stop at three in the morning.", "edge", "#3a3f4c"],
  ["The Keeper’s Spare", "folding", "lighthouse", 1988, 28, "whole", ["Yellow", "Blue"], "For days when the light is not enough.", "band"],
  ["Aunt Odile’s Shade", "parasol", "opera", 1902, 78, "whole", ["Ivory", "Brown"], "Too fine for rain, and said so."],
  ["The Sunday Row", "parasol", "ferry", 1911, 80, "rib", ["Pink", "White"], "A boat, a picnic, an argument, a swim.", "panels"],
  ["Fringe Benefits", "parasol", "opera", 1927, 76, "whole", ["Orange", "Ivory"], "Danced more than its owner.", "edge", "#e8a46c"],
  ["Lemon Promenade", "parasol", "lighthouse", 1934, 79, "whole", ["Yellow", "White"], "Came for the sun. There was fog.", "panels", "#f2d65a"],
  ["The First Exhibit", "parasol", "library", 1893, 74, "holes", ["Ivory", "Black"], "Nobody came back for it. That is how the museum began.", "edge"],
  ["Paid in Daisies", "parasol", "bakery", 1919, 77, "whole", ["White", "Yellow"], "Swapped for a cake, by the look of it.", "daisies", "#bcd6df"],
  ["High Noon", "parasol", "ferry", 1948, 82, "whole", ["Red", "Ivory"], "Shade for two, if they like each other.", "band", "#d14f3d"],
  ["Captain Sideways", "storm", "ferry", 1983, 108, "inside", ["Blue", "White"], "Built for a force eight. It was a nine.", "panels", "#29406f"],
  ["The Marquee", "storm", "lighthouse", 1990, 112, "whole", ["Red", "White"], "Seats six.", "panels"],
  ["Two Villages Over", "storm", "lighthouse", 1976, 106, "inside", ["Grey", "Yellow"], "Lost here, found two villages downwind.", "panels"],
  ["The Wedding Guest", "storm", "bus", 2007, 104, "whole", ["White", "Grey"], "Lasted longer than the marriage."],
  ["The Stand-In", "storm", "dentist", 1998, 102, "rib", ["Green", "White"], "Kept a seat for somebody who never came.", "panels"],
  ["The Windbreak", "storm", "bakery", 2011, 110, "whole", ["Orange", "Blue"], "Kept the whole queue dry and never said a word.", "panels"],
  ["Row Eleven", "storm", "tram", 2004, 105, "holes", ["Black", "Red"], "Saw every home match. Lost most of them.", "panels"],
  ["Frog Captain", "child", "dentist", 2006, 58, "whole", ["Green", "Yellow"], "Left on purpose, as a present for the dentist.", "frog", "#68a13c"],
  ["Professor Duck", "child", "library", 2013, 56, "whole", ["Yellow", "Orange"], "Avoids puddles on principle.", "duck"],
  ["Small Dragon", "child", "tram", 2018, 60, "rib", ["Red", "Yellow"], "Breathes rain.", "dragon"],
  ["The Ladybird", "child", "bakery", 2002, 55, "holes", ["Red", "Black"], "Gave one dot away for a biscuit.", "ladybird"],
  ["Goodnight Whale", "child", "ferry", 2021, 57, "whole", ["Blue", "White"], "Somebody still phones about it, every evening at seven.", "whale", "#2f7ba3"],
  ["Nine Lives", "child", "bus", 1997, 54, "whole", ["Grey", "Pink"], "Seven used so far.", "cat"],
  ["The Fox at the Door", "cane", "lighthouse", 1908, 96, "whole", ["Brown", "Orange"], "Carved by hand, with one ear short.", "fox"],
  ["Colonel Drip", "cane", "opera", 1915, 97, "rib", ["Green", "Brown"], "Leaks only in uniform.", "plain", "#767241"],
  ["The Botanist", "cane", "library", 1936, 95, "whole", ["Green", "Brown"], "There is still a pressed leaf inside.", "leaf", "#4b6b33"],
  ["Silent Partner", "cane", "tram", 1947, 96, "whole", ["Black", "Brown"], "Held the door for years."],
  ["The Mountain Cure", "cane", "ferry", 1953, 98, "holes", ["Grey", "Brown"], "Got as far as the harbour café.", "plain", "#66767c"],
  ["Fishbowl", "dome", "bus", 1985, 84, "whole", ["Transparent", "Blue"], "Everyone waved. Nobody stopped."],
  ["The Weather Report", "dome", "tram", 2009, 83, "rib", ["Transparent", "Teal"], "You can see it coming."],
  ["Television Rain", "dome", "opera", 1972, 82, "whole", ["Transparent", "White"], "On screen once, behind a mayor."],
  ["Invisible Friend", "dome", "dentist", 2015, 80, "holes", ["Transparent", "Pink"], "It took the museum four years to find it."],
  ["Bell Jar", "dome", "library", 2020, 85, "whole", ["Transparent", "Yellow"], "Quiet inside."],
  ["Paper Promise", "paper", "opera", 1966, 62, "holes", ["Red", "Ivory"], "Handsome until it rained."],
  ["The Cocktail Giant", "paper", "ferry", 1993, 60, "whole", ["Teal", "Ivory"], "Somewhere there is a very large glass."],
  ["Crane at Rest", "paper", "library", 1959, 64, "whole", ["Ivory", "Blue"], "Painted by hand, lost on foot.", "crane"],
  ["Festival Morning", "paper", "bakery", 1981, 61, "rib", ["Gold", "Brown"], "Still smells of doughnuts.", "plain", "#dba62a"],
];

/** The three that came in since, for trying out a new version of the table. */
// biome-ignore format: a table reads best as a table
const arrivals: readonly Entry[] = [
  ["Fresh from the Rain", "folding", "bus", 2026, 24, "whole", ["Black", "Teal"], "Still dripping. Please do not open it in here.", "edge"],
  ["Borrowed Sun", "parasol", "ferry", 1938, 79, "whole", ["Yellow", "Orange"], "A note inside says: back by Friday.", "panels"],
  ["Storm in a Teacup", "child", "bakery", 2025, 52, "inside", ["Blue", "White"], "Small, furious, blue.", "plain", "#4f8fb8"],
];

const all = [...entries, ...arrivals];
/** The table is not sorted by kind: every kind is spread over all of it, as things came in. */
const dealt: readonly Entry[] = entries
  .map((entry, index) => {
    const kin = entries.filter(([, kind]) => kind === entry[1]);
    return { entry, index, place: (kin.indexOf(entry) + 0.5) / kin.length };
  })
  .sort((a, b) => a.place - b.place || a.index - b.index)
  .map(({ entry }) => entry);
/** The row of an entry, by its English name. */
export const rowNamed = (name: string): number => dealt.findIndex((entry) => entry[0] === name);

const artOf = ([name, kind, , , , damage, [first, second = "White"], , pattern = "plain", shade]: Entry, index: number): Art => ({
  kind,
  damage,
  pattern,
  a: name === "Paid in Daisies" ? inks.White : (shade ?? inks[first]),
  b: name === "Paid in Daisies" ? "#e7b3bd" : inks[second],
  ground: name === "Paid in Daisies" ? "#a9c9bd" : kind === "dome" ? ["#e6c4ae", "#c9d9b9", "#8fb0b5", "#a9cdc6", "#d9cbe2"][index % 5] : first === "White" ? "#a8c3c7" : grounds[(index * 5 + name.length) % grounds.length],
  lean: [7, -9, 12, -5, 3, -13, 10, -7][(index * 3 + name.length) % 8],
});
const fileOf = (name: string) =>
  `${name
    .toLowerCase()
    .replace(/[^a-z]+/g, "-")
    .replace(/^-|-$/g, "")}.svg`;

const rowOf = (entry: Entry): string[] => {
  const [name, kind, place, year, length, damage, colours, note] = entry;
  return [t(name), t(types[kind]), t(places[place][0]), String(year), `${length} cm`, t(states[damage]), colours.flatMap((ink) => (ink ? [t(ink)] : [])).join(", "), t(note), fileOf(name), places[place][1]];
};

/** Column numbers of the sample table. */
export const at = { name: 0, type: 1, found: 2, year: 3, length: 4, state: 5, colour: 6, note: 7, picture: 8, finder: 9 } as const;

const headings = (): string[] => [t("Name"), t("Kind"), t("Found at"), t("Year"), t("Length"), t("Condition"), t("Colour"), t("Note"), t("Picture"), t("Handed in by")];

/** The table in the language of the moment. */
export const museum = (): Sheet => ({ headers: headings(), rows: dealt.map(rowOf) });

/** Next month's version: three new, two changed, one gone because its owner came back. */
export function nextMuseum(): Sheet {
  const rows = museum().rows.filter((_, index) => dealt[index][0] !== "Second Best");
  const change = (name: string, column: number, value: string) => {
    const row = rows.find((one) => one[at.name] === t(name));
    if (row) row[column] = value;
  };
  change("The Quiet Drizzle", at.state, t("Whole"));
  change("The Quiet Drizzle", at.note, t("Mended in spring. Still cross."));
  change("Row Eleven", at.state, t("Whole"));
  return { headers: headings(), rows: [...rows, ...arrivals.map(rowOf)] };
}

const arts = new Map<string, Art>(all.map((entry, index) => [fileOf(entry[0]), artOf(entry, index)]));
/** The drawing that belongs to a file name in the picture column. */
export const artFor = (file: string): Art | undefined => arts.get(file);

const drawn = new Map<string, string>();
const keep = (key: string, make: () => string) => {
  const known = drawn.get(key) ?? make();
  drawn.set(key, known);
  return known;
};
/** The picture as an address, with its coloured paper. */
export function pictureFor(file: string): string | undefined {
  const art = arts.get(file);
  return art && keep(file, () => asAddress(umbrella(art)));
}
/** The umbrella alone, for small places. */
export function thumbFor(file: string): string | undefined {
  const art = arts.get(file);
  return art && keep(`small ${file}`, () => asAddress(umbrella(art, false)));
}
/** Every picture of the collection by file name, as if a folder had been dropped. */
export const pictures = (): Record<string, string> => Object.fromEntries([...arts.keys()].map((file) => [file, pictureFor(file) ?? ""]));

/** What a translator needs to see: every text of the collection. */
export const sampleTexts = (): string[] => [...new Set([...Object.values(types), ...Object.values(states), ...Object.values(places).map(([place]) => place), ...Object.keys(inks), ...all.flatMap((entry) => [entry[0], entry[7]]), "Mended in spring. Still cross."])];

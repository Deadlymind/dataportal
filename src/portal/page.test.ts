import { afterEach, expect, it } from "vitest";
import { setDictionary } from "../i18n";
import { museum, pictureFor } from "../sample/museum";
import { sampleSettings } from "../sample/settings";
import { buildPage, type Source } from "./build";
import { contrast, readable } from "./colour";
import { carry, compare } from "./compare";
import { createPortal } from "./core";
import { defaults, place, suggest } from "./detect";
import { finish } from "./generate";
import { pageLabels } from "./labels";
import { parseText } from "./read";
import { createViews } from "./views";

afterEach(() => setDictionary("en", {}));
const pageOf = (source: Omit<Source, "picture"> & Partial<Source>) => buildPage({ picture: () => undefined, ...source }, "en", false, pageLabels());

it("suggests a job for every column", () => {
  const sheet = parseText("SKU;Product;Kind;Price;Added;Photo;Contact;Notes\n001;Teapot;Kitchen;€12.50;2024-03-01;pot.jpg;ann@example.com;A pot for two people who like their tea strong and their afternoons long and quiet.\n002;Lamp;Light;€40;2024-04-01;lamp.jpg;bo@example.com;Bends towards the reader and away from the wall, as a lamp on a desk should always do.\n003;Mug;Kitchen;€7;2024-05-01;mug.jpg;cy@example.com;Holds a little more than you think and keeps it warm for longer than you would expect.\n004;Torch;Light;€15;2024-06-01;torch.jpg;di@example.com;For the cupboard under the stairs, where the good biscuits are kept from the children.");
  const roles = suggest(sheet, "en").map(({ role, because }) => because ?? role);
  expect(roles).toEqual(["text", "title", "category", "range", "range", "picture", "private", "text"]);
  expect(defaults(sheet, "Shop", "en").views).toEqual(["cards", "table", "gallery", "timeline"]);
});

it("moves columns between roles and never has two titles", () => {
  const sheet = parseText("Name,Kind,Year\nA,x,1990\nB,x,1991");
  const slots = suggest(sheet, "en");
  const next = place(slots, 1, "title");
  expect(next.filter(({ role }) => role === "title")).toHaveLength(1);
  expect(next.find(({ source }) => source === 0)?.role).toBe("text");
  expect(place(slots, 2, "range", 0).map(({ source }) => source)).toEqual([2, 0, 1]);
  expect(place(slots, 1, slots[1].role, 1)).toEqual(slots);
});

it("leaves hidden columns and unpublished rows out of everything", async () => {
  const sheet = parseText("Item|ReleaseCode|Kind\nPublic|allow123|A\nDraft134|deny456|A\nOther|allow123|B");
  const settings = { ...defaults(sheet, "Things", "en"), publish: { column: 1, values: ["allow123"] } };
  settings.slots = place(settings.slots, 1, "hidden");
  const page = pageOf({ sheet, settings });
  expect(page.data.rows.map((row) => row[0])).toEqual(["Public", "Other"]);
  expect(page.origin).toEqual([0, 2]);
  const { html } = await finish(page);
  expect(html).not.toMatch(/ReleaseCode|allow123|deny456|Draft134/);
  expect(html).toContain("Public");
});

it("makes harmless what tries to be markup", async () => {
  const sheet = parseText('Name,Kind\n</script><img src=x onerror=alert(1)>,"<b>x</b>"\nPlain,y');
  const { html } = await finish(pageOf({ sheet, settings: { ...defaults(sheet, "</title><script>1</script>", "en"), summary: '"><i>' } }));
  expect(html).not.toMatch(/<img src=x|<b>x|"><i>|<script>1/);
  expect(html.match(/<\/script>/g)).toHaveLength(2);
  expect(html).toContain("default-src 'none'");
});

it("puts pictures in, leaves web addresses alone and names what is missing", async () => {
  const sheet = parseText("Name,Photo\nA,one.png\nB,https://example.com/two.png\nC,three.png\nD,one.png");
  const page = pageOf({ sheet, settings: defaults(sheet, "Pictures", "en"), picture: (cell) => (cell === "one.png" ? "data:image/png;base64,AAAA" : undefined) });
  expect(page.data.pictures).toHaveLength(1);
  expect(page.data.rows.map((row) => row[1])).toEqual(["#0", "https://example.com/two.png", "", "#0"]);
  expect(page.missing).toEqual(["three.png"]);
  expect(page.away).toEqual(["https://example.com/two.png"]);
  expect((await finish(page)).html).toContain("img-src data: https: http:");
});

it("writes a page that asks the web for nothing", async () => {
  const page = pageOf({ sheet: museum(), settings: sampleSettings(), picture: pictureFor });
  const { html, size } = await finish(page);
  expect(page.data.rows).toHaveLength(60);
  expect(page.data.pictures).toHaveLength(60);
  expect(page.missing).toEqual([]);
  expect(html).toContain("img-src data:;");
  expect(html).not.toMatch(/(src|href)=["']?https?:/i);
  expect(html).not.toContain("Casimir Pell");
  expect(html).not.toContain("Handed in by");
  expect(size.all).toBe(new TextEncoder().encode(html).length);
  expect(size.data).toBeGreaterThan(0);
});

it("draws the same page from its source text alone", () => {
  const page = pageOf({ sheet: museum(), settings: sampleSettings(), picture: pictureFor });
  const alone = new Function(`return [${createPortal.toString()}, ${createViews.toString()}]`)() as [typeof createPortal, typeof createViews];
  const portal = alone[0](page.data);
  const views = alone[1](portal, page.labels, page.options, 1);
  const draw = (address: string) => views.page({ query: portal.parse(address), kept: [1], open: false, more: [] });
  expect(draw("#q=thunder")).toContain("<mark>Thunder</mark>");
  expect(draw("#view=timeline")).toContain("1890–1899");
  expect(draw("#view=table&sort=-year")).toContain('aria-sort="descending"');
  expect(draw("#entry=tuesday-s-thunder")).not.toContain("NaN");
  expect(draw("#list=fishbowl")).toContain("Fishbowl");
  expect(draw("#q=qqq")).toContain("No matches");
  for (const address of ["", "#view=gallery", "#view=timeline", "#view=table", "#entry=fishbowl", "#list=fishbowl,bell-jar"]) expect(draw(address)).not.toMatch(/undefined|NaN|\[object/);
});

it("takes any heading, also those that mean something to an address or to the program", () => {
  const sheet = parseText("Driver,Constructor,View,Sort,__proto__\nAnn,Oak,Sea,12,x\nBob,Elm,Sea,25,y\nCy,Oak,Hill,31,x\nDi,Elm,Hill,47,y");
  const settings = defaults(sheet, "Race", "en");
  const { data, labels, options } = pageOf({ sheet, settings });
  expect(data.columns.map(({ key }) => key)).toEqual(["driver", "constructor-2", "view-2", "sort-2", "proto"]);
  const portal = createPortal(data);
  const page = (address: string) => createViews(portal, labels, options, 1).page({ query: portal.parse(address), kept: [], open: true, more: [], paper: false });
  expect(page("").match(/class="card"/g)).toHaveLength(4);
  expect(page("#constructor-2=Oak&sort-2=20..").match(/class="card"/g)).toHaveLength(1);
  expect(page("")).toContain(">Show 4 entries<");
  expect(page("#constructor-2=Oak&sort-2=20..")).toContain(">Show 1 entry<");
});

it("counts in the plurals of the language", () => {
  setDictionary("pl", { "{count} entry": "{count} pozycja||one={count} pozycja||few={count} pozycje||many={count} pozycji", "{count} entries": "{count} pozycji||one={count} pozycja||few={count} pozycje||many={count} pozycji" });
  expect(pageLabels().count.split("||").sort()).toEqual(["few={count} pozycje", "many={count} pozycji", "one={count} pozycja"]);
});

it("prints everything that was found, not only the page in view", () => {
  const sheet = parseText(`Name,Kind\n${Array.from({ length: 60 }, (_, at) => `Thing ${at},${at % 2 ? "Odd" : "Even"}`).join("\n")}`);
  const { data, labels, options } = pageOf({ sheet, settings: { ...defaults(sheet, "Things", "en"), pageSize: 24 } });
  const portal = createPortal(data);
  const cards = (paper: boolean, picks = {}) => createViews(portal, labels, options, 1).page({ query: { ...portal.blank(), picks }, kept: [], open: false, more: [], paper }).match(/class="card"/g)?.length;
  expect(cards(false)).toBe(24);
  expect(cards(true)).toBe(60);
  expect(cards(true, { kind: ["Odd"] })).toBe(30);
});

it("sees what the next version changes", () => {
  const old = parseText("Name,Kind,Price\nTeapot,Kitchen,12\nLamp,Light,40\nMug,Kitchen,7");
  const next = parseText("Kind,Name,Price,Weight\nKitchen,Teapot,14,900\nLight,Torch,15,300\nKitchen,Mug,7,250");
  const found = compare(old, next, 0);
  expect(found).toMatchObject({ key: 1, added: [1], gone: [1], same: 1, newColumns: [3], lostColumns: [] });
  expect(found.changed).toEqual([{ row: 0, before: 0, cells: [{ column: 2, from: "12", to: "14" }] }]);
  const settings = defaults(old, "Shop", "en");
  const carried = carry(settings, found);
  expect(carried.slots.map(({ source }) => source)).toEqual([1, 0, 2, 3]);
  expect(carried.slots.at(-1)).toMatchObject({ role: "hidden", because: "new" });
});

it("compares whole rows when nothing names the entries", () => {
  const old = parseText("Kind,Price\nA,1\nA,1\nB,2");
  const found = compare(old, parseText("Kind,Price\nA,1\nB,2\nB,3"));
  expect(found).toMatchObject({ key: null, added: [2], gone: [1], same: 2, changed: [] });
});

it("finds nothing in common between tables without a common column", () => {
  expect(compare(parseText("Kind,Price\nA,1\nB,2"), parseText("Town,River\nBath,Avon"))).toMatchObject({ key: null, added: [0], gone: [0, 1], same: 0, changed: [] });
});

it("keeps any colour readable", () => {
  for (const colour of ["#ffff00", "#000000", "#ffffff", "#0d4a4d", "#c6421a", "#7f7f7f"]) {
    expect(contrast(readable(colour, ["#fbfcfa", "#dfe4e1"]), "#dfe4e1")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(readable(colour, ["#17474a", "#0b2527"]), "#17474a")).toBeGreaterThanOrEqual(4.5);
  }
});

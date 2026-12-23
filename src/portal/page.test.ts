import { afterEach, expect, it } from "vitest";
import { setDictionary } from "../i18n";
import { museum, pictureFor } from "../sample/museum";
import { sampleSettings } from "../sample/settings";
import { buildPage, pageId, publishedRows, type Source, undecided } from "./build";
import { contrast, readable } from "./colour";
import { carry, compare } from "./compare";
import { createPortal } from "./core";
import { defaults, place, suggest, unreadable, viewsFor } from "./detect";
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

it("hides what is nobody's business, in every language of the headings", () => {
  const hidden = (heading: string, ...cells: string[]) => suggest(parseText(`Name\t${heading}\n${cells.map((cell, at) => `N${at}\t${cell}`).join("\n")}`, "\t"), "en")[1].because;
  expect(hidden("Phone", "5551234567", "5559876543", "5551112222")).toBe("private");
  expect(hidden("Handy", "0171 2345678", "0172 3456789", "0173 4567890")).toBe("private");
  expect(hidden("Contact", "Ida Nox <ida@example.org>", "Bo <bo@example.org>", "Cy")).toBe("private");
  for (const heading of ["Purchase price", "Einkaufspreis", "Prix d’achat", "Internal", "Interne Notiz", "Salary", "Geburtsdatum", "仕入価格"]) expect(hidden(heading, "12", "15", "9", "31"), heading).toBe("private");
  for (const heading of ["Price", "Preis", "International", "Interval", "ISBN"]) expect(hidden(heading, "12", "15", "9", "31"), heading).toBeUndefined();
});

it("lets one cell that is far too long decide nothing about its column", () => {
  const table = (first: string) => parseText(`Name\tKind\tRemark\n${[first, "Bell", "Cleat", "Dory", "Ensign"].map((name, at) => `${name}\t${at % 2 ? "Brass" : "Iron"}\tRemark ${at}`).join("\n")}`, "\t");
  const roles = (first: string) => suggest(table(first), "en").map(({ role }) => role);
  expect(roles("Anchor")).toEqual(["title", "category", "text"]);
  expect(roles("Long".repeat(1250))).toEqual(["title", "category", "text"]);
});

it("does not take prices for years", () => {
  const sheet = (heading: string) => parseText(`Name,${heading}\nA,1200\nB,1500\nC,1850\nD,2400`);
  for (const [heading, plain] of [["Price", false], ["Thing", false], ["Built", true]] as const) {
    const table = sheet(heading);
    const settings = defaults(table, "T", "en");
    expect(Boolean(pageOf({ sheet: table, settings }).data.columns[1].plain), heading).toBe(plain);
    expect(viewsFor(table, settings.slots, "en").includes("timeline"), heading).toBe(plain);
  }
});

it("says which cells of a range cannot be read", () => {
  const slot = { source: 1, role: "range", card: true } as const;
  expect(unreadable(parseText("Name,Year\nA,c. 1890\nB,1901\nC,1950\nD,2024"), slot, "en")).toEqual({ all: false, count: 1, cells: ["c. 1890"] });
  expect(unreadable(parseText("Name,Size\nA,5 kg\nB,7 kg\nC,3 €\nD,8 €"), slot, "en")).toEqual({ all: true, count: 4, cells: ["5 kg", "3 €"] });
  expect(unreadable(parseText("Name,Year\nA,1890\nB,"), slot, "en")).toBeNull();
});

it("gives a text column of prices or dates its order, and leaves words alone", () => {
  const sheet = parseText('Name,Price,Day,Kind\nA,"1,200",01.02.2024,b\nB,80,15.01.2023,a\nC,950,03.12.2022,c');
  const settings = defaults(sheet, "T", "en");
  settings.slots = settings.slots.map((slot) => ({ ...slot, role: slot.source ? "text" : "title" }));
  const { data } = pageOf({ sheet, settings });
  const portal = createPortal(data);
  const order = (key: string, at: number) => portal.ordered(key).map((row) => data.rows[row][at]);
  expect(order("price", 1)).toEqual(["80", "950", "1,200"]);
  expect(order("day", 2)).toEqual(["03.12.2022", "15.01.2023", "01.02.2024"]);
  expect(data.columns.map(({ sorts }) => Boolean(sorts))).toEqual([false, true, true, false]);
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

it("counts what a search, two values of one filter, a range and a second filter leave over", () => {
  const { data } = pageOf({ sheet: museum(), settings: sampleSettings(), picture: pictureFor });
  const portal = createPortal(data);
  const { rows, counts } = portal.survey(portal.parse("#q=the&kind=Folding&kind=Storm+umbrella&year=1990..2015&condition=Whole"));
  // Counted by hand in the table of the museum.
  expect(rows.map((row) => data.rows[row][0])).toEqual(["The Commuter", "The Marquee", "The Understudy", "The Stowaway", "The Wedding Guest", "The Bookmark", "The Windbreak"]);
  const beside = (key: string) => Object.fromEntries((portal.facets.find(({ column }) => column.key === key)?.values ?? []).flatMap(({ text }, at) => (counts[key][at] ? [[text, counts[key][at]]] : [])));
  expect(beside("kind")).toEqual({ Folding: 4, "Storm umbrella": 3, "Children’s": 1, Paper: 1 });
  expect(beside("condition")).toEqual({ Whole: 7, "One rib short": 1, Holes: 2, "Inside out": 1 });
  expect(beside("found-at")).toEqual({ Ferry: 1, "Tram 9": 1, "Opera cloakroom": 1, "Reading room": 1, "Bakery queue": 1, "Night bus": 1, Lighthouse: 1 });
});

it("takes any sign in a name, and makes links of addresses only", () => {
  const sheet = parseText('Name,Kind,Where\nCash $& Carry,$1,www.example.org/shop.\nB,b,"write to mailto:ida@example.org or see https://www.example.org/a/"\nC,b,awww.so.cute');
  const settings = defaults(sheet, "T", "en");
  settings.slots = settings.slots.map((slot) => ({ ...slot, card: true, role: (["title", "category", "text"] as const)[slot.source] }));
  const { data, labels, options } = pageOf({ sheet, settings });
  const portal = createPortal(data);
  const views = createViews(portal, labels, options, 1);
  const draw = (address: string, more = {}) => views.page({ query: portal.parse(address), kept: [], open: false, more: [], ...more });
  expect(draw("")).toContain('aria-label="Keep Cash $&#38; Carry on the shortlist"');
  expect([...draw("").matchAll(/class="out" href="([^"]*)"[^>]*>([^<]*)</g)].map(([, to, text]) => [to, text])).toEqual([
    ["https://www.example.org/shop", "example.org/shop"],
    ["mailto:ida@example.org", "ida@example.org"],
    ["https://www.example.org/a/", "example.org/a"],
  ]);
  // A filter that is set says which column it belongs to.
  expect(draw("#kind=%241")).toContain('aria-label="Remove the filter Kind: $1">Kind: $1<');
  // Nobody can open a link to somebody else's disk.
  expect(draw("#entry=b")).toContain('data-act="link"');
  expect(draw("#entry=b", { local: true })).not.toContain('data-act="link"');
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

it("prints a thousand entries at most and says so", () => {
  const sheet = parseText(`Name,Kind\n${Array.from({ length: 1200 }, (_, at) => `Thing ${at},${at % 2 ? "Odd" : "Even"}`).join("\n")}`);
  const { data, labels, options } = pageOf({ sheet, settings: defaults(sheet, "Things", "en") });
  const portal = createPortal(data);
  const draw = (address: string) => createViews(portal, labels, options, 1).page({ query: portal.parse(address), kept: [], open: false, more: [], paper: true });
  expect(draw("").match(/class="card"/g)).toHaveLength(1000);
  expect(draw("")).toContain("Only the first 1,000 entries are printed.");
  expect(draw("")).not.toContain('class="pages"');
  expect(draw("#kind=Odd").match(/class="card"/g)).toHaveLength(600);
  expect(draw("#kind=Odd")).not.toContain("Only the first");
});

it("sees what the next version changes", () => {
  const old = parseText("Name,Kind,Price\nTeapot,Kitchen,12\nLamp,Light,40\nMug,Kitchen,7");
  const next = parseText("Kind,Name,Price,Weight\nKitchen,Teapot,14,900\nLight,Torch,15,300\nKitchen,Mug,7,250");
  const found = compare(old, next, 0);
  expect(found).toMatchObject({ key: 1, added: [1], gone: [1], same: 1, newColumns: [3], lostColumns: [] });
  expect(found.changed).toEqual([{ row: 0, before: 0, cells: [{ column: 2, from: "12", to: "14" }] }]);
  const settings = defaults(old, "Shop", "en");
  const carried = carry(settings, found, old, next);
  expect(carried.slots.map(({ source }) => source)).toEqual([1, 0, 2, 3]);
  expect(carried.slots.at(-1)).toMatchObject({ role: "hidden", because: "new" });
});

const shelf = "Name,Year,Status,Price\nAda,1890,public,3\nBo,1901,draft,4\nCy,1950,public,5\nDi,1960,draft,6";

it("recognises a column that has another heading now", () => {
  const old = parseText(shelf);
  const next = parseText("Name,Year found,State,Price,Shelf\nAda,1890,public,3,x\nCy,1951,public,5,y\nBo,1901,draft,7,z\nDi,1960,draft,6,z\nEd,1999,secret plan,9,z");
  const found = compare(old, next, 0);
  expect(found).toMatchObject({ columns: [0, 1, 2, 3, null], renamed: [1, 2], key: 0, added: [4], gone: [], newColumns: [4], lostColumns: [], same: 2 });
  expect(found.changed.map(({ cells }) => cells)).toEqual([[{ column: 1, from: "1950", to: "1951" }], [{ column: 3, from: "4", to: "7" }]]);
  // The names themselves under another heading, or all headings in another language
  expect(compare(old, parseText(shelf.replace("Name", "Boat")), 0)).toMatchObject({ columns: [0, 1, 2, 3], renamed: [0], key: 0, same: 4 });
  expect(compare(old, parseText(shelf.replace("Name,Year,Status,Price", "Bezeichnung,Jahr,Zustand,Preis")), 0)).toMatchObject({ columns: [0, 1, 2, 3], renamed: [0, 1, 2, 3], same: 4 });
  // The same value everywhere proves nothing: "Paid" is not "Available".
  expect(compare(parseText("Name,Available\nA,yes\nB,yes\nC,yes"), parseText("Name,Paid\nA,yes\nB,yes\nC,yes"), 0)).toMatchObject({ columns: [0, null], renamed: [], newColumns: [1], lostColumns: [1] });
});

it("never publishes more rows than before because of a new version", () => {
  const old = parseText(shelf);
  const settings = { ...defaults(old, "Shelf", "en"), publish: { column: 2, values: ["public"] } };
  expect(publishedRows(old, settings)).toEqual([0, 2]);
  const after = (text: string, from = old, now: typeof settings = settings) => {
    const next = parseText(text);
    const carried = carry(now, compare(from, next, 0), from, next);
    return { next, carried, rows: publishedRows(next, carried).map((row) => next.rows[row][0]) };
  };
  // The rule follows its column, and a value nobody has seen yet waits.
  const renamed = after("Name,Year,State,Price\nAda,1890,public,3\nBo,1901,draft,4\nCy,1950,public,5\nDi,1960,published,6\nEd,1961,published,6");
  expect(renamed.rows).toEqual(["Ada", "Cy"]);
  expect(undecided(renamed.next, renamed.carried)).toEqual([["published", 2]]);
  // Without the column nothing goes out, and it is known what is missing.
  const gone = after("Name,Year,Price\nAda,1890,3\nBo,1901,4\nCy,1950,5\nDi,1960,6");
  expect(gone.rows).toEqual([]);
  expect(gone.carried.publish).toMatchObject({ column: -1, lost: "Status" });
  // It comes back with the version after that.
  const again = after(shelf, gone.next, gone.carried as typeof settings);
  expect(again.rows).toEqual(["Ada", "Cy"]);
});

it("sees no change in a number that is only written in another way", () => {
  const old = parseText('Name;Price\nAda;"1,234.50 €"\nBo;80.00 €');
  const next = { ...parseText('Name;Price\nAda;1.234,50 €\nBo;81,00 €'), amounts: { 1: [1234.5, 81] } };
  expect(compare(old, next, 0)).toMatchObject({ same: 1, changed: [{ row: 1, cells: [{ column: 1, from: "80.00 €", to: "81,00 €" }] }] });
});

it("keeps the shortlists of visitors when the title or a name changes later", () => {
  const sheet = parseText(shelf);
  const settings = defaults(sheet, "Shelf", "en");
  const first = pageOf({ sheet, settings }).data.id;
  expect(first).toBe(pageId(sheet, settings));
  // The name of the store as the first version of this app made it
  expect(pageOf({ sheet, settings: { ...settings, id: undefined } }).data.id).toBe(first);
  expect(pageOf({ sheet, settings: { ...settings, title: "Another" } }).data.id).not.toBe(first);
  expect(pageOf({ sheet, settings: { ...settings, title: "Another", id: first } }).data.id).toBe(first);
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

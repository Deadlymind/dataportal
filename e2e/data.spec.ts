// What must never go wrong with somebody's table: what its maker keeps back stays back, nothing in a cell can run,
// figures and pictures are the right ones, and a new version publishes nothing that nobody has decided about.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { crc32 } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import * as XLSX from "xlsx";
import { png } from "./samples";
import { overflow, settle, shoot, sizes, watch } from "./site";
import { csv, download, drawer, keep, openEditor, openFile, portal } from "./steps";

const group = (page: Page, role: string) => page.locator(`.columns section[data-role="${role}"]`);
/** Gives a column another job, with the list in its options. */
async function use(page: Page, heading: string, role: string): Promise<void> {
  await page.locator(".strip:not(.ghost) .strip-name", { hasText: heading }).click();
  await page.getByLabel("Use as").selectOption(role);
}
/** A page with everything in it that can be read: its text, and the bytes of its pictures. */
const inside = (html: string) => [html, ...[...html.matchAll(/data:[\w/+.-]+;base64,([\w+/=]+)/g)].map(([, data]) => Buffer.from(data, "base64").toString("latin1"))].join("\n");
type Data = { id: string; columns: { name: string }[]; rows: string[][]; pictures: string[] };
const dataIn = (html: string): Data => JSON.parse(/<script type="application\/json" id="data">(.*?)<\/script>/s.exec(html)?.[1] ?? "{}").data;
const plain = (colour: [number, number, number], name: string) => png(120, 90, () => [...colour, 255], name);
/** The colour in the middle of the picture on each card, by the name of its entry. */
const colours = (page: Page) =>
  page.locator(".dp .card").evaluateAll((cards) =>
    Object.fromEntries(
      cards.map((card) => {
        const image = card.querySelector<HTMLImageElement>("img.picture");
        const canvas = document.createElement("canvas");
        canvas.width = 9;
        canvas.height = 9;
        const paint = canvas.getContext("2d");
        if (image) paint?.drawImage(image, 0, 0, 9, 9);
        return [card.querySelector(".title")?.textContent ?? "", image ? [...(paint?.getImageData(4, 4, 1, 1).data ?? [])].slice(0, 3).map((part) => Math.round(part / 50)) : null];
      }),
    ),
  );

test("what its maker keeps back is nowhere in the page", async ({ page, context }) => {
  const problems = watch(page);
  await openEditor(page);
  await openFile(
    page,
    csv("harbour shop.csv", [
      "Boat,Type,Status,Purchase price,Photo,Remark for us,Story",
      "Morning Star,Ketch,on show,7431.55,morning.png,Owner drinks Qumquat,Built by two sisters",
      "Nessie Nightjar,Cutter,held back,8642.09,nessie.png,Never sell Zanzibar,Sunk on a Xylophone day",
      "Grey Heron,Ketch,on show,9753.21,heron.png,Rotten Vinegar keel,Never late",
      "Little Auk,Dinghy,on show,1864.42,auk.png,Smells of Marzipan,Rows better than it sails",
    ]),
  );
  await expect(portal(page).locator(".site")).toHaveText("Harbour shop");
  // What was paid for something is private, whoever made the table.
  await expect(group(page, "hidden").locator(".strip")).toHaveCount(1);
  await expect(group(page, "hidden").locator(".strip")).toContainText("Purchase price");
  await use(page, "Remark for us", "hidden");
  await use(page, "Status", "hidden");
  await expect(group(page, "hidden").locator(".strip")).toHaveCount(3);
  await drawer(page, "Data").click();
  await page.locator('input[type="file"][accept^="image"]').setInputFiles([plain([220, 40, 40], "morning.png"), plain([200, 0, 200], "nessie.png"), plain([40, 160, 60], "heron.png"), plain([30, 60, 200], "auk.png")]);
  await expect(portal(page).locator(".card img.picture")).toHaveCount(4);
  await page.getByLabel("Publish rows").selectOption({ label: "Choose by Status" });
  await page.locator(".ticks.many label", { hasText: "held back" }).click();
  await expect(portal(page).locator(".card")).toHaveCount(3);

  const secrets = ["Status", "held back", "on show", "Purchase price", "7431.55", "8642.09", "9753.21", "1864.42", "Remark for us", "Qumquat", "Zanzibar", "Vinegar", "Marzipan", "Nessie", "Nightjar", "nessie", "Cutter", "Xylophone"];
  const { html, file } = await download(page);
  const data = dataIn(html);
  expect(data.columns.map(({ name }) => name).sort()).toEqual(["Boat", "Photo", "Story", "Type"]);
  expect(data.rows).toHaveLength(3);
  expect(data.pictures).toHaveLength(3);
  const all = inside(html);
  // The names of the picture files are nobody's business either.
  for (const secret of [...secrets, "morning.png", "heron.png"]) expect(all.includes(secret), `"${secret}" in the page`).toBe(false);
  // The table beside the page holds what the page holds.
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
  const table = (await keep(saved)).html;
  expect(table).toContain("Grey Heron");
  for (const secret of secrets) expect(table.includes(secret), `"${secret}" in the table`).toBe(false);

  // Neither a search nor an address brings it out.
  const visitor = await context.newPage();
  await visitor.goto(`${pathToFileURL(file).href}#q=qumquat`);
  await expect(visitor.locator(".nothing")).toBeVisible();
  for (const address of ["#entry=nessie-nightjar", "#status=held+back", "#purchase-price=8000..9000", "#sort=purchase-price"]) {
    await visitor.goto(`${pathToFileURL(file).href}${address}`);
    await expect(visitor.locator(".card"), address).toHaveCount(3);
  }
  expect(problems).toEqual([]);
});

test("nothing in a cell can run, and odd signs stay what they are", async ({ page, context }) => {
  test.setTimeout(120_000);
  const names = [
    "<script>window.hit=1</script>",
    '"><img src=x onerror="window.hit=2">',
    "javascript:window.hit=3",
    "</script><svg onload=window.hit=4>",
    "<!-- ]]> </style></title>",
    "O’Neill \"Rosa\" & 'Söhne' {count} $& $1",
    "زورق صغير 12",
    "👩‍🚀 ⛵ 日本",
    "Long".repeat(1250),
  ];
  const cell = (text: string) => `"${text.replaceAll('"', '""')}"`;
  const rows = names.map((name, at) => [name, at % 2 ? "<i>odd</i>" : '" onmouseover="window.hit=5', at === 2 ? "see javascript:window.hit=6 or www.example.org" : `Line one\nLine two ${at}`, at < 3 ? `javascript:window.hit=7//${at}.png` : ""]);
  const hit = (where: Page) => where.evaluate(() => (window as { hit?: number }).hit ?? "nothing ran");
  await openEditor(page);
  await openFile(page, csv("odd signs.csv", [["Name", "Kind <b>x</b>", "Where", "Photo"], ...rows].map((row) => row.map(cell).join(","))));
  await expect(portal(page).locator(".site")).toHaveText("Odd signs");
  await expect(portal(page).locator(".card")).toHaveCount(names.length);
  await drawer(page, "Design").click();
  await page.getByLabel("Website title").fill("</title><script>window.hit=8</script>");
  await page.getByLabel("Description").fill('"><script>window.hit=9</script>');
  await expect(portal(page).locator(".site")).toHaveText("</title><script>window.hit=8</script>");
  const { file } = await download(page);
  expect(await hit(page)).toBe("nothing ran");

  const visitor = await context.newPage();
  const problems = watch(visitor);
  let asked = 0;
  visitor.on("dialog", () => {
    asked += 1;
  });
  for (const [name, size] of [["", sizes.desktop], ["-phone", sizes.phone]] as const) {
    await visitor.setViewportSize(size);
    for (const view of ["", "#view=table", "#view=gallery", "#entry=long", `#q=${encodeURIComponent("<script>")}`, "#list=entry-1,entry-2"]) {
      await visitor.goto(`${pathToFileURL(file).href}${view}`);
      await settle(visitor, 200);
      expect(await hit(visitor), `${view} ran something`).toBe("nothing ran");
      expect(await overflow(visitor), `${view} at ${size.width}`).toEqual([]);
      expect(await visitor.locator('a[href^="javascript" i], .dp script, .dp img[src^="x"], .dp [onmouseover], .dp [onerror]').count(), view).toBe(0);
    }
    await visitor.goto(pathToFileURL(file).href);
    expect(await visitor.locator(".card .title").allTextContents()).toEqual(names);
    await expect(visitor).toHaveTitle("</title><script>window.hit=8</script>");
    await shoot(visitor, `page-odd${name}`);
  }
  // An address in a text is a link, and only that part of it.
  await expect(visitor.locator("a.out").first()).toHaveAttribute("href", "https://www.example.org");
  expect(asked).toBe(0);
  expect(problems).toEqual([]);
});

test("asks what 1.250 means, sorts amounts as amounts and names what it cannot read", async ({ page }) => {
  await openEditor(page);
  await openFile(page, csv("ship chandler.csv", ["Thing;Weight;Made;Price", "Anchor;1.250 kg;c. 1890;1.200,00 €", "Bell;2.500 kg;1901;80,50 €", "Cleat;4.750 kg;1950;950,00 €", "Dory;3.000 kg;2024;10.500,00 €", "Ensign;2.250 kg;1977;25,00 €", "Fender;1.750 kg;1988;12,90 €"]));
  await expect(portal(page).locator(".site")).toHaveText("Ship chandler");
  const limits = (key: string) => portal(page).locator(`fieldset[data-key="r-${key}"] input[type="number"]`).evaluateAll((all) => all.map((one) => Number((one as HTMLInputElement).value)));
  expect(await limits("price")).toEqual([12.9, 10_500]);
  expect(await limits("weight")).toEqual([1.25, 4.75]);
  await page.locator(".strip-name", { hasText: "Weight" }).click();
  const question = page.getByLabel("1.250 means");
  await expect(question).toHaveValue(".");
  await question.selectOption(",");
  await expect.poll(() => limits("weight")).toEqual([1250, 4750]);
  await shoot(page, "editor-question");
  await question.selectOption(".");
  await expect.poll(() => limits("weight")).toEqual([1.25, 4.75]);

  // One year cannot be compared. The column says so before anybody opens it.
  const made = page.locator(".strip:not(.ghost)", { hasText: "Made" });
  await expect(made.getByRole("img", { name: "Some cells need a look" })).toBeVisible();
  await made.locator(".strip-name").click();
  await expect(made.locator(".doubt")).toContainText("c. 1890");
  await shoot(page, "editor-doubt");

  // As a text the prices still stand in the order of their amounts.
  await use(page, "Price", "text");
  await portal(page).locator("select").selectOption({ label: "Price, ascending" });
  await expect(portal(page).locator(".card .title")).toHaveText(["Fender", "Ensign", "Bell", "Cleat", "Anchor", "Dory"]);
});

test("a new version publishes nothing that nobody has decided about", async ({ page }) => {
  await openEditor(page);
  await openFile(page, csv("shelf.csv", ["Boat,Type,Built,Status", "Morning Star,Ketch,1951,public", "Little Auk,Dinghy,1988,draft", "Grey Heron,Ketch,1964,public", "Old Pretender,Cutter,1939,draft"]));
  await expect(portal(page).locator(".site")).toHaveText("Shelf");
  await drawer(page, "Data").click();
  await page.getByLabel("Publish rows").selectOption({ label: "Choose by Status" });
  await page.locator(".ticks.many label", { hasText: "draft" }).click();
  await expect(portal(page).locator(".card")).toHaveCount(2);

  // The column that decides is called "State" now, and two of its values are new.
  await openFile(page, csv("shelf 2.csv", ["Boat,Type,Built,State", "Morning Star,Ketch,1951,public", "Little Auk,Dinghy,1988,draft", "Grey Heron,Ketch,1964,public", "Old Pretender,Cutter,1939,draft", "Pelican,Ketch,2011,reserved", "Tern,Dinghy,1999,reserved", "Cormorant,Cutter,2001,sold"]));
  const dialog = page.getByRole("dialog", { name: /What is new in/ });
  await expect(dialog.locator(".renamed")).toContainText("One column has another heading now.");
  await expect(dialog.locator(".renamed li")).toHaveText("Status State");
  await expect(dialog.locator(".new-values li")).toHaveCount(2);
  await expect(dialog.locator(".new-values input:checked")).toHaveCount(0);
  await dialog.locator(".new-values label", { hasText: "sold" }).click();
  await settle(page, 200);
  await shoot(page, "editor-versions-values");
  await dialog.getByRole("button", { name: "Use this version" }).click();
  // Two as before, and the one that was ticked.
  await expect(portal(page).locator(".card .title")).toHaveText(["Morning Star", "Grey Heron", "Cormorant"]);
  await expect(page.locator(".undecided")).toContainText("The last version brought a new value.");
  await page.locator(".undecided").scrollIntoViewIfNeeded();
  await settle(page, 200);
  await shoot(page, "editor-undecided");
  const { html } = await download(page);
  for (const waiting of ["Pelican", "Tern", "reserved", "Little Auk", "Old Pretender"]) expect(inside(html).includes(waiting), waiting).toBe(false);
  await expect(page.locator(".k-toast", { hasText: "2 rows are not in the page" })).toBeVisible();
  await shoot(page, "editor-undecided-saved");
  await page.locator(".undecided").getByRole("button", { name: "Leave them out" }).click();
  await expect(page.locator(".undecided")).toHaveCount(0);
  await expect(portal(page).locator(".card")).toHaveCount(3);

  // Without that column nobody knows which rows may go out, so none does.
  await openFile(page, csv("shelf 3.csv", ["Boat,Type,Built", "Morning Star,Ketch,1951", "Little Auk,Dinghy,1988", "Grey Heron,Ketch,1964", "Old Pretender,Cutter,1939"]));
  await expect(dialog.locator(".warn").first()).toContainText("The column State decided which rows go out");
  await shoot(page, "editor-versions-rule-gone");
  await dialog.getByRole("button", { name: "Use this version" }).click();
  await expect(portal(page).locator(".card")).toHaveCount(0);
  await expect(page.getByLabel("Publish rows")).toBeVisible();
  await expect(page.getByText("0 of 4 rows will be published.")).toBeVisible();
  await page.getByRole("button", { name: /^Download page/ }).click();
  await expect(page.locator(".k-toast", { hasText: "Select a column with data or change the row selection to export." })).toBeVisible();
  // The version after it has the column again.
  await openFile(page, csv("shelf 4.csv", ["Boat,Type,Built,State", "Morning Star,Ketch,1951,public", "Little Auk,Dinghy,1988,draft", "Grey Heron,Ketch,1964,public", "Old Pretender,Cutter,1939,draft"]));
  await dialog.getByRole("button", { name: "Use this version" }).click();
  await expect(portal(page).locator(".card .title")).toHaveText(["Morning Star", "Grey Heron"]);
});

test("a workbook with hidden rows, merged cells and real amounts", async ({ page }) => {
  await openEditor(page);
  const sheet = XLSX.utils.aoa_to_sheet([["Boat", "Berth", "Weight", "Secret"], ["Morning Star", "North pier", 1.234, "Qumquat"], ["Little Auk", null, 12, "Zanzibar"], ["Nessie", "South pier", 3.5, "Vinegar"], ["Grey Heron", "South pier", 0.75, "Marzipan"]]);
  sheet["!merges"] = [{ s: { r: 1, c: 1 }, e: { r: 2, c: 1 } }];
  sheet["!rows"] = [{}, {}, {}, { hidden: true }];
  sheet["!cols"] = [{}, {}, {}, { hidden: true }];
  for (const row of [2, 3, 4, 5]) sheet[`C${row}`].z = "#,##0.00";
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Boats");
  await openFile(page, { name: "berths.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: XLSX.write(book, { type: "buffer", bookType: "xlsx" }) });
  await expect(portal(page).locator(".site")).toHaveText("Berths");
  // A filter that somebody forgot in Excel hides rows as well, so the maker hears of it.
  await expect(page.locator(".k-toast")).toContainText("1 row is hidden in the workbook and stays out.");
  await expect(page.locator(".k-toast")).toContainText("1 column is hidden in the workbook and stays out.");
  await settle(page, 300);
  await shoot(page, "editor-left-out");
  await drawer(page, "Data").click();
  await expect(page.locator(".chest-inside")).toContainText("1 row is hidden in the workbook and stays out.");
  await expect(portal(page).locator(".card .title")).toHaveText(["Morning Star", "Little Auk", "Grey Heron"]);
  // Both rows of the merged cell have its value.
  await expect(portal(page).locator('fieldset[data-key="f-berth"] .value', { hasText: "North pier" }).locator("b")).toHaveText("2");
  const { html } = await download(page);
  const data = dataIn(html);
  expect(data.rows.map((row) => row[data.columns.findIndex(({ name }) => name === "Weight")])).toEqual(["1.23", "12.00", "0.75"]);
  for (const secret of ["Secret", "Qumquat", "Zanzibar", "Vinegar", "Marzipan", "Nessie"]) expect(inside(html).includes(secret), secret).toBe(false);
});

test("equal file names in two folders are two pictures", async ({ page }) => {
  await openEditor(page);
  const folder = mkdtempSync(path.join(tmpdir(), "quay-"));
  for (const name of ["red", "blue"]) mkdirSync(path.join(folder, name));
  writeFileSync(path.join(folder, "quay.csv"), "Boat,File\nMorning Star,red/1.png\nLittle Auk,blue/1.png\nGrey Heron,1.png\n");
  writeFileSync(path.join(folder, "red", "1.png"), plain([220, 40, 40], "1.png").buffer);
  writeFileSync(path.join(folder, "blue", "1.png"), plain([30, 60, 200], "1.png").buffer);
  const cdp = await page.context().newCDPSession(page);
  for (const type of ["dragEnter", "dragOver", "drop"] as const) await cdp.send("Input.dispatchDragEvent", { type, x: 760, y: 480, data: { items: [], files: [folder], dragOperationsMask: 1 } });
  await expect(portal(page).locator(".site")).toHaveText("Quay");
  await expect(portal(page).locator(".card img.picture")).toHaveCount(2);
  // Which of the two belongs to the third boat, nobody can say. No picture is better than a wrong one.
  await expect.poll(() => colours(page)).toEqual({ "Morning Star": [4, 1, 1], "Little Auk": [1, 1, 4], "Grey Heron": null });
});

test("what a camera or a program noted in a picture stays at home", async ({ page }) => {
  await openEditor(page);
  await openFile(page, csv("garden.csv", ["Plant,Bed", "Fern,1", "Moss,2", "Reed,3", "Rush,4"]));
  await expect(portal(page).locator(".site")).toHaveText("Garden");
  const words = Buffer.from("Comment\0NOTED-AT-HOME 48.2 16.3", "latin1");
  // A PNG with a line of text in it
  const fern = plain([60, 160, 80], "Fern.png");
  const body = Buffer.concat([Buffer.from("tEXt"), words]);
  const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(words.length);
  sum.writeUInt32BE(crc32(body));
  const end = fern.buffer.length - 12;
  fern.buffer = Buffer.concat([fern.buffer.subarray(0, end), size, body, sum, fern.buffer.subarray(end)]);
  // A photo with the notes of a camera
  const photo = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 40;
      canvas.height = 30;
      return canvas.toDataURL("image/jpeg").split(",")[1];
    }),
    "base64",
  );
  const exif = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), words]);
  const moss = Buffer.concat([photo.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif, photo.subarray(2)]);
  const reed = '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60"><!-- NOTED-AT-HOME --><metadata>NOTED-AT-HOME</metadata><title>NOTED-AT-HOME</title><script>window.hit=1</script><rect width="90" height="60" fill="#3a7" onclick="window.hit=2"/></svg>';
  const comment = [...words].length;
  const rush = Buffer.concat([Buffer.from("GIF89a", "latin1"), Buffer.from([1, 0, 1, 0, 0x80, 0, 0, 40, 160, 60, 255, 255, 255, 0x21, 0xfe, comment]), words, Buffer.from([0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0, 0x3b])]);
  await drawer(page, "Data").click();
  await page.locator('input[type="file"][accept^="image"]').setInputFiles([fern, { name: "Moss.jpg", mimeType: "image/jpeg", buffer: moss }, { name: "Reed.svg", mimeType: "image/svg+xml", buffer: Buffer.from(reed) }, { name: "Rush.gif", mimeType: "image/gif", buffer: rush }]);
  await expect(portal(page).locator(".card img.picture")).toHaveCount(4);
  const { html } = await download(page);
  const { pictures } = dataIn(html);
  expect(pictures).toHaveLength(4);
  const all = pictures.map((picture) => (picture.includes(";base64,") ? Buffer.from(picture.split(",")[1], "base64").toString("latin1") : decodeURIComponent(picture))).join("\n");
  expect(all).not.toContain("NOTED-AT-HOME");
  expect(all).not.toContain("window.hit");
});

test("a page on a disk offers no link, and one on the web is at home in a frame", async ({ page, context }) => {
  await openEditor(page);
  const { html, file } = await download(page);
  const visitor = await context.newPage();
  const problems = watch(visitor);
  // Nobody else gets to somebody's disk.
  for (const address of ["#entry=professor-duck", "#list=professor-duck,bell-jar"]) {
    await visitor.goto(`${pathToFileURL(file).href}${address}`);
    await expect(visitor.getByRole("button", { name: "Copy as text" }).or(visitor.getByRole("button", { name: "Print" })).first()).toBeVisible();
    await expect(visitor.getByRole("button", { name: "Copy link" })).toHaveCount(0);
  }
  await context.route("https://umbrellas.example/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
  await context.route("https://museum.example/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: '<!doctype html><title>Museum</title><iframe src="https://umbrellas.example/lost/#kind=Parasol" width="900" height="700"></iframe>' }));
  await visitor.goto("https://umbrellas.example/lost/#entry=professor-duck");
  await visitor.getByRole("button", { name: "Copy link" }).click();
  expect(await visitor.evaluate(() => navigator.clipboard.readText())).toBe("https://umbrellas.example/lost/#entry=professor-duck");

  await visitor.goto("https://museum.example/");
  const frame = visitor.frameLocator("iframe");
  await expect(frame.locator(".count strong")).toHaveText("7");
  await frame.locator(".card .keep").first().click();
  await expect(frame.locator(".mine b")).toHaveText("1");
  await frame.locator(".card .title a").first().click();
  await expect(frame.locator(".entry .title")).toBeVisible();
  // No page that people take away from here sets a cookie or needs one.
  expect(await context.cookies(["https://umbrellas.example", "https://museum.example"])).toEqual([]);
  expect(await frame.locator("body").evaluate(() => document.cookie)).toBe("");
  expect(problems).toEqual([]);
});

test("Back takes back a tick, and the tab says which entry is open", async ({ page, context }) => {
  await openEditor(page);
  const { file } = await download(page);
  const visitor = await context.newPage();
  await visitor.goto(pathToFileURL(file).href);
  await settle(visitor);
  const count = visitor.locator(".count strong");
  await visitor.locator('fieldset[data-key="f-kind"] label', { hasText: "Parasol" }).click();
  await expect(count).toHaveText("7");
  await visitor.locator('fieldset[data-key="f-condition"] label', { hasText: "Holes" }).click();
  await expect(count).not.toHaveText("7");
  const both = await count.textContent();
  await visitor.goBack();
  await expect(count).toHaveText("7");
  await expect(visitor.locator('fieldset[data-key="f-condition"] input:checked')).toHaveCount(0);
  await visitor.goForward();
  await expect(count).toHaveText(both ?? "");
  // Letters are no steps, or "Back" would go through a word sign by sign.
  await visitor.locator("#q").fill("a");
  await visitor.locator("#q").fill("ab");
  await visitor.locator("#q").fill("");
  await visitor.goBack();
  await expect(count).toHaveText("7");
  await visitor.goBack();
  await expect(count).toHaveText("60");

  await expect(visitor).toHaveTitle("Museum of Lost Umbrellas");
  await visitor.locator(".card .title a").first().click();
  await expect(visitor).toHaveTitle("Pocket Storm | Museum of Lost Umbrellas");
  await visitor.locator(".entry .keep").click();
  await visitor.locator(".mine").click();
  await expect(visitor).toHaveTitle("Shortlist | Museum of Lost Umbrellas");
  await visitor.goBack();
  await expect(visitor).toHaveTitle("Pocket Storm | Museum of Lost Umbrellas");
  // A filter that is set says which column it belongs to.
  await visitor.goto(`${pathToFileURL(file).href}#kind=Parasol&condition=Holes`);
  await expect(visitor.locator(".set li").first()).toHaveText("Kind: Parasol");
});

test("a table that is wider than a phone shows that it goes on", async ({ page, context }) => {
  await openEditor(page);
  const { file } = await download(page);
  const visitor = await context.newPage();
  await visitor.setViewportSize(sizes.phone);
  await visitor.goto(`${pathToFileURL(file).href}#view=table`);
  await settle(visitor);
  const frame = visitor.locator(".frame");
  await expect(frame).toHaveAttribute("data-more", "");
  // A shadow where the table goes under the column that stays. Cells of such a table cast none by themselves.
  const shadow = () => frame.locator("td[data-as=keep]").first().evaluate((cell) => getComputedStyle(cell, "::before").backgroundImage);
  expect(await shadow()).toContain("gradient");
  await shoot(visitor, "page-phone-table-more");
  await frame.evaluate((one) => one.scrollTo({ left: one.scrollWidth, behavior: "instant" }));
  await expect(frame).not.toHaveAttribute("data-more");
  expect(await shadow()).toBe("none");
  await shoot(visitor, "page-phone-table-end");
});

test("the address of the wall and its link open this design for everybody", async ({ page, context }) => {
  await page.goto("/");
  await settle(page);
  // Nobody has asked for anything yet, so the address stays short.
  expect(new URL(page.url()).search).toBe("");
  await page.getByRole("textbox", { name: "Search all fields" }).fill("rain");
  await expect.poll(() => page.url()).toContain("/?look=new#q=rain");
  await page.getByRole("button", { name: "Copy link" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(`${new URL(page.url()).origin}/?look=new#q=rain&entry=professor-duck`);
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.locator("[data-search-field]")).toHaveValue("rain");
  await expect(friend.locator(".turned h3")).toHaveText("Professor Duck");
  await expect.poll(() => friend.url()).toContain("?look=new#");
  // What else stands in the address stays in it, and a wall without a search needs no design.
  await friend.goto("/?from=letter#q=rain");
  await expect.poll(() => friend.url()).toContain("/?from=letter&look=new#q=rain");
  await friend.getByRole("textbox", { name: "Search all fields" }).fill("");
  await expect.poll(() => new URL(friend.url()).search + new URL(friend.url()).hash).toBe("?from=letter");
  await friend.close();
});

test("a value on the turned card leads to its cards on the wall", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const value = page.locator(".turned dd button").first();
  const words = await value.textContent();
  await value.press("Enter");
  // Eye and keyboard are where the answer is.
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest("#wall")?.contains(document.activeElement) && document.activeElement?.matches("[data-strip]")))).toBe(true);
  await expect(page.locator('.asking-tabs button[aria-pressed="true"]').or(page.locator(".drawer[data-open] .holder-name")).first()).toContainText(words ?? "");
  await page.keyboard.press("Enter");
  await expect(page.locator(".turned")).toBeFocused();
});

test("work from the version of 22 December opens as it was left", async ({ page, context }) => {
  const kept = JSON.parse(readFileSync("e2e/draft-22-december.json", "utf8"));
  // That version made the store in this shape.
  await page.route("**/nothing-here-yet", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Empty</title>" }));
  await page.goto("/nothing-here-yet");
  await page.evaluate(
    (records) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("loadout", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("drafts");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const work = open.result.transaction("drafts", "readwrite");
          for (const [key, value] of Object.entries(records)) work.objectStore("drafts").put(value, key);
          work.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    kept,
  );
  const problems = watch(page);
  await page.goto("/editor/");
  await settle(page);
  await expect(portal(page).locator(".site")).toHaveText("The old harbour");
  await expect(portal(page)).toHaveAttribute("data-look", "exhibition");
  // One of its three rows was a draft, and stays one.
  await expect(portal(page).locator(".card .title")).toHaveText(["Morning Star", "Grey Heron"]);
  expect(await colours(page)).toEqual({ "Morning Star": [4, 1, 1], "Grey Heron": [1, 3, 2] });
  await expect(group(page, "hidden").locator(".strip")).toContainText("Skipper mail");
  await drawer(page, "Data").click();
  await expect(page.locator(".undecided")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bring back old shelf.csv" })).toBeVisible();
  const first = await download(page);
  // Under this name browsers of visitors keep their shortlists. It is the one that version wrote into its pages.
  expect(dataIn(first.html).id).toBe("1g4x5ck");
  expect(inside(first.html)).not.toMatch(/Little Auk|example\.org|Skipper/);
  await drawer(page, "Design").click();
  await page.getByLabel("Website title").fill("The new harbour");
  await expect(portal(page).locator(".site")).toHaveText("The new harbour");
  const second = await download(page);
  expect(dataIn(second.html).id, "a new title does not empty the shortlists").toBe("1g4x5ck");
  // The next version of its table still knows what goes out.
  await openFile(page, csv("harbour boats 2.csv", ["Boat,Type,Built,Status,Photo,Skipper mail", "Morning Star,Ketch,1951,public,morning.png,ada@example.org", "Little Auk,Dinghy,1988,draft,auk.png,bo@example.org", "Grey Heron,Ketch,1964,public,heron.png,cy@example.org", "Pelican,Ketch,2011,secret,,gil@example.org"]));
  await page.getByRole("dialog", { name: /What is new in/ }).getByRole("button", { name: "Use this version" }).click();
  await expect(portal(page).locator(".card .title")).toHaveText(["Morning Star", "Grey Heron"]);
  expect(problems).toEqual([]);
  await context.close();
});

// What people do here, from the first search on the home page to the finished
// file, which is opened and used like a visitor would.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { type Download, expect, type Locator, type Page, test } from "@playwright/test";
import * as XLSX from "xlsx";
import { longWords, speak } from "./long-words";
import { png, type Sample } from "./samples";
import { overflow, settle, shoot, sizes, watch } from "./site";

const csv = (name: string, lines: string[]): Sample => ({ name, mimeType: "text/csv", buffer: Buffer.from(`${lines.join("\n")}\n`) });
const boats = csv("harbour boats.csv", [
  "Boat,Type,Built,Length,Colours,Note,Skipper mail",
  "Morning Star,Ketch,1951,14.2 m,\"red, white\",Leaks a little,ada@example.org",
  "Little Auk,Dinghy,1988,3.1 m,blue,Rows better than it sails,bo@example.org",
  "Grey Heron,Ketch,1964,12.8 m,\"grey, white\",Never late,cy@example.org",
  "Old Pretender,Cutter,1939,16.0 m,black,Rebuilt twice,di@example.org",
  "Saltwater Sue,Dinghy,2003,2.9 m,\"red, blue\",Smells of paint,ed@example.org",
  "Two Brothers,Cutter,1972,11.5 m,green,Three owners,flo@example.org",
]);

const portal = (page: Page) => page.locator(".dp");
const drawer = (page: Page, name: string) => page.locator(".chest-face", { hasText: name });

async function openEditor(page: Page): Promise<void> {
  await page.goto("/editor/");
  await settle(page);
  await expect(portal(page).locator(".card").first()).toBeVisible();
}
async function openFile(page: Page, sample: Sample): Promise<void> {
  await page.locator('input[type="file"][accept*=".csv"][multiple]').first().setInputFiles(sample);
}
async function download(page: Page): Promise<{ html: string; name: string; file: string }> {
  const [saved]: [Download, void] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download page/ }).click()]);
  return keep(saved);
}
async function keep(saved: Download) {
  const name = saved.suggestedFilename();
  const folder = path.join("e2e/.results", "downloads", `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(folder, { recursive: true });
  const file = path.resolve(folder, name);
  await saved.saveAs(file);
  return { name, file, html: readFileSync(file, "utf8") };
}
/** The title of the work that is stored in this browser. */
const storedTitle = (page: Page) => () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("loadout");
        open.onsuccess = () => {
          const draft = open.result.transaction("drafts").objectStore("drafts").get("editor");
          draft.onsuccess = () => {
            open.result.close();
            resolve(draft.result?.value.settings.title);
          };
        };
      }),
  );
const serious = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return violations.filter(({ impact }) => impact === "serious" || impact === "critical").map((found) => `${found.id}: ${found.nodes.slice(0, 3).map((node) => `${node.target.join(" ")} ${node.any[0]?.message ?? ""}`).join(" | ")}`);
};

/* The home page */

test("the wall of drawers finds, filters and changes with its table", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/");
  await settle(page);
  // It opens with something in it: ten yellow umbrellas in six of eight drawers.
  await expect(page.locator(".tally")).toContainText("10 / 60");
  await expect(page.locator(".drawer[data-open]")).toHaveCount(6);

  const search = page.getByRole("textbox", { name: "Search all fields" });
  await search.fill("rain");
  await expect(page.locator(".cave mark").first()).toHaveText(/rain/i);
  await settle(page, 400);
  await shoot(page, "home-search-rain");
  await page.getByRole("button", { name: "Clear", exact: true }).press("Enter");
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await page.locator(".asking-tabs button", { hasText: "Holes" }).click();
  await page.locator(".asking-tabs button", { hasText: "Inside out" }).click();
  await expect(page.locator(".tally")).toContainText("14 / 60");
  const from = page.getByRole("spinbutton", { name: "From" });
  await from.fill("1980");
  await from.press("Enter");
  await expect(page.locator(".tally strong")).not.toHaveText("14");
  await expect.poll(() => decodeURIComponent(page.url())).toContain("condition=");
  await shoot(page, "home-filters");
  // A step with the arrow keys counts at once, and nobody is thrown out of the field.
  await from.press("ArrowUp");
  await from.press("ArrowUp");
  await expect(from).toHaveValue("1982");
  await expect(from).toBeFocused();
  await expect.poll(() => page.url()).toContain("year=1982..");
  // "From" ends where "To" stands.
  await page.getByRole("spinbutton", { name: "To", exact: true }).fill("1985");
  await page.getByRole("spinbutton", { name: "To", exact: true }).press("Enter");
  await from.fill("1999");
  await from.press("Enter");
  await expect(from).toHaveValue("1985");
  await expect.poll(() => page.url()).toContain("year=1985..1985");
  // A button that has done all there was to do keeps the keyboard.
  const clear = page.getByRole("button", { name: "Clear filters" });
  await clear.press("Enter");
  await expect(page.locator(".tally")).toContainText("60 / 60");
  await expect(clear).toBeDisabled();
  await expect(clear).toBeFocused();

  // Sorting opens all drawers. The longest umbrella stands in front, and its length on the card.
  const sort = page.locator(".asking-sort select");
  await sort.selectOption({ label: "Length, descending" });
  await expect(page.locator(".drawer[data-open]")).toHaveCount(8);
  await expect(page.locator(".drawer", { hasText: "Storm umbrella" }).locator(".cave a").first()).toContainText("112 cm");
  await settle(page, 500);
  await shoot(page, "home-sorted");
  await sort.selectOption("");
  await expect(page.locator(".drawer[data-open]")).toHaveCount(0);

  // The same collection as cells. A changed cell is a changed card.
  await search.fill("frog");
  await expect(page.locator(".tally")).toContainText("1 / 60");
  await page.locator(".doors button", { hasText: "Spreadsheet" }).click();
  await settle(page, 500);
  const cell = page.locator('.raw input[value="Frog Captain"]');
  await expect(cell).toBeInViewport();
  await shoot(page, "home-spreadsheet");
  await cell.fill("Frog Admiral");
  await expect(page.locator(".undo-cells")).toBeEnabled();
  await page.locator(".doors button", { hasText: "Drawers" }).click();
  await expect(page.locator(".cave strong", { hasText: "Frog Admiral" })).toBeVisible();

  // The state goes along into the editor.
  await page.getByRole("button", { name: "Open this collection in the editor" }).click();
  await page.waitForURL("**/editor/");
  await expect(portal(page).locator(".card")).toHaveCount(1);
  await expect(portal(page).locator(".card .title")).toHaveText("Frog Admiral");
  await expect(portal(page).locator("#q")).toHaveValue("frog");
  expect(problems).toEqual([]);
});

test("a kind that somebody makes up finds a place in the last drawer", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.getByRole("textbox", { name: "Search all fields" }).fill("");
  await page.locator(".doors button", { hasText: "Spreadsheet" }).click();
  await page.getByRole("textbox", { name: "Kind, 61", exact: true }).fill("Umbrella hat");
  await page.locator(".doors button", { hasText: "Drawers" }).click();
  await expect(page.locator(".drawer")).toHaveCount(8);
  await expect(page.locator(".drawer .holder-name").last()).toContainText(", Umbrella hat");
  const inside = await page.locator(".drawer .holder-count").allTextContents();
  expect(inside.reduce((sum, count) => sum + Number(count), 0)).toBe(60);
  await expect(page.locator(".by select option:checked")).toHaveText("Kind");
});

test("the wall works with the keyboard alone", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.keyboard.press("/");
  await expect(page.locator("[data-search-field]")).toBeFocused();
  await page.keyboard.type("lighthouse");
  await expect(page.locator(".tally")).not.toContainText("10 / 60");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const name = await page.evaluate(() => document.activeElement?.querySelector("strong")?.textContent);
  expect(name).toBeTruthy();
  await page.keyboard.press("Enter");
  await expect(page.locator(".turned")).toBeFocused();
  await expect(page.locator(".turned h3")).toHaveText(name ?? "");
  await settle(page, 600);
  await shoot(page, "home-card-on-desk");
  // On to the next card of the same search.
  const ahead = page.locator(".desk-foot .leaf").last();
  await ahead.press("Enter");
  await expect(page.locator(".turned h3")).not.toHaveText(name ?? "");
  // At the last card the button goes away, and the keyboard goes on at the card.
  await expect(async () => {
    if (await ahead.isEnabled()) await ahead.press("Enter");
    await expect(ahead).toBeDisabled({ timeout: 100 });
  }).toPass();
  await expect(page.locator(".turned")).toBeFocused();
});

test("the wall on a phone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: sizes.phone, hasTouch: true, isMobile: true, baseURL });
  const page = await context.newPage();
  const problems = watch(page);
  await page.goto("/");
  await settle(page);
  await page.locator("[data-search-field]").fill("tram");
  await expect(page.locator(".drawer[data-open]").first()).toBeVisible();
  await page.locator(".wall").evaluate((wall) => wall.scrollIntoView());
  await settle(page, 500);
  await shoot(page, "home-phone-search");
  await page.locator(".cave a").first().tap();
  await expect(page.locator(".turned")).toBeInViewport();
  expect(await overflow(page)).toEqual([]);
  expect(problems).toEqual([]);
  await context.close();
});

test("the finished file on the home page keeps the secret", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const file = page.locator("iframe");
  await file.scrollIntoViewIfNeeded();
  await expect(page.locator(".finished-size strong")).toHaveText(/\d/, { timeout: 20_000 });
  await expect(page.locator(".finished-probe output")).toHaveText("0 times");
  await page.locator("#probe").fill("Tram 9");
  await expect(page.locator(".finished-probe output")).not.toHaveText("0 times");
  await expect(page.frameLocator("iframe").locator(".card").first()).toBeVisible();
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download this file" }).click()]);
  const { html } = await keep(saved);
  for (const secret of ["Casimir Pell", "Miss Quill", "Ida Nox", "Handed in by"]) expect(html).not.toContain(secret);
  expect(html).toContain("Professor Duck");
  expect(html).not.toMatch(/(?:src|href)=["']?https?:/);
});

test("the layout holds between the usual sizes", async ({ page }) => {
  for (const [name, width, height] of [["wide", 1920, 1000], ["laptop", 1280, 720], ["small", 1024, 768], ["narrow", 360, 740]] as const) {
    await page.setViewportSize({ width, height });
    for (const [route, title] of [["/", "home"], ["/editor/", "editor"]] as const) {
      await page.goto(route);
      await settle(page, 500);
      expect(await overflow(page), `${title} at ${width}`).toEqual([]);
      await shoot(page, `at-${name}-${title}`);
    }
    if (width === 360) continue;
    await page.goto("/");
    await settle(page);
    for (const part of ["desk", "finished", "rack"]) {
      await page.locator(`.${part}`).evaluate((one) => one.scrollIntoView({ behavior: "instant", block: "start" }));
      await settle(page, part === "finished" ? 2500 : 400);
      await shoot(page, `at-${name}-${part}`);
    }
  }
});

test("a shared view of the home page opens in the language it was sent in", async ({ page }) => {
  await speak(page, "de");
  await page.goto(`/?lang=de#farbe=Durchsichtig&zustand=${encodeURIComponent("Löcher")}`);
  await expect(page.locator('.asking-tabs button[aria-pressed="true"]')).toContainText("Löcher");
  await expect(page.locator(".tally strong")).toHaveText("1");
  expect(decodeURIComponent(page.url())).toContain("zustand=Löcher");
});

test("a wrong address ends at an empty drawer", async ({ page }) => {
  await page.goto("/no-such-page/");
  await expect(page.locator("h1")).toHaveText("Page not found");
  await settle(page);
  await shoot(page, "not-found");
  await page.setViewportSize(sizes.phone);
  await shoot(page, "not-found-phone");
  expect(await overflow(page)).toEqual([]);
});

test("the empty drawer at the end takes a table", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.locator(".closing").evaluate((one) => one.scrollIntoView({ behavior: "instant", block: "end" }));
  await settle(page, 300);
  await shoot(page, "home-closing");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Put your table in here" }).click()]);
  await chooser.setFiles(boats);
  await page.waitForURL("**/editor/");
  await expect(portal(page).locator(".site")).toHaveText("Harbour boats");
});

test("everything holds with longer words and from right to left", async ({ page, context }) => {
  test.setTimeout(150_000);
  for (const lang of longWords) {
    await speak(page, lang);
    for (const [name, size] of [["", sizes.desktop], ["-laptop", { width: 1280, height: 720 }], ["-phone", sizes.phone]] as const) {
      await page.setViewportSize(size);
      await page.goto(`/?lang=${lang}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
      await settle(page, 500);
      expect(await overflow(page), `${lang} at ${size.width}`).toEqual([]);
      // The tab of the search card keeps clear of the words above it.
      const [words, tab] = await Promise.all([page.locator(size.width > 860 ? ".opening h1" : ".opening-do").evaluate((one) => {
        const range = document.createRange();
        range.selectNodeContents(one);
        return range.getBoundingClientRect().bottom;
      }), page.locator(".asking-tab").evaluate((one) => one.getBoundingClientRect().top)]);
      expect(tab - words, `air above the search in ${lang} at ${size.width}`).toBeGreaterThan(16);
      // All labels in the cabinet are of one height.
      const heights = await page.locator(".cabinet .holder").evaluateAll((all) => [...new Set(all.map((one) => Math.round(one.getBoundingClientRect().height)))]);
      expect(heights, `labels in ${lang} at ${size.width}`).toHaveLength(1);
      await shoot(page, `home-${lang}${name}`);
    }
  }
  // The editor, and the page that comes out of it with the letters of its own language.
  const letters = { de: "Montagu Slab", ru: "Bitter", ar: "Loadout Script" };
  for (const lang of longWords) {
    await page.setViewportSize(sizes.desktop);
    await page.goto(`/editor/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    await settle(page, 800);
    await page.locator(".strip-name").nth(2).click();
    await shoot(page, `editor-${lang}`);
    await page.locator(".chest-face").nth(1).click();
    await settle(page, 300);
    await shoot(page, `editor-${lang}-page`);
    expect(await overflow(page), `editor in ${lang}`).toEqual([]);
    const [saved] = await Promise.all([page.waitForEvent("download"), page.locator(".export").click()]);
    const { html, file } = await keep(saved);
    expect(html).toContain(`@font-face{font-family:"${letters[lang]}"`);
    const visitor = await context.newPage();
    const problems = watch(visitor);
    for (const [name, size] of [["", sizes.desktop], ["-phone", sizes.phone]] as const) {
      await visitor.setViewportSize(size);
      await visitor.goto(pathToFileURL(file).href);
      await settle(visitor);
      expect(await overflow(visitor), `finished page in ${lang} at ${size.width}`).toEqual([]);
      await shoot(visitor, `page-${lang}${name}`);
    }
    expect(problems).toEqual([]);
    await visitor.close();
    await page.setViewportSize(sizes.phone);
    await page.reload();
    await settle(page, 600);
    await page.locator(".chest-face").first().click();
    await settle(page, 300);
    await shoot(page, `editor-${lang}-phone`);
    expect(await overflow(page), `editor in ${lang} on a phone`).toEqual([]);
  }
});

/* The guide */

test("the guide names the keys as this device does", async ({ page }) => {
  const problems = watch(page);
  const saving = page.locator(".keys div", { hasText: "Download page" }).locator("kbd");
  await page.goto("/guide/");
  await expect(saving).toHaveText(["Ctrl", "S"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "platform", { get: () => "MacIntel" }));
  await page.reload();
  await expect(saving).toHaveText(["⌘", "S"]);
  expect(problems).toEqual([]);
});

/* The editor */

test("edits, undoes, saves and finds the draft again", async ({ page }) => {
  const problems = watch(page);
  await openEditor(page);
  await shoot(page, "editor-sample");
  await drawer(page, "Design").click();
  const title = page.getByLabel("Website title");
  await title.fill("Lost and dry");
  await expect(portal(page).locator(".site")).toHaveText("Lost and dry");
  await page.locator("body").press("ControlOrMeta+z");
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");
  await page.locator("body").press("ControlOrMeta+y");
  await expect(portal(page).locator(".site")).toHaveText("Lost and dry");
  // The same with the button. It keeps the keyboard, though it has nothing left to do.
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await undo.press("Enter");
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");
  await expect(undo).toBeDisabled();
  await expect(undo).toHaveAccessibleDescription("Nothing to undo");
  await expect(undo).toBeFocused();
  await page.getByRole("button", { name: "Redo", exact: true }).press("Enter");
  await expect(portal(page).locator(".site")).toHaveText("Lost and dry");
  await page.locator(".looks label", { hasText: "Exhibition" }).click();
  await expect(portal(page)).toHaveAttribute("data-look", "exhibition");
  await settle(page, 300);
  await shoot(page, "editor-exhibition");
  await page.locator(".looks label", { hasText: "Ledger" }).click();
  await settle(page, 300);
  await shoot(page, "editor-ledger");

  const { html, name } = await download(page);
  expect(name).toBe("Lost and dry.html");
  expect(html).toContain("<title>Lost and dry</title>");
  expect(html).toContain('data-look="ledger"');
  expect(html).not.toContain("Casimir Pell");
  // Its typefaces are inside, and only those that this page needs.
  expect(html).toContain('@font-face{font-family:"Montagu Slab"');
  expect(html).toContain('@font-face{font-family:"Radio Canada Big"');
  expect(html).not.toContain('@font-face{font-family:"Bitter"');
  await expect(page.locator(".k-toast", { hasText: "Saved Lost and dry.html" })).toBeVisible();
  await settle(page, 400);
  await shoot(page, "editor-saved");

  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(portal(page).locator(".site")).toHaveText("Lost and dry");
  await expect(portal(page)).toHaveAttribute("data-look", "ledger");

  // The same work is listed on the privacy page, and can be cleared there.
  await page.goto("/privacy/");
  await expect(page.locator(".kept-here strong")).toHaveText("Lost and dry");
  const clear = page.getByRole("button", { name: "Clear saved work" });
  await clear.press("Enter");
  await expect(page.locator(".kept-here")).toContainText("Cleared.");
  await expect(clear).toBeDisabled();
  await expect(clear).toBeFocused();
  await page.goto("/editor/");
  await settle(page);
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");
  expect(problems).toEqual([]);
});

test("a change that was undone stays undone after the next visit", async ({ page }) => {
  await openEditor(page);
  await drawer(page, "Design").click();
  await page.getByLabel("Website title").fill("Lost and dry");
  await expect.poll(storedTitle(page)).toBe("Lost and dry");
  await drawer(page, "Data").click();
  await expect(page.getByText(/^Saved on this device at/)).toBeVisible();
  await page.locator("body").press("ControlOrMeta+z");
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");
  await expect.poll(storedTitle(page)).toBe("Museum of Lost Umbrellas");
  await page.reload();
  await settle(page, 600);
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");
});

test("columns move by mouse, by key and by list", async ({ page }) => {
  await openEditor(page);
  const strip = (name: string) => page.locator(".strip:not(.ghost)", { hasText: name }).first();
  const group = (role: string) => page.locator(`.columns section[data-role="${role}"]`);
  await expect(group("hidden").locator(".strip")).toHaveCount(1);
  await expect(strip("Handed in by")).toContainText("Looks private");

  // Drag "Note" from the texts to the hidden ones.
  await strip("Handed in by").scrollIntoViewIfNeeded();
  const from = await group("text").locator(".strip-name").first().boundingBox();
  const to = await strip("Handed in by").boundingBox();
  if (!from || !to) throw new Error("not on screen");
  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 10, { steps: 8 });
  await expect(page.locator(".ghost")).toBeVisible();
  await settle(page, 200);
  await shoot(page, "editor-dragging");
  await page.mouse.up();
  await expect(group("hidden").locator(".strip")).toHaveCount(2);
  await expect(page.locator(".ghost")).toHaveCount(0);

  // With the keys: "Year" climbs from the numbers into the categories.
  await expect(portal(page).locator('fieldset[data-key="r-year"]')).toBeVisible();
  await page.getByRole("button", { name: "Move Year" }).focus();
  await page.keyboard.press("ArrowUp");
  await expect(group("category").locator(".strip", { hasText: "Year" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Move Year" })).toBeFocused();
  await expect(portal(page).locator('fieldset[data-key="f-year"]')).toBeVisible();

  // With the list, and a name of its own for visitors.
  await group("category").locator(".strip-name", { hasText: "Found at" }).click();
  await page.getByLabel("Name for visitors").fill("Left at");
  await expect(portal(page).locator("legend", { hasText: "Left at" })).toBeVisible();
  await shoot(page, "editor-column-options");
  await page.getByLabel("Use as").selectOption("hidden");
  await expect(portal(page).locator("legend", { hasText: "Left at" })).toHaveCount(0);
  // The strip stands in another group now, and the keyboard with it.
  await expect(group("hidden").getByLabel("Use as")).toBeFocused();
  await page.locator("body").press("ControlOrMeta+z");
  await expect(portal(page).locator("legend", { hasText: "Left at" })).toBeVisible();
});

test("opens a table, takes cells, pictures and the next version", async ({ page }) => {
  const problems = watch(page);
  await openEditor(page);
  await openFile(page, boats);
  await expect(portal(page).locator(".site")).toHaveText("Harbour boats");
  await expect(portal(page).locator(".card")).toHaveCount(6);
  // Mail addresses start hidden, units and lists are understood.
  await expect(page.locator('.columns [data-role="hidden"] .strip')).toContainText("Skipper mail");
  await expect(portal(page).locator('fieldset[data-key="f-colours"] .value', { hasText: "red" }).locator("b")).toHaveText("2");
  await expect(portal(page).locator('fieldset[data-key="r-length"]')).toBeVisible();

  // A cell changed in the table changes the card.
  await page.locator(".tools-doors button", { hasText: "Table" }).click();
  await settle(page, 200);
  await shoot(page, "editor-table");
  await page.getByRole("textbox", { name: "Boat, row 3" }).fill("Little Awk");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Boat, row 4" })).toBeFocused();
  // The last row goes and comes back. The keyboard goes on in the row above.
  await page.getByRole("button", { name: "Delete row 7" }).press("Enter");
  await expect(page.getByRole("button", { name: "Delete row 7" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete row 6" })).toBeFocused();
  await page.locator("body").press("ControlOrMeta+z");
  await expect(page.getByRole("button", { name: "Delete row 7" })).toHaveCount(1);
  await page.locator(".tools-doors button", { hasText: "Page" }).click();
  await expect(portal(page).locator(".title", { hasText: "Little Awk" })).toBeVisible();

  // Pictures named like the entries find their places without a column.
  await drawer(page, "Data").click();
  await page.locator('input[type="file"][accept^="image"]').setInputFiles([png(900, 600, undefined, "Grey Heron.png"), png(400, 400, (x, y) => [40, (x * 200) / 400, (y * 220) / 400, 255], "two-brothers.png")]);
  await expect(page.locator(".k-toast", { hasText: "2 pictures taken in" })).toBeVisible();
  await expect(portal(page).locator(".card img.picture")).toHaveCount(2);
  await settle(page, 400);
  await shoot(page, "editor-pictures");

  // The next version: one new, one changed, one gone.
  const next = csv("harbour boats 2.csv", boats.buffer.toString().trim().split("\n").filter((line) => !line.startsWith("Old Pretender")).map((line) => line.replace("Little Auk", "Little Awk").replace("Never late", "Late once")).concat("Pelican,Ketch,2011,13.0 m,yellow,New in June,gil@example.org"));
  await openFile(page, next);
  const dialog = page.getByRole("dialog", { name: /What is new in/ });
  await expect(dialog).toBeVisible();
  // Messages from before do not lie on its buttons.
  await expect(page.locator(".k-toast")).toHaveCount(0);
  await expect(dialog.locator(".parts button").nth(0)).toContainText("1");
  await expect(dialog.locator(".parts button").nth(2)).toContainText("1");
  await dialog.locator(".parts button").nth(1).click();
  await expect(dialog.locator("ins", { hasText: "Late once" })).toBeVisible();
  await shoot(page, "editor-versions");
  expect(await serious(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Use this version" }).click();
  await expect(portal(page).locator(".title", { hasText: "Pelican" })).toBeVisible();
  await expect(portal(page).locator(".new")).toHaveCount(1);
  const marks = page.getByRole("checkbox", { name: "Mark 1 entry as new" });
  await marks.uncheck();
  await expect(portal(page).locator(".new")).toHaveCount(0);
  await marks.check();
  await expect(portal(page).locator(".new")).toHaveCount(1);
  await expect(portal(page).locator(".title", { hasText: "Old Pretender" })).toHaveCount(0);
  await expect(portal(page).locator(".card img.picture")).toHaveCount(2);

  // Only some rows go out.
  await page.getByLabel("Publish rows").selectOption({ label: "Choose by Type" });
  await page.locator(".ticks.many label", { hasText: "Ketch" }).click();
  await expect(portal(page).locator(".card")).toHaveCount(3);
  const { html } = await download(page);
  expect(html).not.toContain("Morning Star");
  expect(html).not.toContain("example.org");
  expect(html).toContain("Little Awk");
  expect(problems).toEqual([]);
});

test("reads a workbook with dates and changes the worksheet", async ({ page }) => {
  await openEditor(page);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Cover page"]]), "Cover");
  const trips = XLSX.utils.aoa_to_sheet([["Trip", "Day", "Guests"], ["Islands", new Date(Date.UTC(2025, 2, 4)), 12], ["Night sail", new Date(Date.UTC(2025, 6, 19)), 8], ["Seals", new Date(Date.UTC(2026, 4, 2)), 15]], { cellDates: true });
  XLSX.utils.book_append_sheet(book, trips, "Trips");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Guest", "Shoes"], ["Ann", "wet"], ["Bob", "dry"]]), "Guests");
  await openFile(page, { name: "season.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: XLSX.write(book, { type: "buffer", bookType: "xlsx" }) });
  await expect(portal(page).locator(".site")).toHaveText("Season");
  await expect(portal(page).locator('fieldset[data-key="r-day"] input[type="date"]').first()).toHaveValue("2025-03-04");
  await portal(page).locator(".views a", { hasText: "Timeline" }).click();
  await expect(portal(page).locator(".period").first()).toHaveText("March 2025");
  await drawer(page, "Data").click();
  await page.getByLabel("Worksheet").selectOption("Guests");
  await expect(portal(page).locator(".title", { hasText: "Ann" })).toBeVisible();

  // Another table comes and goes again. The worksheets are still those of the first one.
  await openFile(page, boats);
  await expect(portal(page).locator(".site")).toHaveText("Harbour boats");
  await expect(page.getByLabel("Worksheet")).toHaveCount(0);
  await page.locator("body").press("ControlOrMeta+z");
  await expect(portal(page).locator(".title", { hasText: "Ann" })).toBeVisible();
  await page.getByLabel("Worksheet").selectOption("Trips");
  await expect(portal(page).locator(".title", { hasText: "Night sail" })).toBeVisible();
});

test("a limit can be typed and stepped, and the keyboard stays in its field", async ({ page, context }) => {
  await openEditor(page);
  await openFile(page, csv("night boats.csv", ["Trip,Day,Seats", "Islands,2025-03-04,40", "Night sail,2025-07-19,81", "Fog horns,2025-11-30,120", "Seals,2026-05-02,65"]));
  await expect(portal(page).locator(".site")).toHaveText("Night boats");
  const { file } = await download(page);
  const visitor = await context.newPage();
  const problems = watch(visitor);
  await visitor.goto(pathToFileURL(file).href);
  await settle(visitor);
  const count = visitor.locator(".count strong");
  const field = (key: string, name: string) => visitor.locator(`fieldset[data-key="r-${key}"] label`, { hasText: name }).locator("input");

  const seats = field("seats", "From");
  await seats.fill("64");
  await seats.press("Enter");
  await expect(count).toHaveText("3");
  await seats.press("ArrowUp");
  await expect(count).toHaveText("3");
  await seats.press("ArrowUp");
  await expect(count).toHaveText("2");
  await expect(seats).toHaveValue("66");
  await expect(seats).toBeFocused();
  // More than there is: the field says what counts.
  await seats.fill("900");
  await seats.press("Enter");
  await expect(seats).toHaveValue("120");
  await expect(count).toHaveText("1");
  await seats.fill("");
  await seats.press("Enter");
  await expect(seats).toHaveValue("40");
  await expect(count).toHaveText("4");

  // A date is one after its first digit already. Nevertheless all of them get in.
  const day = field("day", "From");
  await day.focus();
  await visitor.keyboard.type("07202025");
  await expect(day).toHaveValue("2025-07-20");
  await expect(day).toBeFocused();
  await expect(count).toHaveText("2");
  await visitor.keyboard.press("ArrowUp");
  await expect(day).toHaveValue("2026-07-20");
  await expect(count).toHaveText("1");
  await visitor.locator("#q").focus();
  await expect(day).toHaveValue("2026-05-02");
  expect(problems).toEqual([]);
});

test("a table of one's own is put aside, comes back and can be cleared", async ({ page }) => {
  await openEditor(page);
  await openFile(page, boats);
  await expect(portal(page).locator(".site")).toHaveText("Harbour boats");
  await drawer(page, "Data").click();
  await page.getByRole("button", { name: "Use sample data" }).press("Enter");
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");
  // That button is gone. The keyboard goes on beside it.
  const back = page.getByRole("button", { name: "Bring back harbour boats.csv" });
  await expect(back).toBeFocused();
  await back.press("Enter");
  await expect(portal(page).locator(".site")).toHaveText("Harbour boats");
  await expect(back).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Use sample data" })).toBeFocused();
  await page.getByRole("button", { name: "Use sample data" }).click();
  await expect(back).toBeVisible();

  // What waits is listed as well, not only what is open.
  await page.goto("/privacy/");
  await expect(page.locator(".kept-here strong")).toHaveText("Harbour boats");
  await settle(page);
  await page.locator(".kept-here").scrollIntoViewIfNeeded();
  await shoot(page, "privacy-kept");
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.locator(".kept-here")).toContainText("Cleared.");
  await page.goto("/editor/");
  await settle(page);
  await drawer(page, "Data").click();
  await expect(page.getByRole("button", { name: "Open a spreadsheet" }).last()).toBeVisible();
  await expect(back).toHaveCount(0);
});

test("a file that arrives early does not lose against the draft of the last visit", async ({ page }) => {
  await openEditor(page);
  await drawer(page, "Design").click();
  await page.getByLabel("Website title").fill("Lost and dry");
  await expect.poll(storedTitle(page)).toBe("Lost and dry");
  // A slow disk: the page is ready long before the storage answers.
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    const success = Object.getOwnPropertyDescriptor(IDBRequest.prototype, "onsuccess");
    IDBFactory.prototype.open = function (...given) {
      const request = open.apply(this, given);
      Object.defineProperty(request, "onsuccess", { set: (answer: (event: Event) => void) => success?.set?.call(request, (event: Event) => setTimeout(() => answer.call(request, event), 4000)) });
      return request;
    };
  });
  await page.goto("/editor/");
  await settle(page, 0);
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");
  await openFile(page, boats);
  await expect(portal(page).locator(".site")).toHaveText("Harbour boats");
  await page.locator("body").press("ControlOrMeta+z");
  await expect(portal(page).locator(".site")).toHaveText("Lost and dry");
});

test("a dropped folder brings its table and its pictures", async ({ page }) => {
  await openEditor(page);
  let folder = mkdtempSync(path.join(tmpdir(), "harbour-"));
  mkdirSync(path.join(folder, "photos", "older"), { recursive: true });
  writeFileSync(path.join(folder, "boats.csv"), boats.buffer);
  writeFileSync(path.join(folder, "photos", "Grey Heron.png"), png(300, 200).buffer);
  writeFileSync(path.join(folder, "photos", "older", "two-brothers.png"), png(200, 200, () => [13, 74, 77, 255]).buffer);
  writeFileSync(path.join(folder, "photos", "licence.txt"), "Licence,Of\nThese pictures,nobody\n");
  const cdp = await page.context().newCDPSession(page);
  const drag = (type: "dragEnter" | "dragOver" | "drop") => cdp.send("Input.dispatchDragEvent", { type, x: 760, y: 480, data: { items: [], files: [folder], dragOperationsMask: 1 } });
  await drag("dragEnter");
  await drag("dragOver");
  await expect(page.locator(".k-veil")).toBeVisible();
  await settle(page, 300);
  await shoot(page, "editor-drop");
  await drag("drop");
  await expect(page.locator(".k-veil")).toHaveCount(0);
  await expect(portal(page).locator(".site")).toHaveText("Boats");
  await expect(portal(page).locator(".card")).toHaveCount(6);
  await expect(portal(page).locator(".card img.picture")).toHaveCount(2);

  // The next folder looks like a new version. Its pictures wait for the answer together with the table.
  folder = mkdtempSync(path.join(tmpdir(), "marina-"));
  writeFileSync(path.join(folder, "marina.csv"), `Marina register\n\n${boats.buffer.toString()}Pelican,Ketch,2011,13.0 m,yellow,New in June,gil@example.org\n`);
  writeFileSync(path.join(folder, "Pelican.png"), png(260, 200).buffer);
  await drag("dragEnter");
  await drag("dragOver");
  await drag("drop");
  const dialog = page.getByRole("dialog", { name: /What is new in/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Open as another catalogue" }).click();
  // The line above the headings is the title.
  await expect(portal(page).locator(".site")).toHaveText("Marina register");
  await expect(portal(page).locator(".card")).toHaveCount(7);
  await expect(portal(page).locator(".card img.picture")).toHaveCount(1);
});

test("pictures at web addresses are fetched into the file, and a slow site can be given up", async ({ page }) => {
  const photo = (shade: number) => png(640, 420, (x, y) => [shade, (x * 160) / 640, (y * 200) / 420, 255]).buffer;
  const open = { "access-control-allow-origin": "*" };
  // One site lets others read its pictures, one shows them only, and one never answers.
  await page.route("https://open.example/**", (route) => route.fulfill({ contentType: "image/png", headers: open, body: photo(route.request().url().length * 4) }));
  await page.route("https://closed.example/**", (route) => route.fulfill({ contentType: "image/png", headers: { "access-control-allow-origin": "https://closed.example" }, body: photo(40) }));
  await page.route("https://slow.example/**", () => undefined);
  await openEditor(page);
  await openFile(page, csv("lighthouses.csv", ["Lighthouse,Coast,Photo", "Tall Meg,North,https://open.example/meg.png", "Old Stump,North,https://open.example/old-stump.png", "Grumpy,South,https://closed.example/grumpy.png"]));
  await expect(portal(page).locator(".site")).toHaveText("Lighthouses");
  await drawer(page, "Data").click();
  const fetchAll = page.getByRole("button", { name: "Fetch them into the file" });
  await fetchAll.click();
  await expect(page.locator(".k-toast", { hasText: "1 picture stays on the web." })).toBeVisible();
  await settle(page, 400);
  await shoot(page, "editor-fetched");
  const { html } = await download(page);
  expect(html.match(/data:image\/(?:webp|png|jpeg);base64/g)).toHaveLength(2);
  expect(html).toContain("https://closed.example/grumpy.png");
  expect(html).not.toContain("open.example");

  await openFile(page, csv("piers.csv", ["Pier,Length,Seen from", "West Pier,320 m,https://open.example/west.png", "Pier of Sighs,41 m,https://slow.example/sighs.png"]));
  await expect(portal(page).locator(".site")).toHaveText("Piers");
  await fetchAll.click();
  const busy = page.locator(".busy");
  await expect(busy).toContainText("1 / 2");
  await expect(fetchAll).toBeDisabled();
  await settle(page, 600);
  await shoot(page, "editor-busy");
  await page.setViewportSize(sizes.phone);
  await settle(page, 300);
  await shoot(page, "editor-busy-phone");
  await busy.getByRole("button", { name: "Cancel" }).click();
  await expect(busy).toHaveCount(0);
  // What had arrived by then stays.
  await expect(portal(page).locator('.card img.picture[src^="data:"]')).toHaveCount(1);
});

test("says what is wrong with a file and keeps the table that is open", async ({ page }) => {
  await openEditor(page);
  await openFile(page, csv("empty.csv", [""]));
  await expect(page.locator(".k-toast")).toBeVisible();
  await openFile(page, { name: "broken.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("PK\u0003\u0004 and then the disk was full") });
  await expect(page.locator(".k-toast").last()).toContainText("broken.xlsx");
  await expect(page.locator(".k-toast").last()).toContainText("This file does not look like a workbook.");
  await settle(page, 400);
  await shoot(page, "editor-error");
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");

  // Pasted cells: the button waits for a second line.
  await page.getByRole("button", { name: "Paste cells" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Paste a table" });
  await expect(dialog.getByRole("button", { name: "Use table" })).toBeDisabled();
  // What is wrong with them stands beside the button until they are changed.
  await dialog.getByRole("textbox").fill('Tree,Height\n"Old oak,21');
  await dialog.getByRole("button", { name: "Use table" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Close the quoted field before importing the table.");
  await expect(page.locator(".k-toast")).toHaveCount(0);
  await shoot(page, "editor-paste-error");
  await dialog.getByRole("textbox").fill("Tree\tHeight\nOld oak\t21\nThin birch\t14\nThe pine\t33");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await shoot(page, "editor-paste");
  await dialog.getByRole("button", { name: "Use table" }).click();
  await expect(portal(page).locator(".card")).toHaveCount(3);
});

test("the editor on a phone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: sizes.phone, hasTouch: true, isMobile: true, baseURL, acceptDownloads: true });
  const page = await context.newPage();
  const problems = watch(page);
  await openEditor(page);
  await shoot(page, "editor-phone");
  await drawer(page, "Columns").tap();
  await settle(page, 300);
  await shoot(page, "editor-phone-columns");
  await drawer(page, "Design").tap();
  await page.getByLabel("Website title").fill("Pocket museum");
  await expect(portal(page).locator(".site")).toHaveText("Pocket museum");
  await settle(page, 300);
  await shoot(page, "editor-phone-page");
  await drawer(page, "Design").tap();
  await page.getByRole("button", { name: "Undo" }).tap();
  await expect(portal(page).locator(".site")).toHaveText("Museum of Lost Umbrellas");
  await page.getByRole("button", { name: "Redo" }).tap();
  const { html } = await download(page);
  expect(html).toContain("<title>Pocket museum</title>");
  expect(await overflow(page)).toEqual([]);
  // The message about it stands above the bar and covers no button.
  await expect(page.locator(".k-toast").last()).toContainText("Pocket museum.html");
  await settle(page, 400);
  await shoot(page, "editor-phone-saved");
  const [message, bar] = await Promise.all([page.locator(".k-toast").last().boundingBox(), page.locator(".export").boundingBox()]);
  expect((message?.y ?? 0) + (message?.height ?? 0)).toBeLessThan(bar?.y ?? 0);
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(portal(page).locator(".site")).toHaveText("Pocket museum");
  expect(problems).toEqual([]);
  await context.close();
});

/* The file itself, opened from the disk */

test("the finished page finds, filters, leafs and keeps", async ({ page, context }) => {
  await openEditor(page);
  const { file } = await download(page);
  const address = pathToFileURL(file).href;
  const visitor = await context.newPage();
  const problems = watch(visitor);
  const asked: string[] = [];
  visitor.on("request", (request) => {
    if (!/^(file|data|blob):/.test(request.url())) asked.push(request.url());
  });
  await visitor.setViewportSize(sizes.desktop);
  await visitor.goto(address);
  await settle(visitor);
  await expect(visitor.locator("h1")).toHaveText("Museum of Lost Umbrellas");
  await expect(visitor.locator(".count")).toContainText("60");
  await shoot(visitor, "page-cards");

  // Several values in one column widen, a second column narrows.
  await visitor.locator('fieldset[data-key="f-kind"] label', { hasText: "Parasol" }).click();
  await visitor.locator('fieldset[data-key="f-kind"] label', { hasText: "Paper" }).click();
  await expect(visitor.locator(".count strong")).toHaveText("11");
  await visitor.locator('fieldset[data-key="f-condition"] label', { hasText: "Holes" }).click();
  await expect(visitor.locator(".count strong")).toHaveText("2");
  // The address follows within a moment.
  await expect.poll(() => decodeURIComponent(visitor.url())).toContain("condition=");
  expect(decodeURIComponent(visitor.url())).toContain("kind=");
  const shared = visitor.url();

  // The same address shows the same view to somebody else.
  const other = await context.newPage();
  await other.goto(shared);
  await expect(other.locator(".count strong")).toHaveText("2");
  await other.close();

  // An entry has a page of its own, with the next one of the same search.
  await visitor.locator(".card .title a").first().click();
  await expect(visitor.locator(".entry .title")).toBeFocused();
  await settle(visitor, 200);
  await shoot(visitor, "page-entry");
  const first = await visitor.locator(".entry .title").textContent();
  await visitor.locator('.steps a[rel="next"]').click();
  await expect(visitor.locator(".entry .title")).not.toHaveText(first ?? "");
  await visitor.goBack();
  await expect(visitor.locator(".entry .title")).toHaveText(first ?? "");
  await visitor.locator(".entry .keep").click();
  await visitor.getByRole("link", { name: "Back to the results" }).click();
  await expect(visitor.locator(".count strong")).toHaveText("2");

  // The shortlist survives a reload.
  await expect(visitor.locator(".mine b")).toHaveText("1");
  await visitor.reload();
  await expect(visitor.locator(".mine b")).toHaveText("1");
  await visitor.locator(".mine").click();
  await expect(visitor.locator(".listed li .title")).toHaveText(first ?? "");
  await shoot(visitor, "page-shortlist");
  await visitor.getByRole("link", { name: "Back to the results" }).click();
  await visitor.getByRole("link", { name: "Clear filters" }).first().press("Enter");
  await expect(visitor.locator(".count strong")).toHaveText("60");
  // What was pressed is gone. The keyboard goes on at the results.
  await expect(visitor.locator(".count")).toBeFocused();

  // The next page starts at its top, for the keyboard too. "Back" leads to the one before.
  const top = await visitor.locator(".card .title").first().textContent();
  await visitor.locator('.pages a[rel="next"]').press("Enter");
  await expect(visitor.locator(".card .title").first()).not.toHaveText(top ?? "");
  await expect(visitor.locator(".count")).toBeFocused();
  await expect(visitor.locator(".count")).toBeInViewport();
  await visitor.goBack();
  await expect(visitor.locator(".card .title").first()).toHaveText(top ?? "");

  // However long a handle is dragged, the address ends at what is shown. Browsers stop listening after some hundred changes.
  const handle = (end: "low" | "high") => visitor.locator(`input[data-range="year"][data-end="${end}"]`);
  await handle("low").evaluate((slider) => {
    if (!(slider instanceof HTMLInputElement)) return;
    for (let step = 0; step < 400; step += 1) {
      slider.value = String(Number(slider.min) + (step % 40));
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
  const year = await handle("low").inputValue();
  await expect.poll(() => visitor.url()).toContain(`year=${year}..`);
  // Both handles at the far end: the one that can still move lies on top.
  await handle("low").press("End");
  await expect(handle("low")).toHaveValue(await handle("high").inputValue());
  await settle(visitor, 100);
  const track = await handle("low").boundingBox();
  if (!track) throw new Error("no handles");
  await visitor.mouse.move(track.x + track.width - 9, track.y + track.height / 2);
  await visitor.mouse.down();
  await visitor.mouse.move(track.x + track.width / 2, track.y + track.height / 2, { steps: 10 });
  await visitor.mouse.up();
  await expect(handle("low")).not.toHaveValue(await handle("high").inputValue());
  await visitor.getByRole("link", { name: "Clear filters" }).first().click();
  await expect(visitor.locator(".count strong")).toHaveText("60");

  for (const view of ["Table", "Gallery", "Timeline"]) {
    await visitor.locator(".views a", { hasText: view }).click();
    await settle(visitor, 200);
    await shoot(visitor, `page-${view.toLowerCase()}`);
    expect(await overflow(visitor)).toEqual([]);
  }
  await visitor.locator("#q").fill("zeppelin");
  await expect(visitor.locator(".nothing")).toBeVisible();
  await visitor.locator("#q").fill("");

  await visitor.setViewportSize(sizes.phone);
  await visitor.goto(address);
  await settle(visitor);
  await shoot(visitor, "page-phone");
  // The next page starts at its top here as well.
  await visitor.locator('.pages a[rel="next"]').click();
  await expect(visitor.locator(".pages p")).toContainText("2");
  await expect(visitor.locator(".count")).toBeInViewport();
  await visitor.locator('.pages a[rel="prev"]').click();
  await expect(visitor.locator(".pages a[rel=\"prev\"]")).toHaveCount(0);
  await expect(visitor.locator(".count")).toBeInViewport();
  await visitor.evaluate(() => window.scrollTo(0, 0));
  // While filters are chosen a button says how many entries are left, and leads to them.
  await visitor.locator(".unfold").click();
  await visitor.locator('fieldset[data-key="f-kind"] label', { hasText: "Parasol" }).click();
  const show = visitor.getByRole("button", { name: "Show 7 entries" });
  await expect(show).toBeInViewport({ ratio: 1 });
  await shoot(visitor, "page-phone-filters");
  expect(await overflow(visitor)).toEqual([]);
  await show.click();
  await expect(show).toBeHidden();
  await expect(visitor.locator(".count strong")).toHaveText("7");
  await expect(visitor.locator(".count")).toBeInViewport({ ratio: 1 });
  await settle(visitor, 200);
  await shoot(visitor, "page-phone-found");
  await visitor.getByRole("link", { name: "Clear filters" }).click();
  await expect(visitor.locator(".count strong")).toHaveText("60");
  for (const view of ["Table", "Gallery", "Timeline"]) {
    await visitor.locator(".views a", { hasText: view }).click();
    await settle(visitor, 200);
    await shoot(visitor, `page-phone-${view.toLowerCase()}`);
    expect(await overflow(visitor), `${view} on a phone`).toEqual([]);
  }
  await visitor.goto(`${address}#entry=professor-duck`);
  await expect(visitor.locator(".entry .title")).toHaveText("Professor Duck");
  await settle(visitor, 200);
  await shoot(visitor, "page-phone-entry");

  expect(asked, "the page asks nobody for anything").toEqual([]);
  expect(problems).toEqual([]);
});

test("two tabs with the finished page have one shortlist", async ({ page, context }) => {
  await openEditor(page);
  const { html } = await download(page);
  // On a web space this time.
  await context.route("https://umbrellas.example/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
  const one = await context.newPage();
  const two = await context.newPage();
  await one.goto("https://umbrellas.example/");
  await two.goto("https://umbrellas.example/#q=duck");
  await one.locator(".card .keep").first().click();
  await expect(two.locator(".mine b")).toHaveText("1");
  await two.locator(".card .keep").first().click();
  await expect(one.locator(".mine b")).toHaveText("2");
  // What somebody was doing in the other one stays as it was.
  await expect(two.locator("#q")).toHaveValue("duck");
  await expect(one.locator(".count strong")).toHaveText("60");
});

test("on paper the page is black on white, complete and without buttons", async ({ page, context }) => {
  await openEditor(page);
  await drawer(page, "Design").click();
  // A dark page is the hard case: its light letters must not end on white paper.
  await page.locator(".choice label", { hasText: "Dark" }).click();
  const { file } = await download(page);
  const visitor = await context.newPage();
  // A4 without its margins, at 96 dots to the inch
  await visitor.setViewportSize({ width: 718, height: 1047 });
  await visitor.emulateMedia({ media: "print", colorScheme: "dark" });
  const sheets = async (path?: string) =>
    (await visitor.pdf({ path, format: "A4", margin: { top: "10mm", right: "10mm", bottom: "10mm", left: "10mm" } })).toString("latin1").match(/\/Type\s*\/Page(?!s)/g)?.length ?? 0;
  const views = { list: "#q=yellow&year=1930..2022", entry: "#entry=professor-duck", table: "#view=table", timeline: "#view=timeline", shortlist: "#list=professor-duck,bell-jar,lemon-promenade" };
  for (const [name, address] of Object.entries(views)) {
    await visitor.goto(`${pathToFileURL(file).href}${address}`);
    await settle(visitor, 200);
    await shoot(visitor, `paper-${name}`);
    const found = await visitor.evaluate(() => {
      const colour = (name: string, what: "color" | "backgroundColor") => getComputedStyle(document.querySelector(name) ?? document.body)[what];
      return {
        ground: colour(".dp", "backgroundColor"),
        ink: colour(".title, tbody th", "color"),
        controls: [...document.querySelectorAll("button, input, select")].filter((one) => one.checkVisibility()).length,
        wide: document.documentElement.scrollWidth,
      };
    });
    expect(found, name).toEqual({ ground: "rgb(255, 255, 255)", ink: "rgb(0, 0, 0)", controls: 0, wide: 718 });
    if (name === "entry" || name === "shortlist") expect(await sheets(), `${name} on one sheet`).toBe(1);
  }
  // The whole catalogue, kept beside the pictures to see where one sheet ends and the next begins
  await visitor.goto(`${pathToFileURL(file).href}#q=`);
  await expect(visitor.locator(".card")).toHaveCount(24);
  expect(await sheets("e2e/.shots/paper-cards.pdf"), "sixty cards, not only the page in view").toBeGreaterThan(5);
  // A tab belongs to the box of its card. If it stood out, it would stay on the sheet before when the card moves on.
  const loose = await visitor.locator(".card").evaluateAll((cards) => cards.filter((card) => (card.querySelector(".tab")?.getBoundingClientRect().top ?? 0) < card.getBoundingClientRect().top - 0.5).length);
  expect(loose, "tabs outside their cards").toBe(0);
  await expect(visitor.locator(".card")).toHaveCount(24);
  await visitor.goto(`${pathToFileURL(file).href}#entry=professor-duck`);
  const [head, tab] = await Promise.all([visitor.locator(".head").boundingBox(), visitor.locator(".sheet .tab").boundingBox()]);
  expect(tab?.y, "the tab stands clear of the line under the title").toBeGreaterThan((head?.y ?? 0) + (head?.height ?? 0));
});

test("prints an entry from the preview in the editor", async ({ page }) => {
  // A print would wait for a dialog nobody sees here, so it only leaves a mark.
  await page.addInitScript(() => {
    window.print = () => document.documentElement.setAttribute("data-printed", "");
  });
  await openEditor(page);
  await portal(page).locator(".card .title a").first().click();
  await expect(portal(page).locator(".entry .title")).toHaveText("Pocket Storm");
  await portal(page).locator(".does button", { hasText: "Print" }).click();
  const paper = page.frameLocator('body > iframe[aria-hidden="true"]');
  await expect(paper.locator("html[data-printed] .entry .title")).toHaveText("Pocket Storm");
});

test("ten thousand rows open, answer and save", async ({ page, context }) => {
  test.setTimeout(120_000);
  const kinds = ["Bolt", "Nut", "Screw", "Washer", "Rivet"];
  const parts = Array.from({ length: 10_000 }, (_, at) => `Part ${at + 1},${kinds[at % 5]},${1950 + (at % 70)},${(at % 900) / 10} g,Shelf ${at % 40}`);
  const timed = async (name: string, most: number, work: () => Promise<unknown>) => {
    const start = Date.now();
    await work();
    const took = Date.now() - start;
    console.log(`ten thousand rows, ${name}: ${took} ms`);
    expect(took, `${name}, in milliseconds`).toBeLessThan(most);
  };
  await openEditor(page);
  const count = portal(page).locator(".count strong");
  await timed("open", 15_000, async () => {
    await openFile(page, csv("parts.csv", ["Part,Kind,Year,Weight,Shelf", ...parts]));
    await expect(count).toHaveText("10,000");
  });
  await timed("search", 5_000, async () => {
    await portal(page).locator("#q").fill("part 9999");
    await expect(count).toHaveText("1");
  });
  await portal(page).locator("#q").fill("");
  await timed("filter", 5_000, async () => {
    await portal(page).locator(".value", { hasText: "Bolt" }).click();
    await expect(count).toHaveText("2,000");
  });
  await timed("show the table", 5_000, async () => {
    await page.locator(".tools-doors button", { hasText: "Table" }).click();
    await expect(page.locator('[data-cell="0 0"]')).toHaveValue("Part 1");
  });
  let file = "";
  await timed("save", 15_000, async () => {
    ({ file } = await download(page));
  });
  const visitor = await context.newPage();
  await timed("open the saved page", 10_000, async () => {
    await visitor.goto(`${pathToFileURL(file).href}#q=9999`);
    await expect(visitor.locator(".count strong")).toHaveText("1");
  });
  await visitor.locator("#q").fill("");
  await expect(visitor.locator(".count")).toContainText("10,000 / 10,000");
  await settle(visitor, 200);
  await shoot(visitor, "page-ten-thousand");
});

test("a table without pictures is whole in every layout", async ({ page, context }) => {
  await openEditor(page);
  await openFile(page, boats);
  await expect(portal(page).locator(".count strong")).toHaveText("6");
  const { file } = await download(page);
  const visitor = await context.newPage();
  await visitor.setViewportSize(sizes.desktop);
  const views = { cards: "", table: "#view=table", timeline: "#view=timeline", entry: "#entry=morning-star", shortlist: "#list=morning-star,grey-heron,little-auk" };
  for (const [name, address] of Object.entries(views)) {
    await visitor.goto(`${pathToFileURL(file).href}${address}`);
    await settle(visitor, 200);
    await shoot(visitor, `boats-${name}`);
    expect(await overflow(visitor), name).toEqual([]);
  }
  // Every button to keep an entry stands at the end of its line.
  const ends = await visitor.locator(".listed li").evaluateAll((lines) => lines.map((line) => Math.round(line.getBoundingClientRect().right - (line.querySelector(".keep")?.getBoundingClientRect().right ?? 0))));
  expect(Math.max(...ends)).toBeLessThan(24);
});

test("the finished page is accessible in every look and theme", async ({ page, context }) => {
  test.setTimeout(120_000);
  await openEditor(page);
  await drawer(page, "Design").click();
  for (const look of ["Index cards", "Exhibition", "Ledger"]) {
    await page.locator(".looks label", { hasText: look }).click();
    const { file } = await download(page);
    for (const theme of ["light", "dark"] as const) {
      const visitor = await context.newPage();
      await visitor.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await visitor.goto(pathToFileURL(file).href);
      await settle(visitor);
      expect(await serious(visitor), `${look} in ${theme}`).toEqual([]);
      await shoot(visitor, `page-${look.toLowerCase().replace(" ", "-")}-${theme}`);
      await visitor.goto(`${pathToFileURL(file).href}#entry=professor-duck`);
      await expect(visitor.locator(".entry .title")).toHaveText("Professor Duck");
      expect(await serious(visitor), `entry, ${look} in ${theme}`).toEqual([]);
      if (theme === "light") await shoot(visitor, `page-${look.toLowerCase().replace(" ", "-")}-entry`);
      await visitor.close();
    }
  }
});

test("what is chosen can be told apart in a contrast theme of the system", async ({ page, context }) => {
  const theme = { forcedColors: "active", colorScheme: "dark", reducedMotion: "reduce" } as const;
  const ground = (one: Locator) => one.evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.emulateMedia(theme);
  await page.goto("/");
  await settle(page);
  expect(await ground(page.locator('.doors [aria-pressed="true"]'))).not.toBe(await ground(page.locator('.doors [aria-pressed="false"]')));
  await shoot(page, "contrast-home");
  await openEditor(page);
  expect(await ground(page.locator('.tools-doors [aria-pressed="true"]'))).not.toBe(await ground(page.locator('.tools-doors [aria-pressed="false"]')));
  await shoot(page, "contrast-editor");
  const { file } = await download(page);
  const visitor = await context.newPage();
  await visitor.emulateMedia(theme);
  await visitor.goto(`${pathToFileURL(file).href}#kind=parasol&year=1900..1980`);
  await settle(visitor);
  await expect(visitor.locator(".value input:checked")).toHaveCount(1);
  expect(await ground(visitor.locator(".value input:checked"))).not.toBe(await ground(visitor.locator(".value input:not(:checked)").first()));
  await shoot(visitor, "contrast-page");
});

test("the drawers of the editor are accessible", async ({ page }) => {
  await openEditor(page);
  for (const name of ["Design", "Data"]) {
    await drawer(page, name).click();
    await settle(page, 200);
    await shoot(page, `editor-drawer-${name.toLowerCase()}`);
    expect(await serious(page), name).toEqual([]);
  }
  await page.locator(".tools-doors button", { hasText: "Table" }).click();
  expect(await serious(page)).toEqual([]);
  await page.locator(".tools-doors button", { hasText: "Page" }).click();
  await page.getByRole("button", { name: "Preview site" }).click();
  await settle(page, 300);
  await shoot(page, "editor-whole");
  await page.getByRole("button", { name: "Close preview" }).click();
  await expect(portal(page).locator(".card").first()).toBeVisible();
});

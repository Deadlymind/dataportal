// Pages, addresses and work that go from one design of this app to the other. Runs with both behind the real web server.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { cookie, home, listen, open, press, shows, stored } from "./both/steps";
import { boats, csv, download, drawer, keep, openFile, portal, storedTitle } from "./steps";

/** The page that the classic design makes, saved the way a visitor would. */
async function exported(page: Page) {
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export HTML" }).click()]);
  return keep(saved);
}

test("work in the new design stays as it is while somebody looks at the classic one", async ({ page }) => {
  test.setTimeout(120_000);
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  await page.locator('input[type="file"]').setInputFiles(boats);
  await expect(page.locator(".dp-caption")).toContainText("harbour boats.csv");
  await page.getByLabel("Website title").fill("The classic harbour");
  await expect(page.frameLocator('iframe[title="Directory preview"]').locator("h1")).toHaveText("The classic harbour");
  // The classic design keeps no work, so there is nothing that the new one could lose or mix up.
  expect(await stored(page)).toEqual({});

  await open(page, "/editor/", "new");
  await expect(portal(page).locator(".card").first()).toBeVisible({ timeout: 25_000 });
  await openFile(page, boats);
  await expect(portal(page).locator(".site")).toHaveText("Harbour boats");
  await drawer(page, "Design").click();
  await page.getByLabel("Website title").fill("The new harbour");
  await expect.poll(storedTitle(page)).toBe("The new harbour");

  await press(page, "new");
  await expect(page.locator(".dp-caption")).toContainText("Sample · City guide");
  await page.locator('input[type="file"]').setInputFiles(csv("other.csv", ["Name,Kind", "One,A", "Two,B"]));
  await expect(page.locator(".dp-caption")).toContainText("other.csv");
  expect(await storedTitle(page)()).toBe("The new harbour");
  await open(page, "/editor/", "new");
  await expect(portal(page).locator(".site")).toHaveText("The new harbour", { timeout: 25_000 });
  await expect(portal(page).locator(".card")).toHaveCount(6);
  expect(faults).toEqual([]);
});

test("a page that somebody took away works alone, whichever design made it, and knows nothing of the cookie", async ({ page, context }) => {
  test.setTimeout(120_000);
  await open(page, "/editor/", "classic");
  await page.locator('input[type="file"]').setInputFiles(boats);
  await page.locator(".dp-fields label", { hasText: "Skipper mail" }).click();
  await expect(page.locator(".dp-caption")).toContainText("harbour boats.csv");
  const classic = await exported(page);
  await open(page, "/editor/", "new");
  await expect(portal(page).locator(".card").first()).toBeVisible({ timeout: 25_000 });
  await openFile(page, boats);
  await expect(portal(page).locator(".site")).toHaveText("Harbour boats");
  const modern = await download(page);
  // It fetches its typefaces from this site, which now has the files of two designs.
  expect(modern.html).toContain('@font-face{font-family:"Montagu Slab"');

  const visitor = await context.newPage();
  const faults = listen(visitor);
  const pages = [
    { ...classic, field: "#term", entry: "article h2" },
    { ...modern, field: "#q", entry: ".card .title" },
  ];
  for (const { html, file, field, entry } of pages) {
    expect(html).not.toMatch(/ada@example\.org|Skipper mail|loadout-look|deadlymind/);
    // From a disk
    await visitor.goto(pathToFileURL(file).href);
    await expect(visitor.locator(entry)).toHaveCount(6);
    await visitor.locator(field).fill("heron");
    await expect(visitor.locator(entry)).toHaveText(["Grey Heron"]);
    // On a website of its own, and inside another one
    await context.route("https://harbour.example/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
    await context.route("https://museum.example/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: '<!doctype html><title>Museum</title><iframe src="https://harbour.example/boats/" width="900" height="700"></iframe>' }));
    await visitor.goto("https://museum.example/");
    const frame = visitor.frameLocator("iframe");
    await expect(frame.locator(entry)).toHaveCount(6);
    await frame.locator(field).fill("ketch");
    await expect(frame.locator(entry)).toHaveText(["Morning Star", "Grey Heron"]);
    expect(await context.cookies(["https://harbour.example", "https://museum.example"])).toEqual([]);
    await context.unroute("https://harbour.example/**");
    await context.unroute("https://museum.example/**");
  }
  expect(readFileSync(classic.file, "utf8")).toContain("Grey Heron");
  expect(faults).toEqual([]);
});

const field = (page: Page) => page.getByRole("textbox", { name: "Search all fields" });

test("an address with a search opens the new design for somebody who was never here", async ({ page, context, browser }) => {
  test.setTimeout(120_000);
  const faults = listen(page);
  // The first is what this app wrote on 22 December, before there were two designs. The second is how it writes it now.
  for (const address of ["/#q=rain&entry=professor-duck", "/?look=new#q=rain&entry=professor-duck", "/?lang=en#q=rain&entry=professor-duck"]) {
    await context.clearCookies();
    await page.goto("about:blank");
    await page.goto(address);
    await shows(page, "new");
    await expect(field(page), address).toHaveValue("rain", { timeout: 25_000 });
    await expect(page.locator(".turned h3")).toHaveText("Professor Duck");
    await expect(page).toHaveURL((now) => now.pathname === "/" && now.searchParams.get("look") === "new" && now.hash.startsWith("#q=rain"));
    expect((await cookie(context)).map(({ value }) => value)).toEqual(["new-visit"]);
  }
  await page.reload();
  await shows(page, "new");
  await expect(field(page)).toHaveValue("rain", { timeout: 25_000 });

  // What the button for it copies
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: home });
  await field(page).fill("night");
  await page.getByRole("button", { name: "Copy link" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  // The language of the address goes along, because the words of a search belong to it.
  expect(link).toContain(`${home}/?lang=en&look=new#q=night`);
  const elsewhere = await browser.newContext({ baseURL: home, ignoreHTTPSErrors: true, serviceWorkers: "block" });
  const friend = await elsewhere.newPage();
  await friend.goto(link);
  await shows(friend, "new");
  await expect(field(friend)).toHaveValue("night", { timeout: 25_000 });
  await elsewhere.close();
  expect(faults).toEqual([]);
});

test("the button leads to the classic design from a search as well, and stays there", async ({ page, context }) => {
  const faults = listen(page);
  await page.goto("/?look=new#q=rain");
  await expect(field(page)).toHaveValue("rain", { timeout: 25_000 });
  await expect(page).toHaveURL(/look=new#q=rain/);
  await press(page, "new");
  await expect(page).toHaveURL((now) => now.pathname === "/" && now.search === "" && now.hash === "");
  expect(await cookie(context)).toEqual([]);
  await page.reload();
  await shows(page, "classic");
  // Other places on the page are none of its business. A search that is pasted into the address is.
  await page.goto("/#workspace");
  await shows(page, "classic");
  await page.evaluate(() => {
    location.hash = "#q=rain";
  });
  await shows(page, "new");
  await expect(field(page)).toHaveValue("rain", { timeout: 25_000 });
  expect(faults).toEqual([]);
});

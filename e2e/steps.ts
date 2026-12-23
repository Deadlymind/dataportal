// What the tests of this app do again and again.
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { type Download, expect, type Page } from "@playwright/test";
import type { Sample } from "./samples";
import { settle } from "./site";

export const csv = (name: string, lines: string[]): Sample => ({ name, mimeType: "text/csv", buffer: Buffer.from(`${lines.join("\n")}\n`) });
export const boats = csv("harbour boats.csv", [
  "Boat,Type,Built,Length,Colours,Note,Skipper mail",
  "Morning Star,Ketch,1951,14.2 m,\"red, white\",Leaks a little,ada@example.org",
  "Little Auk,Dinghy,1988,3.1 m,blue,Rows better than it sails,bo@example.org",
  "Grey Heron,Ketch,1964,12.8 m,\"grey, white\",Never late,cy@example.org",
  "Old Pretender,Cutter,1939,16.0 m,black,Rebuilt twice,di@example.org",
  "Saltwater Sue,Dinghy,2003,2.9 m,\"red, blue\",Smells of paint,ed@example.org",
  "Two Brothers,Cutter,1972,11.5 m,green,Three owners,flo@example.org",
]);

export const portal = (page: Page) => page.locator(".dp");
export const drawer = (page: Page, name: string) => page.locator(".chest-face", { hasText: name });

export async function openEditor(page: Page): Promise<void> {
  await page.goto("/editor/");
  await settle(page);
  await expect(portal(page).locator(".card").first()).toBeVisible();
}
export async function openFile(page: Page, sample: Sample): Promise<void> {
  await page.locator('input[type="file"][accept*=".csv"][multiple]').first().setInputFiles(sample);
}
export async function download(page: Page): Promise<{ html: string; name: string; file: string }> {
  const [saved]: [Download, void] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Download page/ }).click()]);
  return keep(saved);
}
export async function keep(saved: Download) {
  const name = saved.suggestedFilename();
  const folder = path.join("e2e/.results", "downloads", `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(folder, { recursive: true });
  const file = path.resolve(folder, name);
  await saved.saveAs(file);
  return { name, file, html: readFileSync(file, "utf8") };
}
/** The title of the work that is stored in this browser. */
export const storedTitle = (page: Page) => () =>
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
export const serious = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return violations.filter(({ impact }) => impact === "serious" || impact === "critical").map((found) => `${found.id}: ${found.nodes.slice(0, 3).map((node) => `${node.target.join(" ")} ${node.any[0]?.message ?? ""}`).join(" | ")}`);
};

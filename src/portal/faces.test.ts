import { describe, expect, it } from "vitest";
import { facesFor, stacks } from "./faces";

describe("typefaces", () => {
  it("gives every script letters that were drawn for it", () => {
    expect(facesFor("en").headings[0].name).toBe("Montagu Slab");
    expect(facesFor("tr").text[0].name).toBe("Radio Canada Big");
    for (const lang of ["ru", "uk"]) expect([facesFor(lang).headings[0].name, facesFor(lang).text[0].name]).toEqual(["Bitter", "Onest"]);
    expect([facesFor("vi").headings[0].name, facesFor("vi").text[0].name]).toEqual(["Montagu Slab", "Onest"]);
    // A table in another language than the page still finds its letters.
    expect(facesFor("en").headings.map(({ name }) => name)).toEqual(["Montagu Slab", "Bitter", "Loadout Script"]);
  });
  it("lists them for the style sheet, with the fonts of the device behind them", () => {
    expect(stacks("ar", true).serif).toMatch(/^var\(--face-slab,"Montagu Slab"\),.*"Loadout Script",.*serif$/);
    expect(stacks("ja", true).serif).toMatch(/"Yu Gothic UI",.*sans-serif$/);
    expect(stacks("en", false).sans).toBe('"Segoe UI",system-ui,-apple-system,sans-serif');
  });
});

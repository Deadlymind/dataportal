import { afterEach, expect, it } from "vitest";
import { setDictionary } from "../i18n";
import { convert, defaults, generate, project, sample } from "./catalog";

afterEach(() => setDictionary("en", {}));

it("translates the sample after filtering by its original values", () => {
  setDictionary("fr", {
    "City guide": "Guide de la ville",
    Category: "Catégorie",
    Coffee: "Café",
    "Cardamom coffee": "Café à la cardamome",
  });
  const settings = {
    ...defaults(sample),
    publish: { column: 1, value: "Coffee" },
  };
  const data = project(sample, settings);
  expect(settings.title).toBe("Guide de la ville");
  expect(data.headers[1]).toBe("Catégorie");
  expect(data.rows).toHaveLength(3);
  expect(data.rows[0][3]).toBe("Café à la cardamome");
  expect(sample.rows[0][1]).toBe("Coffee");
});

it("only translates generated headers and keeps them unique", () => {
  const sheet = convert([["Category", "", "Colonne 2"], ["Coffee", "Gallery", "Music"]]);
  setDictionary("fr", {
    "Column {number}": "Colonne {number}",
    Category: "Catégorie",
    Coffee: "Café",
  });
  const data = project(sheet, defaults(sheet));
  expect(data.headers).toEqual(["Category", "Colonne 2 (2)", "Colonne 2"]);
  expect(data.rows).toEqual([["Coffee", "Gallery", "Music"]]);
  expect(sheet.headers[1]).toBe("Column 2");
});

it("escapes translated text and keeps preview state out of offline exports", () => {
  setDictionary("ar", {
    "City guide": "دليل <المدينة>",
    "Search all fields": 'البحث في "كل الحقول"',
    Untitled: "</script><b>",
  });
  const page = generate(sample, defaults(sample));
  expect(page).toContain('lang="ar" dir="rtl"');
  expect(page).toContain("دليل &lt;المدينة&gt;");
  expect(page).toContain("البحث في &quot;كل الحقول&quot;");
  expect(page).not.toContain("</script><b>");
  expect(page).not.toContain("dataportal-preview");
});

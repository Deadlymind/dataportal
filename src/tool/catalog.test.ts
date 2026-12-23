import { it, expect } from "vitest";
import { generate, defaults, sample, convert } from "./catalog";
it("ignores empty rows and makes headings unique", () => {
  const d = convert([[], ["name", "name", ""], ["A", 123, "x"]]);
  expect(d.headers).toEqual(["name", "name (2)", "Column 3"]);
  expect(d.rows[0][1]).toBe("123");
});
it("removes private columns completely from exports", () => {
  const page = generate(sample, { ...defaults(sample), visible: [0, 2] });
  expect(page).not.toContain("Coffee");
  expect(page).not.toContain("Category");
  expect(page).toContain("Old town");
});
it("escapes HTML from input", () => {
  const s = convert([["name"], ["</script><div>"]]);
  expect(
    generate(s, { ...defaults(s), title: "</script><div>" }),
  ).not.toContain("</script><div>");
});

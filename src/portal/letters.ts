// Puts the letters of this site into the finished page, so that it looks the
// same on every device. Only the alphabets that the page needs come along.
import { facesFor } from "./faces";
import type { PortalPage } from "./types";

const files = new Map<string, Promise<string>>();

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let from = 0; from < bytes.length; from += 0x8000) text += String.fromCharCode(...bytes.subarray(from, from + 0x8000));
  return btoa(text);
}
const load = (address: string): Promise<string> => {
  const known =
    files.get(address) ??
    fetch(address).then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      return `data:font/woff2;base64,${base64(new Uint8Array(await response.arrayBuffer()))}`;
    });
  files.set(address, known);
  // A failed load may work the next time.
  known.catch(() => files.delete(address));
  return known;
};

/** "U+0-FF, U+131" as pairs of numbers. */
export const ranges = (text: string): [from: number, to: number][] =>
  text.split(",").flatMap((part): [number, number][] => {
    const found = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(part);
    if (!found) return [];
    return [[Number.parseInt(found[1].replaceAll("?", "0"), 16), Number.parseInt(found[2] ?? found[1].replaceAll("?", "f"), 16)]];
  });

function* faces(list: CSSRuleList): Generator<CSSFontFaceRule> {
  for (const rule of list) {
    if (rule instanceof CSSFontFaceRule) yield rule;
    else if (rule instanceof CSSGroupingRule) yield* faces(rule.cssRules);
  }
}

/** Every face of a family that the style sheets of the app know. */
function* facesOf(family: string): Generator<CSSFontFaceRule> {
  for (const sheet of document.styleSheets) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue; // A style sheet from elsewhere cannot be read.
    }
    for (const face of faces(list)) if (face.style.getPropertyValue("font-family").replace(/["']/g, "").trim() === family && face.style.getPropertyValue("font-style") !== "italic") yield face;
  }
}

/** The style rules with the letters inside, for everything that stands on this page. */
export async function lettersFor({ data, labels, options }: PortalPage): Promise<string> {
  const used = new Set<number>();
  for (const sign of JSON.stringify([data.rows, data.columns.map(({ name }) => name), labels, options.title, options.summary])) used.add(sign.codePointAt(0) ?? 0);
  const page = getComputedStyle(document.documentElement);
  const rules = new Map<string, Promise<string>>();
  for (const stack of Object.values(facesFor(data.lang))) {
    // A letter comes from the first typeface that has it. The next one only has to bring what is left.
    const left = new Set(used);
    for (const { name, variable } of stack) {
      const family = variable ? /^\s*["']?([^"',]+)/.exec(page.getPropertyValue(variable))?.[1].trim() : name;
      if (!family) continue;
      const brought = new Set<number>();
      for (const { style, parentStyleSheet } of facesOf(family)) {
        const scope = style.getPropertyValue("unicode-range");
        const spans = ranges(scope);
        const own = [...left].filter((sign) => !spans.length || spans.some(([from, to]) => sign >= from && sign <= to));
        const address = /url\(["']?([^"')]+)/.exec(style.getPropertyValue("src"))?.[1];
        if (!own.length || !address) continue;
        for (const sign of own) brought.add(sign);
        const weight = style.getPropertyValue("font-weight") || "400";
        const { href } = new URL(address, parentStyleSheet?.href ?? document.baseURI);
        const rule = (data: string) => `@font-face{font-family:"${name}";font-style:normal;font-weight:${weight};font-display:swap;src:url(${data}) format("woff2")${scope ? `;unicode-range:${scope}` : ""}}`;
        rules.set(`${name} ${href}`, load(href).then(rule));
      }
      for (const sign of brought) left.delete(sign);
    }
  }
  return (await Promise.all(rules.values())).join("");
}

// Puts the letters of this site into the finished page, so that it looks the
// same on every device. Only the alphabets that the page needs come along.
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

/** The style rules with the letters inside, for a page with this text. */
export async function lettersFor(text: string): Promise<string> {
  const used = new Set<number>();
  for (const sign of text) used.add(sign.codePointAt(0) ?? 0);
  const page = getComputedStyle(document.documentElement);
  const rules: Promise<string>[] = [];
  for (const [variable, name] of [
    ["--font-slab", "Montagu Slab"],
    ["--font-canada", "Radio Canada Big"],
  ]) {
    const family = /^\s*["']?([^"',]+)/.exec(page.getPropertyValue(variable))?.[1].trim();
    if (!family) continue;
    for (const sheet of document.styleSheets) {
      let list: CSSRuleList;
      try {
        list = sheet.cssRules;
      } catch {
        continue; // A style sheet from elsewhere cannot be read.
      }
      for (const { style, parentStyleSheet } of faces(list)) {
        if (style.getPropertyValue("font-family").replace(/["']/g, "").trim() !== family || style.getPropertyValue("font-style") === "italic") continue;
        const scope = style.getPropertyValue("unicode-range");
        if (scope && !ranges(scope).some(([from, to]) => [...used].some((sign) => sign >= from && sign <= to))) continue;
        const address = /url\(["']?([^"')]+)/.exec(style.getPropertyValue("src"))?.[1];
        if (!address) continue;
        const weight = style.getPropertyValue("font-weight") || "400";
        rules.push(load(new URL(address, parentStyleSheet?.href ?? document.baseURI).href).then((data) => `@font-face{font-family:"${name}";font-style:normal;font-weight:${weight};font-display:swap;src:url(${data}) format("woff2")${scope ? `;unicode-range:${scope}` : ""}}`));
      }
    }
  }
  return (await Promise.all(rules)).join("");
}

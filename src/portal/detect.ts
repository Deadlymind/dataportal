// Looks at a table and suggests what each column should do on the page.
import { headingsOf } from "./table";
import type { Role, Settings, Sheet, Slot, View } from "./types";
import { type Dates, type Numbers, type Profile, profileOf, readDates, readNumbers } from "./values";

export type Reading = { profile: Profile; dates: Dates | null; numbers: Numbers | null };
const readings = new WeakMap<Sheet, Map<string, Reading>>();

/** What stands in a column, as numbers or dates where it can be. Read once for each table. */
export function readingOf(sheet: Sheet, column: number, language: string, order?: Slot["order"]): Reading {
  const known = readings.get(sheet) ?? new Map<string, Reading>();
  readings.set(sheet, known);
  const key = `${column} ${language} ${order ?? ""}`;
  const found = known.get(key);
  if (found) return found;
  const cells = sheet.rows.map((row) => row[column]);
  const days = sheet.days?.[column];
  const profile = profileOf(cells, language, days);
  // Asked for as numbers or dates, a column may be a little less tidy than when guessing.
  const dates = readDates(cells, days, order, 0.5);
  const reading = { profile, dates, numbers: dates && profile.kind === "date" ? null : readNumbers(cells, language, 0.5) };
  known.set(key, reading);
  return reading;
}

const called = /\b(name|title|product|item|titel|titre|nom|produit|nombre|título|nome|titolo|naam|nazwa|tên|judul|nama)\b|^(ad|adı|isim|başlık|название|имя|наименование|назва|ім’я|名前|名称|名稱|题目|标题|이름|제목|상품명|الاسم|اسم|العنوان|नाम|शीर्षक|নাম|শিরোনাম|نام|عنوان)$/i;
const code = /\b(id|no|nr|num|number|sku|isbn|ean|code|zip|plz|postcode|barcode|ref|reference)\b|^(№|#|n°)/i;
const secret = /\b(password|passwort|iban|salary|gehalt|salaire|date of birth|birthday|geburtsdatum|social security|tax id)\b/i;

/** How well a column would serve as the name of an entry. */
function asTitle(profile: Profile, heading: string, place: number): number {
  if (!profile.filled || profile.kind === "picture" || profile.kind === "mail" || profile.kind === "phone") return -9;
  const own = profile.different / profile.filled;
  return own * 3 + (called.test(heading) ? 2 : 0) - place * 0.25 - (profile.average > 60 ? 3 : 0) - (profile.kind === "text" ? 0 : 2.5) - (code.test(heading) ? 2 : 0);
}

export function suggest(sheet: Sheet, language: string): Slot[] {
  const headings = headingsOf(sheet);
  const profiles = headings.map((_, column) => readingOf(sheet, column, language).profile);
  const scores = profiles.map((profile, column) => asTitle(profile, headings[column], column));
  const title = scores.indexOf(Math.max(...scores));
  let picture = false;
  let onCard = 0;
  let long = 0;
  return headings.map((heading, source): Slot => {
    const { kind, different, filled, average, split, plain } = profiles[source];
    const slot = (role: Role, more: Partial<Slot> = {}): Slot => {
      const wordy = role === "text" && average > 60;
      const card = role === "title" || role === "picture" || (role !== "hidden" && (wordy ? long < 1 : onCard < 4));
      if (role === "category" || role === "range" || (role === "text" && !wordy)) onCard += 1;
      if (wordy) long += 1;
      return { source, role, card, ...more };
    };
    if (kind === "empty") return slot("hidden", { because: "empty" });
    if (kind === "mail" || kind === "phone" || secret.test(heading)) return slot("hidden", { because: "private" });
    if (source === title) return slot("title");
    if (kind === "picture") {
      const first = !picture;
      picture = true;
      return slot(first ? "picture" : "hidden");
    }
    if (kind === "date") return slot("range");
    if (kind === "number") {
      const counted = !plain && (code.test(heading) || (different === filled && filled > 3 && sheet.rows.every((row, at) => Number(row[source]) === Number(sheet.rows[0][source]) + at)));
      // Two or three different numbers are kinds ("1 star", "2 stars"), many are amounts.
      return slot(counted ? "text" : different <= 6 && filled >= different * 4 ? "category" : "range");
    }
    if (split) return slot("category", { split });
    const few = different <= Math.min(40, Math.max(3, filled * 0.45)) && different < filled && average <= 40;
    return slot(few ? "category" : "text");
  });
}

/** The layouts these columns are good for. */
export function viewsFor(sheet: Sheet, slots: readonly Slot[], language: string): View[] {
  const timed = slots.some(({ role, source, order }) => {
    if (role !== "range") return false;
    const { dates, numbers } = readingOf(sheet, source, language, order);
    return Boolean(dates || numbers?.plain);
  });
  return ["cards", "table", ...(slots.some(({ role }) => role === "picture") ? (["gallery"] as const) : []), ...(timed ? (["timeline"] as const) : [])];
}

/** "city-guide_2024 (final).csv" as people would write it. */
export function titleFrom(fileName: string): string {
  const words = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return words && words === words.toLowerCase() ? words[0].toUpperCase() + words.slice(1) : words;
}

export const colourPairs = [
  { accent: "#0d4a4d", tab: "#c6421a" },
  { accent: "#22335f", tab: "#e0a526" },
  { accent: "#5a2036", tab: "#d98f5c" },
  { accent: "#2c4a26", tab: "#d4547a" },
  { accent: "#33383c", tab: "#2f7fd6" },
  { accent: "#7a3b12", tab: "#1f8a7a" },
] as const;

export function defaults(sheet: Sheet, title: string, language: string): Settings {
  const slots = suggest(sheet, language);
  return {
    title,
    summary: "",
    look: "index",
    scheme: "auto",
    ...colourPairs[0],
    views: viewsFor(sheet, slots, language),
    pageSize: 24,
    shortlist: true,
    letters: true,
    publish: null,
    slots,
  };
}

/** Moves a column to another role, before another one or at the end of its group. */
export function place(slots: readonly Slot[], source: number, role: Role, before?: number): Slot[] {
  const moved = slots.find((slot) => slot.source === source);
  if (!moved || before === source) return [...slots];
  const { because: _, ...plain } = moved;
  const next: Slot = { ...(role === moved.role ? moved : plain), role, card: moved.role === "hidden" && role !== "hidden" ? true : moved.card };
  const rest = slots.flatMap((slot): Slot[] => {
    if (slot.source === source) return [];
    // There is one title and one picture. The former one stays on the page as a text, or steps aside.
    if (slot.role === role && (role === "title" || role === "picture")) return [{ ...slot, role: role === "title" ? "text" : "hidden" }];
    return [slot];
  });
  const at = before === undefined ? -1 : rest.findIndex((slot) => slot.source === before);
  if (at < 0) return [...rest, next];
  return [...rest.slice(0, at), next, ...rest.slice(at)];
}

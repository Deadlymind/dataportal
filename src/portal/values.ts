// Finds out what a column holds: numbers with their units, dates in the habits
// of many countries, addresses, pictures, private things. Reads whole columns,
// because one cell alone ("03/04/2024", "1.234") often cannot be understood.

export type Numbers = { values: (number | null)[]; plain: boolean; step: number; before: string; after: string };
export type Dates = {
  values: (number | null)[];
  order: "dmy" | "mdy";
  /** True when no cell shows whether the day or the month comes first. */
  unsure: boolean;
};

/* Numbers */

const money = "[$€£¥₹₽₺₩₴₫฿₦₱₪₿]|[A-Z]{3}|R\\$|Rs\\.?|kr\\.?|zł|Kč|Ft|Fr\\.?";
const space = "\\s\\u00a0\\u202f";
const written = new RegExp(`^(\\()?\\s*([-+−–])?\\s*(${money})?[${space}]*([-−–])?(\\d(?:[\\d.,'’${space}]*\\d)?)[${space}]*((?:${money})|[%‰°²³\\p{L}"″′/.·*]{1,12})?\\s*(\\))?$`, "u");

type Written = { digits: string; sign: 1 | -1; before: string; after: string };
function read(text: string): Written | null {
  const found = written.exec(text);
  if (!found) return null;
  const [, open, sign, before = "", late, digits, after = "", close] = found;
  if (Boolean(open) !== Boolean(close)) return null;
  // Codes, phone and room numbers keep their leading zeros and are no amounts.
  if (/^0\d/.test(digits)) return null;
  return { digits, sign: open || sign === "-" || sign === "−" || sign === "–" || late ? -1 : 1, before, after };
}

/** Which sign parts the decimals in this column? */
function decimalOf(list: readonly string[], language: string): "." | "," {
  let grouped: "." | "," | "" = "";
  for (const digits of list) {
    const point = digits.lastIndexOf(".");
    const comma = digits.lastIndexOf(",");
    if (point >= 0 && comma >= 0) return point > comma ? "." : ",";
    const at = Math.max(point, comma);
    if (at < 0) continue;
    const mark = digits[at] as "." | ",";
    const other = mark === "." ? "," : ".";
    if (digits.indexOf(mark) !== at) return other;
    if (digits.length - at - 1 !== 3 || /^0[.,]/.test(digits)) return mark;
    grouped = mark;
  }
  if (!grouped) return ".";
  // Nothing but groups of three: 1,234 is a thousand everywhere it is written like that,
  // and 1.234 is one in the languages that group with a point.
  if (grouped === ",") return ".";
  const group = new Intl.NumberFormat(language).formatToParts(1234567).find((part) => part.type === "group")?.value;
  return group === "." ? "," : ".";
}

function amount({ digits, sign }: Written, decimal: "." | ","): number | null {
  const at = digits.lastIndexOf(decimal);
  const whole = at < 0 ? digits : digits.slice(0, at);
  const part = at < 0 ? "" : digits.slice(at + 1);
  if (!/^\d*$/.test(part)) return null;
  // Groups have three digits, in India also two. "12 34 56" is something else.
  const groups = whole.split(/[.,'’\s\u00a0\u202f]/);
  if (groups.length > 1 && !(groups[0].length <= 3 && groups.at(-1)?.length === 3 && groups.slice(1, -1).every((group) => group.length === 2 || group.length === 3))) return null;
  const value = Number(`${groups.join("")}.${part || "0"}`);
  return Number.isFinite(value) ? sign * value : null;
}

const most = <T>(list: readonly T[]): [value: T | undefined, count: number, different: number] => {
  const counts = new Map<T, number>();
  for (const one of list) counts.set(one, (counts.get(one) ?? 0) + 1);
  const [value, count] = [...counts].reduce<[T | undefined, number]>((best, entry) => (entry[1] > best[1] ? entry : best), [undefined, 0]);
  return [value, count, counts.size];
};

/** The column as numbers, or null when it is not one of numbers. */
export function readNumbers(cells: readonly string[], language = "en", share = 0.8): Numbers | null {
  const found = cells.map((cell) => (cell ? read(cell) : null));
  const filled = cells.filter(Boolean).length;
  const good = found.filter((one) => one !== null);
  if (!filled || good.length < Math.max(1, filled * share)) return null;
  const [before = "", , befores] = most(good.map((one) => one.before));
  const [after = "", , afters] = most(good.map((one) => one.after));
  // 3A, 3B, 4C: many different endings are names, not units.
  if (befores > 4 || afters > Math.max(4, good.length * 0.1)) return null;
  const decimal = decimalOf(
    good.map((one) => one.digits),
    language,
  );
  const values = found.map((one) => (one ? amount(one, decimal) : null));
  const list = values.filter((value) => value !== null);
  if (list.length < Math.max(1, filled * share)) return null;
  const decimals = Math.min(
    3,
    good.reduce((longest, one) => Math.max(longest, one.digits.includes(decimal) ? one.digits.length - one.digits.lastIndexOf(decimal) - 1 : 0), 0),
  );
  const plain = !before && !after && list.every((value) => Number.isInteger(value) && value >= 1000 && value <= 2999) && good.every((one) => /^\d{4}$/.test(one.digits));
  return { values, plain, step: decimals ? 10 ** -decimals : 1, before: befores === 1 ? before : "", after: afters === 1 ? after : "" };
}

/* Dates */

const languages = "en fr ar tr es de it pt nl pl ru uk hi bn id vi ja ko zh ur".split(" ");
const fold = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.]/g, "");
let names: Map<string, number> | undefined;
/** Names of the months, long and short, alone and next to a day, in all languages of the app. */
function months(): Map<string, number> {
  if (names) return names;
  names = new Map();
  for (const language of languages) {
    for (const month of ["long", "short"] as const) {
      const alone = new Intl.DateTimeFormat(language, { month, timeZone: "UTC", numberingSystem: "latn", calendar: "gregory" });
      const within = new Intl.DateTimeFormat(language, { month, day: "numeric", timeZone: "UTC", numberingSystem: "latn", calendar: "gregory" });
      for (let index = 0; index < 12; index += 1) {
        const date = new Date(Date.UTC(2024, index, 3));
        for (const name of [alone.format(date), within.formatToParts(date).find((part) => part.type === "month")?.value ?? ""]) {
          const key = fold(name).trim();
          // English comes first, so "mar" stays March where languages disagree.
          if (/\p{L}/u.test(key) && !names.has(key)) names.set(key, index + 1);
        }
      }
    }
  }
  names.set("sept", 9);
  return names;
}

function dayNumber(year: number, month: number, day: number): number | null {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return month >= 1 && month <= 12 && day >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? Math.round(date.getTime() / 864e5) : null;
}
const century = (year: number, digits: number) => (digits > 2 ? year : year + (year < 70 ? 2000 : 1900));
const time = "(?:[T\\s,]+(?:um\\s|at\\s)?\\d{1,2}[:.h]\\d{2}(?:[:.]\\d{2}(?:[.,]\\d+)?)?\\s*(?:[ap]\\.?m\\.?)?\\s*(?:Z|[A-Z]{3,4}|[+-]\\d{2}:?\\d{2})?)?";
const yearFirst = new RegExp(`^(\\d{4})[-/.年]\\s?(\\d{1,2})[-/.月]\\s?(\\d{1,2})日?\\.?${time}$`, "i");
const numeric = new RegExp(`^(\\d{1,2})[-/.]\\s?(\\d{1,2})[-/.]\\s?(\\d{4}|\\d{2})\\.?${time}$`, "i");

/** The column as days since 1970, or null when it is not one of dates. `known` are real dates from a workbook. */
export function readDates(cells: readonly string[], known?: readonly (number | null)[], order?: "dmy" | "mdy", share = 0.8): Dates | null {
  const filled = cells.filter(Boolean).length;
  if (!filled) return null;
  let own: "dmy" | "mdy" | undefined;
  let mixed = 0;
  for (const cell of cells) {
    const found = cell ? numeric.exec(cell) : null;
    if (!found) continue;
    mixed += 1;
    if (Number(found[1]) > 12) own ??= "dmy";
    else if (Number(found[2]) > 12) own ??= "mdy";
    // Points between the numbers are a habit of countries that begin with the day.
    else if (/^\d+\./.test(cell)) own ??= "dmy";
  }
  const chosen = own ?? order ?? homeOrder();
  const values = cells.map((cell, index) => known?.[index] ?? (cell ? readDate(cell, chosen) : null));
  if (values.filter((value) => value !== null).length < Math.max(1, filled * share)) return null;
  return { values, order: chosen, unsure: mixed > 0 && !own && !known?.some((day) => day !== null) };
}

/** How dates are written where this browser lives. */
function homeOrder(): "dmy" | "mdy" {
  const parts = new Intl.DateTimeFormat(typeof navigator === "undefined" ? "en-GB" : navigator.language, { dateStyle: "short" }).formatToParts(new Date(0));
  return parts.findIndex((part) => part.type === "month") < parts.findIndex((part) => part.type === "day") ? "mdy" : "dmy";
}

export function readDate(cell: string, order: "dmy" | "mdy"): number | null {
  const first = yearFirst.exec(cell);
  if (first) return dayNumber(Number(first[1]), Number(first[2]), Number(first[3]));
  const found = numeric.exec(cell);
  if (found) {
    const [day, month] = order === "dmy" ? [found[1], found[2]] : [found[2], found[1]];
    return dayNumber(century(Number(found[3]), found[3].length), Number(month), Number(day));
  }
  if (cell.length > 48 || !/\p{L}/u.test(cell)) return null;
  // "1. März 2024", "March 1, 2024", "1 de marzo de 2024", "Mar 2024", "Friday, 1 March 2024"
  const month = fold(cell)
    .split(/[^\p{L}\p{M}]+/u)
    .map((word) => months().get(word))
    .find((value) => value !== undefined);
  if (month === undefined) return null;
  const numbers = cell.replace(/\d{1,2}[:.h]\d{2}.*$/, "").match(/\d+/g)?.map((digits) => ({ value: Number(digits), long: digits.length })) ?? [];
  const year = numbers.find(({ long }) => long === 4) ?? (numbers.length === 2 ? numbers[1] : undefined);
  if (!year || numbers.length > 2) return null;
  const day = numbers.find((one) => one !== year);
  return dayNumber(century(year.value, year.long), month, day?.value ?? 1);
}

/* What a column is about */

export type Kind = "empty" | "number" | "date" | "picture" | "mail" | "phone" | "text";
export type Profile = {
  kind: Kind;
  filled: number;
  different: number;
  average: number;
  longest: number;
  /** Numbers that are years. */
  plain: boolean;
  /** Sign between several values in one cell, or "". */
  split: string;
};

export const pictureName = /\.(?:png|jpe?g|webp|avif|gif|bmp|svg)(?:[?#].*)?$/i;
export const mailAddress = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneNumber = /^\+?[\d\s()/.-]{7,20}$/;

function splitOf(cells: readonly string[], different: number): string {
  for (const sign of [";", "|", ","]) {
    const many = cells.filter((cell) => cell.includes(sign));
    if (many.length < Math.max(2, cells.length * 0.08)) continue;
    const parts = cells.flatMap((cell) => cell.split(sign).map((part) => part.trim())).filter(Boolean);
    const [, , distinct] = most(parts);
    // A list of tags repeats itself: far fewer words than cells. An address does not.
    // In a short table less is enough, when the cells hold one word here and three there.
    const repeats = parts.length / distinct;
    const loose = repeats >= 1.4 && new Set(cells.map((cell) => cell.split(sign).length)).size > 1 && parts.every((part) => part.length <= 24);
    if ((repeats >= 2 || loose) && distinct <= Math.max(24, cells.length * 0.4) && distinct < Math.max(different, 6) + 1 && parts.every((part) => part.length <= 40)) return sign;
  }
  return "";
}

/** A close look at the first cells, enough to suggest what to do with the column. */
export function profileOf(all: readonly string[], language: string, days?: readonly (number | null)[]): Profile {
  const start = all.slice(0, 1500);
  const cells = start.filter(Boolean);
  const [, , different] = most(cells);
  const average = cells.reduce((sum, cell) => sum + cell.length, 0) / Math.max(1, cells.length);
  const longest = cells.reduce((length, cell) => Math.max(length, cell.length), 0);
  const base = { filled: cells.length, different, average, longest, plain: false, split: "" };
  if (!cells.length) return { ...base, kind: "empty" };
  const share = (test: (cell: string) => boolean) => cells.filter(test).length / cells.length;
  if (share((cell) => pictureName.test(cell) || cell.startsWith("data:image/")) >= 0.6) return { ...base, kind: "picture" };
  if (share((cell) => mailAddress.test(cell)) >= 0.6) return { ...base, kind: "mail" };
  if (readDates(start, days)) return { ...base, kind: "date" };
  const numbers = readNumbers(start, language);
  if (numbers) return { ...base, kind: "number", plain: numbers.plain };
  if (share((cell) => phoneNumber.test(cell) && cell.replace(/\D/g, "").length >= 7) >= 0.6) return { ...base, kind: "phone" };
  return { ...base, kind: "text", split: splitOf(cells, different) };
}

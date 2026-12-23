// Finds out what a column holds: numbers with their units, dates in the habits
// of many countries, addresses, pictures, private things. Reads whole columns,
// because one cell alone ("03/04/2024", "1.234") often cannot be understood.

export type Numbers = {
  values: (number | null)[];
  /** Years and the like: no separators for thousands. */
  plain: boolean;
  step: number;
  before: string;
  after: string;
  /** Which sign parts the decimals. */
  decimal: Decimal;
  /** A number that can be meant in two ways, such as 1.250, when no other cell settles it. */
  unsure: string;
};
export type Decimal = "." | ",";
export type Dates = {
  values: (number | null)[];
  order: "dmy" | "mdy";
  /** True when no cell shows whether the day or the month comes first. */
  unsure: boolean;
};

/* Numbers */

const money = "[$€£¥₹₽₺₩₴₫฿₦₱₪₿]|[A-Z]{3}|R\\$|Rs\\.?|kr\\.?|zł|Kč|Ft|Fr\\.?";
const space = "\\s\\u00a0\\u202f";
const written = new RegExp(`^(\\()?\\s*([-+−–])?\\s*(${money})?([${space}]*)([-−–])?(\\d(?:[\\d.,'’${space}]*\\d)?)([${space}]*)((?:${money})|[%‰°²³\\p{L}"″′/.·*]{1,12})?\\s*(\\))?$`, "u");

type Written = { digits: string; sign: 1 | -1; before: string; after: string; /** The number itself, where the workbook told it. */ value?: number };
function read(text: string): Written | null {
  const found = written.exec(text);
  if (!found) return null;
  const [, open, sign, before = "", near, late, digits, far, after = "", close] = found;
  if (Boolean(open) !== Boolean(close)) return null;
  // Signs keep the distance they have in the cells. Letters always have one.
  const apart = (unit: string, gap: string) => gap && unit && !/^\p{L}+$/u.test(unit);
  return {
    digits,
    sign: open || sign === "-" || sign === "−" || sign === "–" || late ? -1 : 1,
    before: apart(before, near) ? `${before}\u00a0` : before,
    after: apart(after, far) ? `\u00a0${after}` : after,
  };
}
/** What a cell of a workbook shows, as a number. The reader of workbooks writes them all the English way. */
export function shownNumber(text: string): number | null {
  const found = read(text);
  return found && amount(found, ".");
}

/** Units that measure the same thing, with their sizes, so that 300 m and 5 km can stand in one row. */
const scales: readonly Record<string, number>[] = [
  { mm: 1, cm: 10, dm: 100, m: 1000, km: 1_000_000 },
  { in: 1, inch: 1, inches: 1, '"': 1, "″": 1, ft: 12, foot: 12, feet: 12, "′": 12, yd: 36, mi: 63_360, mile: 63_360, miles: 63_360 },
  { mg: 1, g: 1000, dkg: 10_000, kg: 1_000_000, t: 1_000_000_000 },
  { oz: 1, lb: 16, lbs: 16 },
  { ml: 1, cl: 10, dl: 100, l: 1000, hl: 100_000 },
  { "cm²": 1, "m²": 10_000, ha: 100_000_000, "km²": 10_000_000_000 },
  { s: 1, sec: 1, min: 60, h: 3600, hr: 3600, hrs: 3600, d: 86_400 },
  { kb: 1, mb: 1000, gb: 1_000_000, tb: 1_000_000_000 },
  { w: 1, kw: 1000, mw: 1_000_000 },
  { k: 1, K: 1, M: 1000, B: 1_000_000 },
  { "‰": 1, "%": 10 },
];
const currencies: Record<string, string> = { "€": "EUR", $: "USD", "£": "GBP", "₹": "INR", "Rs.": "INR", Rs: "INR", "₽": "RUB", "₺": "TRY", "₴": "UAH", zł: "PLN", R$: "BRL", "₫": "VND", "₩": "KRW", "Fr.": "CHF", Fr: "CHF" };
const coin = new RegExp(`^(?:${money})$`);
/** Dinars and rials have a thousand parts, all other money a hundred. */
const dinar = /^(KWD|BHD|OMR|TND|JOD|IQD|LYD)$/;
const bare = (unit: string) => unit.trim().replace(/(?<=\p{L})[.*]+$|\*+$/u, "");
/** What a unit measures, and how large it is. */
function measureOf(unit: string): { kind: string; size: number } | null {
  if (coin.test(unit)) return { kind: currencies[unit] ?? unit, size: 1 };
  for (const name of [unit, unit.toLowerCase()]) {
    const at = scales.findIndex((scale) => Object.hasOwn(scale, name));
    if (at >= 0) return { kind: String(at), size: scales[at][name] };
  }
  return null;
}
/**
 * One unit for a column with several of them: the smallest, and by how much the others are multiplied.
 * null: they measure different things, and nobody can say whether 3 kg are more than 5 €.
 */
function together(good: readonly Written[]): { unit: string; times: Map<string, number> } | null | undefined {
  const units = [...new Set(good.flatMap(({ before, after }) => [bare(before), bare(after)]).filter(Boolean))];
  const measures = units.map(measureOf);
  if (units.length < 2 || !measures.some(Boolean)) return undefined;
  if (measures.some((one) => one?.kind !== measures[0]?.kind)) return null;
  const sizes = measures.map((one) => one?.size ?? 1);
  const least = Math.min(...sizes);
  if (sizes.every((size) => size === least)) return undefined;
  return { unit: units[sizes.indexOf(least)], times: new Map(units.map((unit, at) => [unit, sizes[at] / least])) };
}

const middle = (list: readonly number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
/** Which sign parts the decimals in this column? `asked` is what the maker of the page said about it. */
function decimalOf(list: readonly Written[], language: string, asked?: Decimal): Pick<Numbers, "decimal" | "unsure"> {
  const grouped: Written[] = [];
  const sure = (decimal: string) => ({ decimal: decimal as Decimal, unsure: "" });
  for (const one of list) {
    const { digits } = one;
    const point = digits.lastIndexOf(".");
    const comma = digits.lastIndexOf(",");
    if (point >= 0 && comma >= 0) return sure(point > comma ? "." : ",");
    const at = Math.max(point, comma);
    if (at < 0) continue;
    const mark = digits[at];
    if (digits.indexOf(mark) !== at) return sure(mark === "." ? "," : ".");
    // Something else parts the thousands already.
    if (digits.length - at - 1 !== 3 || /^0[.,]|['’\s\u00a0\u202f]/.test(digits)) return sure(mark);
    grouped.push(one);
  }
  if (!grouped.length) return sure(".");
  // Nothing but groups of three. Amounts of money have two decimals, so there it is a thousand.
  const mark = grouped[0].digits.includes(",") ? "," : ".";
  const other = mark === "." ? "," : ".";
  const coins = list.flatMap(({ before, after }) => [before.trim(), after.trim()]).filter((unit) => coin.test(unit));
  if (coins.length && !coins.some((unit) => dinar.test(unit))) return sure(other);
  const unsure = grouped[0].digits;
  if (asked) return { decimal: asked, unsure };
  // Beside numbers without a sign the better reading is the one of their size: 1.250 kg and 800 kg.
  const others = list.filter((one) => !grouped.includes(one)).flatMap(({ digits }) => Number(digits.replace(/\D/g, "")) || []);
  if (others.length) {
    const far = (value: number) => Math.abs(Math.log(value / middle(others)));
    const thousands = middle(grouped.map(({ digits }) => Number(digits.replace(/\D/g, "")))) || 1;
    return { decimal: far(thousands) < far(thousands / 1000) ? other : mark, unsure };
  }
  // Alone it is what people take it for in this language.
  const parts = new Intl.NumberFormat(language, { numberingSystem: "latn" }).formatToParts(1234567.5);
  const own = (type: "group" | "decimal") => parts.find((part) => part.type === type)?.value;
  return { decimal: (mark === "." ? own("group") === "." : own("decimal") === ".") ? other : mark, unsure };
}

function amount({ digits, sign }: Written, decimal: Decimal): number | null {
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

type Asked = {
  /** Somebody said that these are numbers. Then they may be a little less tidy than when guessing. */
  sure?: boolean;
  decimal?: Decimal;
  /** Real numbers of a workbook. */
  known?: readonly (number | null)[];
};
/** The column as numbers, or null when it is not one of numbers. */
export function readNumbers(cells: readonly string[], language = "en", { sure, decimal: asked, known }: Asked = {}): Numbers | null {
  const share = sure ? 0.5 : 0.8;
  const found = cells.map((cell, at): Written | null => {
    if (!cell) return null;
    const value = known?.[at];
    const one = read(cell);
    return value === null || value === undefined ? one : { ...(one ?? { digits: "", sign: 1, before: "", after: "" }), value };
  });
  const filled = cells.filter(Boolean).length;
  const good = found.filter((one) => one !== null);
  if (!filled || good.length < Math.max(1, filled * share)) return null;
  // Codes, phone and room numbers keep their leading zeros and are no amounts. One of them is enough to tell.
  if (!sure && good.some(({ digits }) => /^0\d/.test(digits))) return null;
  const [before = "", , befores] = most(good.map((one) => one.before));
  const [after = "", , afters] = most(good.map((one) => one.after));
  const one = together(good);
  // 3A, 3B, 4C: many different endings are names, not units.
  if (one === null || befores > 4 || (!one && afters > Math.max(4, good.length * 0.1))) return null;
  const { decimal, unsure } = decimalOf(
    good.filter(({ value }) => value === undefined),
    language,
    asked,
  );
  const values = found.map((cell) => {
    const value = cell && (cell.value ?? amount(cell, decimal));
    if (value === null || !one) return value;
    // Without a unit nobody knows which of them is meant.
    const times = one.times.get(bare(cell?.after || cell?.before || ""));
    return times === undefined ? null : Number((value * times).toFixed(6));
  });
  const list = values.filter((value) => value !== null);
  if (list.length < Math.max(1, filled * share)) return null;
  const lengths = good.map(({ digits, value }) => {
    if (value !== undefined) return Number.isInteger(value) ? 0 : digits.length - 1 - Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
    return digits.includes(decimal) ? digits.length - digits.lastIndexOf(decimal) - 1 : 0;
  });
  if (one) lengths.splice(0, lengths.length, ...list.map((value) => String(value).split(".")[1]?.length ?? 0));
  const decimals = lengths.reduce((longest, length) => Math.max(longest, length), 0);
  const plain = !before && !after && list.every((value) => Number.isInteger(value) && value >= 1000 && value <= 2999) && good.every(({ digits }) => /^\d{4}$/.test(digits));
  return { values, plain, step: Number(`1e-${Math.min(8, decimals)}`), before: befores === 1 && !one ? before : "", after: one ? one.unit : afters === 1 ? after : "", decimal, unsure };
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
/** Only a month counts as its first day. The other way round, "2010/11", it may be a season. */
const monthOnly = /^(\d{1,2})[/-](\d{4})$/;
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
  const short = monthOnly.exec(cell);
  if (short) return dayNumber(Number(short[2]), Number(short[1]), 1);
  if (cell.length > 48 || !/\p{L}/u.test(cell)) return null;
  // "1. März 2024", "March 1, 2024", "1 de marzo de 2024", "Mar 2024", "Friday, 1 March 2024"
  const named = fold(cell)
    .split(/[^\p{L}\p{M}]+/u)
    .map((word) => months().get(word))
    .find((value) => value !== undefined);
  if (named === undefined) return null;
  const numbers = cell.replace(/\d{1,2}[:.h]\d{2}.*$/, "").match(/\d+/g)?.map((digits) => ({ value: Number(digits), long: digits.length })) ?? [];
  const year = numbers.find(({ long }) => long === 4) ?? (numbers.length === 2 ? numbers[1] : undefined);
  if (!year || numbers.length > 2) return null;
  const day = numbers.find((one) => one !== year);
  return dayNumber(century(year.value, year.long), named, day?.value ?? 1);
}

/* Two cells beside each other */

export type Cell = { text: string; /** What a workbook says itself. */ amount: number | null; day: number | null };
/**
 * Whether two cells say the same, also when the versions of a table write it in two ways: 1,234.50 € and 1.234,50 €.
 * That needs a workbook that knows the number or the day. Of two texts nobody can say whether 1.250 and 1250 are one amount.
 */
export function alike(one: Cell, two: Cell): boolean {
  if (one.text === two.text) return true;
  const [sure, other] = (one.amount ?? one.day) === null ? [two, one] : [one, two];
  if (sure.day !== null) return (other.day === null ? [readDate(other.text, "dmy"), readDate(other.text, "mdy")] : [other.day]).includes(sure.day);
  if (sure.amount === null) return false;
  const [here, there] = [read(sure.text), read(other.text)];
  if (!here || !there || bare(here.before) !== bare(there.before) || bare(here.after) !== bare(there.after)) return false;
  return (other.amount === null ? [amount(there, "."), amount(there, ",")] : [other.amount]).includes(sure.amount);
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
/** An address somewhere in a text: "Ida Nox <ida@example.org>". */
const mailAddress = /[^\s@<>"]{1,64}@[^\s@<>"]+\.\p{L}{2,}/u;
const phoneNumber = /^\+?[\d\s()/.-]{7,20}$/;
/** Nine to eleven digits in a row, and no round amount. */
const longNumber = /^\d{6,8}(?!000)\d{3}$/;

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

/** A close look at the first cells, enough to suggest what to do with the column. `days` and `known` are what a workbook says itself. */
export function profileOf(all: readonly string[], language: string, days?: readonly (number | null)[], known?: readonly (number | null)[]): Profile {
  const start = all.slice(0, 1500);
  const cells = start.filter(Boolean);
  const [, , different] = most(cells);
  const longest = cells.reduce((length, cell) => Math.max(length, cell.length), 0);
  // One cell that is far too long says nothing about its column, so the longest one does not count.
  const others = cells.length > 3 ? cells.length - 1 : cells.length;
  const average = (cells.reduce((sum, cell) => sum + cell.length, 0) - (others < cells.length ? longest : 0)) / Math.max(1, others);
  const base = { filled: cells.length, different, average, longest, plain: false, split: "" };
  if (!cells.length) return { ...base, kind: "empty" };
  const share = (test: (cell: string) => boolean) => cells.filter(test).length / cells.length;
  if (share((cell) => pictureName.test(cell) || cell.startsWith("data:image/")) >= 0.6) return { ...base, kind: "picture" };
  if (share((cell) => mailAddress.test(cell)) >= 0.3) return { ...base, kind: "mail" };
  if (readDates(start, days)) return { ...base, kind: "date" };
  if (share((cell) => longNumber.test(cell)) >= 0.8) return { ...base, kind: "phone" };
  const numbers = readNumbers(start, language, { known });
  if (numbers) return { ...base, kind: "number", plain: numbers.plain };
  if (share((cell) => phoneNumber.test(cell) && cell.replace(/\D/g, "").length >= 7) >= 0.6) return { ...base, kind: "phone" };
  return { ...base, kind: "text", split: splitOf(cells, different) };
}

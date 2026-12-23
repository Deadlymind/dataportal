// The part of the page that thinks: search, filters, ranges, sorting, addresses.
// It is one function that refers to nothing outside itself, because its source
// text travels inside the finished file. The home page and the editor run the
// very same function.
import type { PortalColumn, PortalData, Query } from "./types";

export type Facet = {
  column: PortalColumn;
  index: number;
  /** In the order they first appear in the table. */
  values: { text: string; total: number }[];
  /** Value numbers, the most frequent first. */
  ranked: number[];
  /** Value numbers of each entry. */
  of: number[][];
};
export type Extent = {
  column: PortalColumn;
  index: number;
  low: number;
  high: number;
  step: number;
  bins: number;
  of: (number | null)[];
};
export type Survey = {
  /** The entries that fit, in order. */
  rows: number[];
  /** For each facet: how many entries every value would show, given all the other filters. */
  counts: Record<string, number[]>;
  /** For each range: how many entries stand in every part of it. */
  bins: Record<string, number[]>;
};
export type Portal = ReturnType<typeof createPortal>;

export function createPortal(data: PortalData) {
  const { columns, rows, slugs, lang } = data;
  const collator = new Intl.Collator(lang, { numeric: true, sensitivity: "base" });
  const alike: Record<string, string> = { ı: "i", ß: "ss", ø: "o", ł: "l", đ: "d", æ: "ae", œ: "oe", ς: "σ", ى: "ي", "’": "'", "‘": "'", "“": '"', "”": '"' };

  /** Small letters without accents, so that "cafe" finds "Café" and "istanbul" finds "İstanbul". */
  const fold = (text: string): string =>
    text
      .toLocaleLowerCase(lang)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f\u0640\u064b-\u0655\u0670]/g, "")
      .replace(/[ıßøłđæœςى’‘“”]/g, (sign) => alike[sign]);
  /** What was typed as single words. Words in quotation marks belong together. */
  const wordsOf = (text: string): string[] => [...fold(text).matchAll(/"([^"]+)"|[^\s"]+/g)].flatMap((found) => (found[1] ?? found[0]).trim() || []);

  /** Where the words stand in a text, so they can be marked. */
  const find = (text: string, words: readonly string[]): [from: number, to: number][] => {
    if (!words.length) return [];
    let folded = "";
    let position = 0;
    const at: number[] = [];
    for (const sign of text) {
      const own = fold(sign);
      for (let count = 0; count < own.length; count += 1) at.push(position);
      folded += own;
      position += sign.length;
    }
    at.push(position);
    const found: [number, number][] = [];
    for (const word of words) {
      for (let from = folded.indexOf(word); from >= 0; from = folded.indexOf(word, from + word.length)) {
        let end = from + word.length;
        // One letter may have become two ("ß"): mark all of it.
        while (end < at.length - 1 && at[end] === at[end - 1]) end += 1;
        found.push([at[from], at[end]]);
      }
    }
    found.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    return found.reduce<[number, number][]>((list, part) => {
      const last = list.at(-1);
      if (last && part[0] <= last[1]) last[1] = Math.max(last[1], part[1]);
      else list.push([part[0], part[1]]);
      return list;
    }, []);
  };

  let hay: string[] | undefined;
  const haystack = () => {
    hay ??= rows.map((row) => fold(row.filter((_, index) => columns[index].role !== "picture").join("\n")));
    return hay;
  };

  const facets: Facet[] = columns.flatMap((column, index) => {
    if (column.role !== "category") return [];
    const known = new Map<string, number>();
    const values: Facet["values"] = [];
    /** The row in which each value appears first. */
    const firsts: number[] = [];
    const of = rows.map((row, place) => {
      const own: number[] = [];
      for (const part of column.split ? row[index].split(column.split) : [row[index]]) {
        const text = part.trim();
        if (!text) continue;
        // "Red" and "red" are one value, written the way that came first.
        const name = text.toLocaleLowerCase(lang);
        const at = known.get(name) ?? values.push({ text, total: 0 }) - 1;
        if (!known.has(name)) firsts.push(place);
        known.set(name, at);
        if (own.includes(at)) continue;
        own.push(at);
        values[at].total += 1;
      }
      return own;
    });
    const { sorts } = column;
    // What can be more or less stands in that order, everything else by how often it comes.
    const counted = values.length > 0 && (Boolean(sorts) || values.every(({ text }) => /^\d/.test(text)));
    const size = sorts ? firsts.map((row) => sorts[row] ?? Number.POSITIVE_INFINITY) : [];
    const ranked = values.map((_, at) => at).sort((a, b) => (counted ? (sorts && size[a] !== size[b] ? size[a] - size[b] : 0) : values[b].total - values[a].total) || collator.compare(values[a].text, values[b].text));
    return [{ column, index, values, ranked, of }];
  });

  const extents: Extent[] = columns.flatMap((column, index) => {
    const of = column.values;
    const present = of?.filter((value) => value !== null) ?? [];
    if (!of || !present.length) return [];
    const low = present.reduce((least, value) => Math.min(least, value));
    const high = present.reduce((most, value) => Math.max(most, value));
    const step = column.step ?? 1;
    return [{ column, index, low, high, step, bins: Math.max(1, Math.min(26, Math.round((high - low) / step) + 1)), of }];
  });
  const binOf = ({ low, high, bins }: Extent, value: number) => Math.min(bins - 1, Math.floor(((value - low) / (high - low || 1)) * bins));

  const blank = (): Query => ({ words: "", picks: {}, ranges: {}, sort: "", view: "", page: 1, entry: -1, list: null });
  /** Whether anything narrows the entries down. */
  const narrowed = (query: Query): boolean => Boolean(query.words.trim() || Object.keys(query.picks).length || Object.keys(query.ranges).length);
  /** Choose a value, or let go of it again. */
  const pick = (query: Query, key: string, value: string): Query => {
    const now = query.picks[key] ?? [];
    const next = now.includes(value) ? now.filter((one) => one !== value) : [...now, value];
    const { [key]: _, ...others } = query.picks;
    return { ...query, page: 1, picks: next.length ? { ...others, [key]: next } : others };
  };
  /** Set the limits of a range. Limits at its ends count as none. */
  const limit = (query: Query, key: string, low: number | null, high: number | null): Query => {
    const extent = extents.find(({ column }) => column.key === key);
    const { [key]: _, ...others } = query.ranges;
    if (!extent) return { ...query, page: 1, ranges: others };
    const [from, to] = low !== null && high !== null && low > high ? [high, low] : [low, high];
    const least = from !== null && from > extent.low ? from : null;
    const most = to !== null && to < extent.high ? to : null;
    return { ...query, page: 1, ranges: least === null && most === null ? others : { ...others, [key]: [least, most] } };
  };

  const orders = new Map<string, number[]>();
  /** All entries in the order of a column. What is no number stands behind the numbers, and empty cells come last, whichever way round. */
  const ordered = (sort: string): number[] => {
    const known = orders.get(sort);
    if (known) return known;
    const list = rows.map((_, row) => row);
    const down = sort.startsWith("-");
    const index = columns.findIndex(({ key }) => key === sort.slice(down ? 1 : 0));
    if (index >= 0) {
      const values = columns[index].values ?? columns[index].sorts;
      list.sort((a, b) => {
        const one = values?.[a] ?? rows[a][index];
        const two = values?.[b] ?? rows[b][index];
        if (one === "" || two === "") return Number(one === "") - Number(two === "") || a - b;
        if (typeof one !== typeof two) return typeof one === "number" ? -1 : 1;
        const way = typeof one === "number" && typeof two === "number" ? one - two : collator.compare(String(one), String(two));
        return (down ? -way : way) || a - b;
      });
    }
    orders.set(sort, list);
    return list;
  };

  /* Along the time */

  /** Years and dates that a timeline can stand on. */
  const time = extents.find(({ column }) => column.role === "date" || column.plain);
  const yearOf = (value: number) => (time?.column.role === "date" ? new Date(value * 864e5).getUTCFullYear() : value);
  const years = time ? yearOf(time.high) - yearOf(time.low) : 0;
  const steps = years > 60 ? "decades" : years < 2 && time?.column.role === "date" ? "months" : "years";
  /** The decade, year or month an entry belongs to, as the span asks for. Later ones have larger numbers. */
  const partOf = (row: number): number => {
    const value = time?.of[row] ?? null;
    if (value === null) return Number.POSITIVE_INFINITY;
    return steps === "decades" ? Math.floor(yearOf(value) / 10) : steps === "months" ? yearOf(value) * 12 + new Date(value * 864e5).getUTCMonth() : yearOf(value);
  };
  /** All entries along the time, forwards unless it is sorted the other way. Any other order counts inside each decade, year or month. */
  const along = (sort: string): number[] => {
    if (!time || sort === `-${time.column.key}`) return ordered(sort);
    if (!sort || sort === time.column.key) return ordered(time.column.key);
    const known = orders.get(`along ${sort}`);
    if (known) return known;
    const list = [...ordered(sort)].sort((a, b) => (partOf(a) === partOf(b) ? 0 : partOf(a) - partOf(b)));
    orders.set(`along ${sort}`, list);
    return list;
  };

  /** Goes through all entries once. An entry that fails one filter only still counts for that filter's own values. */
  const survey = (query: Query, timed = false): Survey => {
    const words = wordsOf(query.words);
    const text = words.length ? haystack() : [];
    const picked = facets.map(({ column, values }) => {
      const chosen = query.picks[column.key];
      return chosen?.length ? values.map((value) => chosen.includes(value.text)) : null;
    });
    const limits = extents.map(({ column }) => query.ranges[column.key] ?? null);
    const counts = facets.map(({ values }) => values.map(() => 0));
    const bins = extents.map((extent) => Array.from({ length: extent.bins }, () => 0));
    const fits = rows.map((_, row) => {
      if (!words.every((word) => text[row].includes(word))) return false;
      let failed = -1;
      let times = 0;
      picked.forEach((chosen, at) => {
        if (!chosen || facets[at].of[row].some((value) => chosen[value])) return;
        failed = at;
        times += 1;
      });
      limits.forEach((range, at) => {
        if (!range) return;
        const value = extents[at].of[row];
        if (value !== null && (range[0] === null || value >= range[0]) && (range[1] === null || value <= range[1])) return;
        failed = facets.length + at;
        times += 1;
      });
      if (times > 1) return false;
      facets.forEach(({ of }, at) => {
        if (!times || failed === at) for (const value of of[row]) counts[at][value] += 1;
      });
      extents.forEach((extent, at) => {
        const value = extent.of[row];
        if (value !== null && (!times || failed === facets.length + at)) bins[at][binOf(extent, value)] += 1;
      });
      return !times;
    });
    return {
      rows: (timed ? along(query.sort) : ordered(query.sort)).filter((row) => fits[row]),
      counts: Object.fromEntries(facets.map(({ column }, at) => [column.key, counts[at]])),
      bins: Object.fromEntries(extents.map(({ column }, at) => [column.key, bins[at]])),
    };
  };

  /* Addresses: everything someone has set stands in the link, readable */

  const day = (value: number): string => new Date(value * 864e5).toISOString().slice(0, 10);
  const written = (value: number | null, column: PortalColumn): string => (value === null ? "" : column.role === "date" ? day(value) : String(value));
  const read = (text: string, column: PortalColumn): number | null => {
    if (!text.trim()) return null;
    const value = column.role === "date" ? Date.parse(`${text}T00:00:00Z`) / 864e5 : Number(text);
    return Number.isFinite(value) ? value : null;
  };
  const address = (query: Query): string => {
    const out = new URLSearchParams();
    if (query.words.trim()) out.set("q", query.words.trim());
    for (const { column } of facets) for (const value of query.picks[column.key] ?? []) out.append(column.key, value);
    for (const { column } of extents) {
      const range = query.ranges[column.key];
      if (range) out.set(column.key, `${written(range[0], column)}..${written(range[1], column)}`);
    }
    if (query.sort) out.set("sort", query.sort);
    if (query.view) out.set("view", query.view);
    if (query.page > 1) out.set("page", String(query.page));
    if (query.list) out.set("list", query.list.map((row) => slugs[row]).join(","));
    if (query.entry >= 0) out.set("entry", slugs[query.entry]);
    const text = out.toString().replaceAll("%2C", ",");
    return text && `#${text}`;
  };
  /** Reads an address again. What does not exist in this table is left out. */
  const parse = (text: string): Query => {
    const given = new URLSearchParams(text.slice(text.indexOf("#") + 1));
    const query = blank();
    query.words = (given.get("q") ?? "").slice(0, 200);
    for (const { column, values } of facets) {
      const asked = given.getAll(column.key).map((value) => value.toLocaleLowerCase(lang));
      const known = values.filter((value) => asked.includes(value.text.toLocaleLowerCase(lang)));
      if (known.length) query.picks[column.key] = known.map((value) => value.text);
    }
    let next = query;
    for (const { column } of extents) {
      const ends = given.get(column.key)?.split("..");
      if (ends?.length === 2) next = limit(next, column.key, read(ends[0], column), read(ends[1], column));
    }
    const sort = given.get("sort") ?? "";
    const view = given.get("view") ?? "";
    const page = Number.parseInt(given.get("page") ?? "", 10);
    const rowOf = (slug: string) => {
      const row = slugs.indexOf(slug);
      return row < 0 ? [] : [row];
    };
    return {
      ...next,
      sort: columns.some(({ key }) => key === sort.replace(/^-/, "")) ? sort : "",
      view: view === "cards" || view === "table" || view === "gallery" || view === "timeline" ? view : "",
      page: page > 1 ? page : 1,
      entry: rowOf(given.get("entry") ?? "")[0] ?? -1,
      list: given.has("list") ? [...new Set((given.get("list") ?? "").split(",").flatMap(rowOf))] : null,
    };
  };

  /* Numbers and dates in words */

  const latin = { numberingSystem: "latn", timeZone: "UTC", calendar: "gregory" };
  const dates = new Intl.DateTimeFormat(lang, { ...latin, dateStyle: "medium" });
  const months = new Intl.DateTimeFormat(lang, { ...latin, month: "long", year: "numeric" });
  const plain = new Intl.NumberFormat(lang, { numberingSystem: "latn", useGrouping: false, maximumFractionDigits: 8 });
  const grouped = new Intl.NumberFormat(lang, { numberingSystem: "latn", maximumFractionDigits: 8 });
  /** 12.50, not 12.5, where the column has hundredths. */
  const hundredths = new Intl.NumberFormat(lang, { numberingSystem: "latn", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const inWords = (value: number, column: PortalColumn): string => {
    if (column.role === "date") return dates.format(new Date(value * 864e5));
    const { before = "", after = "" } = column;
    const form = column.plain ? plain : column.step === 0.01 && !Number.isInteger(value) ? hundredths : grouped;
    return `${before}${/\p{L}$/u.test(before) ? "\u00a0" : ""}${form.format(value)}${/^\p{L}/u.test(after) ? "\u00a0" : ""}${after}`;
  };

  /** How many of something. */
  const amount = (count: number): string => grouped.format(count);

  /** Entries in groups along the time. */
  const periods = (list: readonly number[]): { name: string; rows: number[] }[] => {
    const nameOf = (row: number) => {
      const value = time?.of[row] ?? null;
      if (value === null) return "";
      const decade = Math.floor(yearOf(value) / 10) * 10;
      return steps === "decades" ? `${decade}–${decade + 9}` : steps === "months" ? months.format(new Date(value * 864e5)) : String(yearOf(value));
    };
    const groups: { name: string; rows: number[] }[] = [];
    for (const row of time ? list : []) {
      const name = nameOf(row);
      const last = groups.at(-1);
      if (last && last.name === name) last.rows.push(row);
      else groups.push({ name, rows: [row] });
    }
    return groups;
  };

  return {
    data,
    columns,
    rows,
    slugs,
    facets,
    extents,
    time,
    title: columns.findIndex(({ role }) => role === "title"),
    picture: columns.findIndex(({ role }) => role === "picture"),
    fold,
    wordsOf,
    find,
    blank,
    narrowed,
    pick,
    limit,
    ordered,
    along,
    survey,
    address,
    parse,
    written,
    read,
    inWords,
    amount,
    periods,
  };
}

// The words this engine speaks in. Nothing here ends up in the finished page.

/** A table as it was read: texts, exactly as the cells show them. */
export type Sheet = {
  headers: string[];
  rows: string[][];
  /** Columns whose heading was empty and got a name from us. */
  generated?: number[];
  /** Lines that stood above the headings, such as the title of a report. */
  above?: string[];
  /** Columns with real dates in the workbook: days since 1970 for each row. */
  days?: Record<number, (number | null)[]>;
  /** Columns with real numbers in the workbook, as the cells show them: 50 for 50 %. */
  amounts?: Record<number, (number | null)[]>;
  /** What is hidden in the workbook and was left out. */
  left?: { rows: number; columns: number };
};

/** What a column does on the page. */
export const roles = ["title", "picture", "category", "range", "text", "hidden"] as const;
export type Role = (typeof roles)[number];

/** One column with its job. The order of the slots is the order on the page. */
export type Slot = {
  source: number;
  role: Role;
  /** Another heading for visitors. */
  name?: string;
  /** Also on the card, or only on the page of the entry. */
  card: boolean;
  /** Cells hold several values, parted by this sign. */
  split?: string;
  /** How 03/04/2024 is meant, when the column itself does not tell. */
  order?: "dmy" | "mdy";
  /** Which sign parts the decimals in 1.250, when the column itself does not tell. */
  decimal?: "." | ",";
  /** Why a column started out hidden. */
  because?: "private" | "new" | "empty" | "second";
};

export const views = ["cards", "table", "gallery", "timeline"] as const;
export type View = (typeof views)[number];
export const looks = ["index", "exhibition", "ledger"] as const;
export type Look = (typeof looks)[number];
export type Scheme = "auto" | "light" | "dark";
export const pageSizes = [6, 12, 24, 48] as const;

/** Which rows go out: those with one of the values in this column. */
export type Publish = {
  /** -1 when the column is not in the table any more. Then nothing goes out until somebody has decided. */
  column: number;
  values: string[];
  /** All values the maker has seen. Others came later and wait for a decision. */
  known?: string[];
  /** The heading of a column that is gone. */
  lost?: string;
};

export type Settings = {
  title: string;
  summary: string;
  look: Look;
  scheme: Scheme;
  /** The colour of the large areas, and the one of the tabs and marks. */
  accent: string;
  tab: string;
  /** The layouts a visitor can choose from, the first one being the start. */
  views: View[];
  pageSize: number;
  shortlist: boolean;
  /** Put the letters into the file, so it looks the same everywhere. */
  letters: boolean;
  publish: Publish | null;
  /** What the shortlists of visitors are kept under. It is fixed with the first download, so that another title does not empty them. Until then it is empty. */
  id?: string;
  /** False: entries that came with the last version are not marked as new. */
  marks?: boolean;
  slots: Slot[];
};

/* What the page itself works with */

export type PortalColumn = {
  name: string;
  /** Its name in the address of a view. */
  key: string;
  role: "title" | "picture" | "category" | "number" | "date" | "text";
  /** Shown on cards too. */
  card: boolean;
  split?: string;
  /** Numbers, or days since 1970, for each entry. */
  values?: (number | null)[];
  /** The same for a column without a range, where its texts alone would be put in a wrong order. */
  sorts?: (number | null)[];
  step?: number;
  /** Years and the like: no separators for thousands. */
  plain?: boolean;
  before?: string;
  after?: string;
  long?: boolean;
  /** Column number in the table. Only the editor needs it. */
  source?: number;
};

export type PortalData = {
  id: string;
  lang: string;
  rtl: boolean;
  columns: PortalColumn[];
  rows: string[][];
  /** The address of each entry. */
  slugs: string[];
  /** Pictures inside the file. A cell in the picture column says "#3" or holds an address. */
  pictures: string[];
  /** Entries that are new since the last version. */
  fresh?: number[];
};

/** Every word the page says itself. "count" carries one form for each plural of the language. */
export type Labels = Record<
  | "search"
  | "searchAll"
  | "count"
  | "show"
  | "filter"
  | "clear"
  | "remove"
  | "sort"
  | "original"
  | "ascending"
  | "descending"
  | "layout"
  | View
  | "more"
  | "less"
  | "from"
  | "to"
  | "nothing"
  | "previous"
  | "next"
  | "page"
  | "back"
  | "keep"
  | "kept"
  | "keepAll"
  | "keepName"
  | "dropName"
  | "shortlist"
  | "empty"
  | "print"
  | "copyText"
  | "copyLink"
  | "copied"
  | "emptyList"
  | "untitled"
  | "fresh"
  | "undated"
  | "results"
  | "cut"
  | "script",
  string
>;

export type PageOptions = {
  title: string;
  summary: string;
  look: Look;
  scheme: Scheme;
  accent: string;
  tab: string;
  views: View[];
  pageSize: number;
  shortlist: boolean;
  letters: boolean;
};

/** Everything the finished page is made of, apart from its program. */
export type PortalPage = { data: PortalData; labels: Labels; options: PageOptions };

export type Query = {
  words: string;
  /** Chosen values by column key. */
  picks: Record<string, string[]>;
  /** Limits by column key; null leaves that end open. */
  ranges: Record<string, [low: number | null, high: number | null]>;
  /** A column key, with "-" in front for the other way round. */
  sort: string;
  view: View | "";
  page: number;
  /** The entry whose page is open, or -1. */
  entry: number;
  /** The shortlist, when it is being looked at. */
  list: number[] | null;
};

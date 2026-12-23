// The words of the finished page, in the language the editor is set to.
import { locale, plural, t } from "../i18n";
import type { Labels } from "./types";

/** "one={count} entry||other={count} entries": one form for every plural this language has. */
function counts(say: (count: number) => string): string {
  const rules = new Intl.PluralRules(locale());
  const forms = new Map<string, string>();
  for (const count of [1, 2, 3, 5, 11, 21, 100, 0, 1_000_000]) {
    const name = rules.select(count);
    if (!forms.has(name)) forms.set(name, say(count).replace(String(count), "{count}"));
  }
  return [...forms].map(([name, form]) => `${name}=${form}`).join("||");
}

export const pageLabels = (): Labels => ({
  search: t("Search"),
  searchAll: t("Search all fields"),
  count: counts((count) => plural(count, "{count} entry", "{count} entries")),
  show: counts((count) => plural(count, "Show {count} entry", "Show {count} entries")),
  filter: t("Filter"),
  clear: t("Clear filters"),
  remove: t("Remove the filter {name}"),
  sort: t("Sort by"),
  original: t("Original order"),
  ascending: t("{name}, ascending"),
  descending: t("{name}, descending"),
  layout: t("Layout"),
  cards: t("Cards"),
  table: t("Table"),
  gallery: t("Gallery"),
  timeline: t("Timeline"),
  more: t("Show all {count}"),
  less: t("Show fewer"),
  from: t("From"),
  to: t("To"),
  nothing: t("No matches. Try another search or clear the filters."),
  previous: t("Previous"),
  next: t("Next"),
  page: t("Page {page} of {pages}"),
  back: t("Back to the results"),
  keep: t("Keep"),
  kept: t("Kept"),
  keepAll: t("Keep all"),
  keepName: t("Keep {name} on the shortlist"),
  dropName: t("Take {name} off the shortlist"),
  shortlist: t("Shortlist"),
  empty: t("Empty the shortlist"),
  print: t("Print"),
  copyText: t("Copy as text"),
  copyLink: t("Copy link"),
  copied: t("Copied"),
  emptyList: t("Nothing here yet. Press Keep on an entry and it waits in this list."),
  untitled: t("Entry {number}"),
  fresh: t("New"),
  undated: t("Without a date"),
  results: t("Results"),
  cut: t("Only the first {count} entries are printed. Set a filter to print others."),
  script: t("Search and filters need JavaScript. These are the first entries."),
});

"use client";
// The collection on the home page: one table, looked at through the same core
// that runs in every finished page.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rtl, t } from "@/i18n";
import { buildPage } from "@/portal/build";
import { createPortal } from "@/portal/core";
import { pageLabels } from "@/portal/labels";
import type { Query, Sheet } from "@/portal/types";
import { at, museum, pictureFor, rowNamed } from "@/sample/museum";
import { sampleSettings } from "@/sample/settings";
import { useLocale } from "@/use-locale";

/** What stands in the search field when the page opens. It is a colour of the table, so it is found in every language. */
const opening = (lang: string) => t("Yellow").toLocaleLowerCase(lang);

export function useMuseum() {
  const lang = useLocale();
  // biome-ignore lint/correctness/useExhaustiveDependencies: the texts of the sample follow the language
  const original = useMemo(museum, [lang]);
  const [edited, setEdited] = useState<Sheet | null>(null);
  const sheet = edited ?? original;
  const built = useMemo(() => buildPage({ sheet, settings: sampleSettings(), picture: pictureFor }, lang, rtl(), pageLabels()), [sheet, lang]);
  const portal = useMemo(() => createPortal(built.data), [built]);
  const [query, setQuery] = useState<Query>(() => ({ ...portal.blank(), words: opening(lang) }));
  const [chosen, setChosen] = useState(() => rowNamed("Professor Duck"));
  const touched = useRef(false);

  // A shared address wins over the demonstration.
  useEffect(() => {
    const read = () => {
      if (!location.hash.includes("=")) return;
      const next = portal.parse(location.hash);
      touched.current = true;
      setQuery({ ...next, entry: -1 });
      if (next.entry >= 0) setChosen(next.entry);
    };
    if (!touched.current) read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [portal]);

  // Another language brings another table: words and values of the old one mean nothing in it.
  const spoken = useRef(lang);
  useEffect(() => {
    if (spoken.current === lang) return;
    spoken.current = lang;
    setEdited(null);
    setQuery({ ...portal.blank(), words: opening(lang) });
  }, [lang, portal]);

  const survey = useMemo(() => portal.survey(query), [portal, query]);
  const ask = useCallback(
    (next: Query) => {
      touched.current = true;
      setQuery(next);
    },
    [],
  );
  // The address of this page is the address of the view, as it will be in the finished file.
  useEffect(() => {
    if (!touched.current) return;
    const timer = setTimeout(() => {
      try {
        history.replaceState(history.state, "", portal.address(query) || location.pathname + location.search);
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [portal, query]);

  const write = useCallback(
    (row: number, column: number, text: string) => {
      setEdited((before) => {
        const now = before ?? original;
        return { ...now, rows: now.rows.map((cells, index) => (index === row ? cells.map((cell, place) => (place === column ? text : cell)) : cells)) };
      });
    },
    [original],
  );
  const restore = useCallback(() => setEdited(null), []);

  return { lang, sheet, changed: edited !== null, original, built, portal, query, ask, survey, chosen, choose: setChosen, write, restore, columns: at };
}
export type Museum = ReturnType<typeof useMuseum>;

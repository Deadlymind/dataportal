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

/** The address of a view of this page. This site has two designs, and only this one has the wall, so the address asks for it. */
export function addressOf(view: string): string {
  const { pathname, searchParams } = new URL(location.href);
  searchParams.delete("look");
  if (view) searchParams.set("look", "new");
  const search = searchParams.toString();
  return `${pathname}${search ? `?${search}` : ""}${view}`;
}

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
  /** Who asked for what is shown: nobody yet, a shared address, or the visitor. */
  const [asked, setAsked] = useState<"nobody" | "address" | "visitor">("nobody");

  // A shared address wins over the demonstration. It speaks the language of the
  // one who sent it, so it is read again as soon as that language has arrived.
  useEffect(() => {
    const read = () => {
      if (!location.hash.includes("=")) return;
      const next = portal.parse(location.hash);
      setAsked("address");
      setQuery({ ...next, entry: -1 });
      if (next.entry >= 0) setChosen(next.entry);
      // Whoever copies the address now passes on this design as well.
      history.replaceState(history.state, "", addressOf(location.hash));
    };
    if (asked !== "visitor") read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [asked, portal]);

  // Another language brings another table: words and values of the old one mean nothing in it.
  const spoken = useRef(lang);
  useEffect(() => {
    if (spoken.current === lang) return;
    spoken.current = lang;
    setEdited(null);
    if (asked === "address") return;
    setQuery({ ...portal.blank(), words: opening(lang) });
    if (asked === "nobody") return;
    setAsked("nobody");
    history.replaceState(history.state, "", addressOf(""));
  }, [asked, lang, portal]);

  const survey = useMemo(() => portal.survey(query), [portal, query]);
  const ask = useCallback((next: Query) => {
    setAsked("visitor");
    setQuery(next);
  }, []);
  /** Takes another card. From then on the address does not decide any more which one it is. */
  const choose = useCallback((row: number) => {
    setAsked((now) => (now === "address" ? "visitor" : now));
    setChosen(row);
  }, []);
  // The address of this page is the address of the view, as it will be in the finished file.
  useEffect(() => {
    if (asked !== "visitor") return;
    const timer = setTimeout(() => {
      try {
        history.replaceState(history.state, "", addressOf(portal.address(query)));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [asked, portal, query]);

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

  return { lang, sheet, changed: edited !== null, original, built, portal, query, asked, ask, survey, chosen, choose, write, restore, columns: at };
}
export type Museum = ReturnType<typeof useMuseum>;

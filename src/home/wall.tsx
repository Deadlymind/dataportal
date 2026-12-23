"use client";
// The first screen: a cabinet with one drawer for every kind of umbrella. What
// the search finds comes up out of its drawer. Behind the second door lies the
// same table as cells.
import { LayoutGrid, Search, Table2, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { handOver } from "@/handover";
import { plural, t } from "@/i18n";
import type { Facet } from "@/portal/core";
import { Span } from "@/ui/span";
import { Drawer } from "./drawer";
import { Raw } from "./raw";
import type { Museum } from "./use-museum";
import "./wall.css";

type Door = "drawers" | "cells";
const slots = 8;

export function Wall({ museum, onOpen }: { museum: Museum; onOpen: (row: number) => void }) {
  const { portal, built, query, ask, survey, columns } = museum;
  const wall = useRef<HTMLDivElement>(null);
  const [door, setDoor] = useState<Door>("drawers");
  const [moving, setMoving] = useState(false);
  const [by, setBy] = useState<number>(columns.type);
  const [byHand, setByHand] = useState<Record<string, boolean>>({});
  const facetOf = (source: number) => portal.facets.find(({ column }) => column.source === source);
  const drawers = facetOf(by) ?? portal.facets[0];
  const condition = facetOf(columns.state);
  const year = portal.extents.find(({ column }) => column.source === columns.year);
  const words = useMemo(() => portal.wordsOf(query.words), [portal, query.words]);
  const narrowed = portal.narrowed(query);

  // Drawers opened by hand close again when the question changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new question is exactly what this waits for
  useEffect(() => setByHand({}), [query, by]);

  /** Cards fly to their cells and back, where the browser can do that. */
  const change = (next: Door) => {
    if (next === door) return;
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return setDoor(next);
    flushSync(() => setMoving(true));
    document
      .startViewTransition(() => flushSync(() => setDoor(next)))
      .finished.catch(() => undefined)
      .finally(() => setMoving(false));
  };
  const nameOf = (row: number) => (moving && narrowed && survey.rows.length <= 24 && survey.rows.includes(row) ? `card-${row}` : undefined);

  /** Down from the search field into the cards, and on with the arrows. */
  const walk = (event: KeyboardEvent) => {
    if ((event.key !== "ArrowDown" && event.key !== "ArrowUp") || door !== "drawers" || !(event.target instanceof HTMLElement)) return;
    const strips = [...(wall.current?.querySelectorAll<HTMLElement>("[data-strip]") ?? [])];
    const now = strips.indexOf(event.target);
    if (now < 0 && !event.target.matches("[data-search-field]")) return;
    const next = strips[now + (event.key === "ArrowDown" ? 1 : -1)];
    event.preventDefault();
    if (next) next.focus();
    else if (event.key === "ArrowUp") wall.current?.querySelector<HTMLElement>("[data-search-field]")?.focus();
  };

  const toEditor = () => {
    handOver({ ...(museum.changed ? { sheet: museum.sheet } : {}), address: portal.address(query) });
    location.href = "/editor/";
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only passes on the arrow keys of the fields and links inside
    <div className="wall" ref={wall} onKeyDown={walk}>
      <form className="asking" onSubmit={(event) => event.preventDefault()}>
        <p className="asking-tab" aria-hidden="true">
          <Search size={17} strokeWidth={2.2} />
          Search
        </p>
        <p className="tally">
          <strong>{survey.rows.length}</strong> / {portal.rows.length}
          <span className="hide" role="status" data-user-content="">
            {plural(survey.rows.length, "{count} entry", "{count} entries")}
          </span>
        </p>
        <div className="asking-field">
          <label className="hide" htmlFor="wall-search">
            Search all fields
          </label>
          <input id="wall-search" type="text" inputMode="search" enterKeyHint="search" data-search-field="" value={query.words} placeholder={t("Type anything")} autoComplete="off" spellCheck={false} onChange={(event) => ask({ ...query, words: event.target.value })} />
          {query.words ? (
            <button
              type="button"
              aria-label="Clear"
              onClick={() => {
                ask({ ...query, words: "" });
                wall.current?.querySelector<HTMLElement>("[data-search-field]")?.focus();
              }}
            >
              <X size={20} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {condition ? <Tabs facet={condition} museum={museum} /> : null}
        {year ? (
          <fieldset className="asking-years">
            <legend data-user-content="">{year.column.name}</legend>
            <Span portal={portal} extent={year} bins={survey.bins[year.column.key]} range={query.ranges[year.column.key]} onRange={(low, high) => ask(portal.limit(query, year.column.key, low, high))} from={t("From")} to={t("To")} />
          </fieldset>
        ) : null}
        <label className="asking-sort" data-user-content="">
          <span>{built.labels.sort}</span>
          <select value={query.sort} onChange={(event) => ask({ ...query, sort: event.target.value })}>
            <option value="">{built.labels.original}</option>
            {portal.columns.filter(({ role, long }) => role !== "picture" && !long).flatMap(({ key, name }) => [
              <option key={key} value={key}>
                {built.labels.ascending.replace("{name}", () => name)}
              </option>,
              <option key={`-${key}`} value={`-${key}`}>
                {built.labels.descending.replace("{name}", () => name)}
              </option>,
            ])}
          </select>
        </label>
        <button type="button" className="asking-clear" title={narrowed ? undefined : t("No filter")} aria-disabled={!narrowed} onClick={() => narrowed && ask({ ...portal.blank(), sort: query.sort })}>
          Clear filters
        </button>
      </form>

      <div className="cabinet">
        <div className="lintel">
          <p className="plaque" data-user-content="">
            {t("Museum of Lost Umbrellas")}
          </p>
          {door === "drawers" ? (
            <label className="by">
              <span>Drawers by</span>
              <select value={by} data-user-content="" onChange={(event) => setBy(Number(event.target.value))}>
                {portal.facets
                  .filter(({ column }) => !column.split)
                  .map(({ column }) => (
                    <option key={column.key} value={column.source}>
                      {column.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <button type="button" className="undo-cells" title={museum.changed ? undefined : t("Nothing to undo")} aria-disabled={!museum.changed} onClick={museum.restore}>
              Undo my changes
            </button>
          )}
          <fieldset className="doors" aria-label="View">
            <button type="button" aria-pressed={door === "drawers"} onClick={() => change("drawers")}>
              <LayoutGrid size={18} aria-hidden="true" />
              Drawers
            </button>
            <button type="button" aria-pressed={door === "cells"} onClick={() => change("cells")}>
              <Table2 size={18} aria-hidden="true" />
              Spreadsheet
            </button>
          </fieldset>
        </div>
        <div className="inside">
          {door === "drawers" ? (
            <ol className="drawers">
              {Array.from({ length: slots }, (_, place) => {
                // A kind somebody has just made up needs a place too: the last drawer takes all that are left.
                const inside = (value: number) => value === place || (place === slots - 1 && value > place);
                const name = drawers.values.flatMap(({ text }, value) => (inside(value) ? [text] : [])).join(", ");
                if (!name) return <li key={`empty-${place}`} className="drawer blank" aria-hidden="true" />;
                const found = survey.rows.filter((row) => drawers.of[row].some(inside));
                // Whoever sorts wants to see the order, so sorting opens the drawers too.
                const open = byHand[name] ?? ((narrowed || query.sort !== "") && found.length > 0);
                return (
                  <Drawer
                    key={name}
                    name={name}
                    place={place}
                    total={drawers.of.filter((own) => own.some(inside)).length}
                    rows={found}
                    open={open}
                    words={words}
                    museum={museum}
                    onToggle={() => setByHand((before) => ({ ...before, [name]: !open }))}
                    onOpen={onOpen}
                    nameOf={nameOf}
                  />
                );
              })}
            </ol>
          ) : (
            <Raw museum={museum} words={words} narrowed={narrowed} nameOf={nameOf} />
          )}
        </div>
        <div className="sill">
          <p>{door === "drawers" ? t("Search, open a drawer, pull a card. The page you save has the same search, filters and sorting.") : t("The table behind it. Change a cell and its card changes too.")}</p>
          <button type="button" className="btn" onClick={toEditor}>
            Open this collection in the editor
          </button>
        </div>
      </div>
    </div>
  );
}

/** The values of one column as guide tabs. Several can be chosen at once. */
function Tabs({ facet, museum: { portal, query, ask, survey } }: { facet: Facet; museum: Museum }) {
  const { column, values } = facet;
  const chosen = query.picks[column.key] ?? [];
  return (
    <fieldset className="asking-tabs">
      <legend data-user-content="">{column.name}</legend>
      {values.map(({ text }, at) => (
        <button key={text} type="button" aria-pressed={chosen.includes(text)} data-user-content="" onClick={() => ask(portal.pick(query, column.key, text))}>
          {text}
          <span>{survey.counts[column.key][at]}</span>
        </button>
      ))}
    </fieldset>
  );
}

"use client";
// The drawer with everything that belongs to the page as a whole.
import type { CSSProperties } from "react";
import { t } from "@/i18n";
import { colourPairs, viewsFor } from "@/portal/detect";
import { type Look, pageSizes, type Scheme, type View, views } from "@/portal/types";
import type { Bench } from "./use-project";
import "./forms.css";

const lookNames: Record<Look, string> = { index: "Index cards", exhibition: "Exhibition", ledger: "Ledger" };
const viewNames: Record<View, string> = { cards: "Cards", table: "Table", gallery: "Gallery", timeline: "Timeline" };
const schemes: { id: Scheme; name: string }[] = [
  { id: "auto", name: "As the device" },
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
];
const pairNames = ["Teal and vermilion", "Navy and yellow", "Plum and copper", "Moss and pink", "Slate and blue", "Rust and sea green"];

/** The three looks in a few strokes each. */
function Sketch({ look }: { look: Look }) {
  const card = (x: number, y: number) => (
    <g key={`${x} ${y}`}>
      <path className="b" d={`M${x + 3} ${y - 4}h12v4h-12z`} />
      <path className="c" d={`M${x} ${y}h26v17h-26z`} />
      <path className="d" d={`M${x + 3} ${y + 4}h11v2h-11zM${x + 3} ${y + 8}h9v1.500h-9zM${x + 3} ${y + 11}h9v1.500h-9z`} />
      <path className="a" d={`M${x + 17} ${y + 3}h6v11h-6z`} />
    </g>
  );
  return (
    <svg viewBox="0 0 96 62" aria-hidden="true">
      <path className="g" d="M0 0h96v62H0z" />
      {look === "index" ? (
        <>
          <path className="a" d="M0 0h96v14H0z" />
          <path className="c" d="M5 5h30v4H5z" />
          {[20, 47].flatMap((y) => [5, 35, 65].map((x) => card(x, y + 3)))}
        </>
      ) : look === "exhibition" ? (
        <>
          <path className="a" d="M5 6h62v7H5z" />
          <path className="l" d="M0 18h96v1H0z" />
          {[5, 28, 51, 74].map((x) => (
            <g key={x}>
              <path className="a" d={`M${x} 24h18v23h-18z`} />
              <path className="d" d={`M${x} 50h13v2h-13zM${x} 54h9v1.500h-9z`} />
            </g>
          ))}
        </>
      ) : (
        <>
          <path className="d" d="M5 5h38v4H5z" />
          <path className="a" d="M5 12h86v1H5zM5 14h86v1H5z" />
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <g key={row}>
              <path className="a" d={`M5 ${19 + row * 7}h5v5h-5z`} />
              <path className="d" d={`M13 ${20 + row * 7}h22v2h-22zM42 ${20 + row * 7}h14v1.500h-14zM62 ${20 + row * 7}h8v1.500h-8zM76 ${20 + row * 7}h12v1.500h-12z`} />
              <path className="l" d={`M5 ${25 + row * 7}h86v.6h-86z`} />
            </g>
          ))}
        </>
      )}
    </svg>
  );
}

export function StyleDrawer({ bench }: { bench: Bench }) {
  const { project, change, lang } = bench;
  const { sheet, settings } = project;
  const { title, summary, look, accent, tab, scheme, views: chosen, pageSize, shortlist, letters, slots } = settings;
  const possible = viewsFor(sheet, slots, lang);
  /** The first one is where visitors arrive. */
  const setViews = (list: readonly View[], first = chosen[0]) => {
    const kept = views.filter((view) => list.includes(view));
    if (kept.length) change({ views: kept.includes(first) ? [first, ...kept.filter((view) => view !== first)] : kept });
  };
  return (
    <div className="form">
      <div className="field">
        <label htmlFor="page-title">{t("Website title")}</label>
        <input id="page-title" value={title} maxLength={140} onChange={(event) => change({ title: event.target.value }, "title")} />
      </div>
      <div className="field">
        <label htmlFor="page-summary">{t("Description")}</label>
        <textarea id="page-summary" rows={3} maxLength={400} value={summary} onChange={(event) => change({ summary: event.target.value }, "summary")} />
      </div>

      <fieldset>
        <legend>{t("Look")}</legend>
        <div className="looks">
          {(Object.keys(lookNames) as Look[]).map((one) => (
            <label key={one}>
              <input type="radio" name="look" checked={look === one} onChange={() => change({ look: one })} />
              <span style={{ "--a": accent, "--b": tab } as CSSProperties}>
                <Sketch look={one} />
                {t(lookNames[one])}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>{t("Colours")}</legend>
        <div className="pairs">
          {colourPairs.map((pair, at) => (
            <button key={pair.accent} type="button" aria-label={t(pairNames[at])} title={t(pairNames[at])} aria-pressed={pair.accent === accent && pair.tab === tab} style={{ "--a": pair.accent, "--b": pair.tab } as CSSProperties} onClick={() => change({ ...pair })}>
              <i />
            </button>
          ))}
        </div>
        <div className="own-colours">
          <label>
            <input type="color" value={accent} onChange={(event) => change({ accent: event.target.value }, "accent")} />
            {t("Large areas")}
          </label>
          <label>
            <input type="color" value={tab} onChange={(event) => change({ tab: event.target.value }, "tab")} />
            {t("Tabs and marks")}
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>{t("Light or dark")}</legend>
        <div className="choice">
          {schemes.map(({ id, name }) => (
            <label key={id}>
              <input type="radio" name="scheme" checked={scheme === id} onChange={() => change({ scheme: id })} />
              <span>{t(name)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>{t("Layouts for visitors")}</legend>
        <ul className="ticks">
          {views.map((view) => {
            const can = possible.includes(view);
            const on = chosen.includes(view) && can;
            const last = on && chosen.filter((one) => possible.includes(one)).length === 1;
            const why = last ? t("At least one layout stays") : can ? "" : view === "gallery" ? t("Needs a column with pictures") : t("Needs a column with dates or years");
            return (
              <li key={view}>
                <label>
                  <input type="checkbox" checked={on} disabled={!can || last} onChange={() => setViews(on ? chosen.filter((one) => one !== view) : [...chosen, view])} />
                  <span>
                    {t(viewNames[view])}
                    {why ? <small>{why}</small> : null}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <div className="pair-of-fields">
          <div className="field">
            <label htmlFor="page-first">{t("First view")}</label>
            <select id="page-first" value={bench.page.options.views[0] ?? ""} onChange={(event) => setViews(chosen, event.target.value as View)}>
              {views
                .filter((view) => chosen.includes(view) && possible.includes(view))
                .map((view) => (
                  <option key={view} value={view}>
                    {t(viewNames[view])}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="page-size">{t("Rows per page")}</label>
            <select id="page-size" value={pageSize} onChange={(event) => change({ pageSize: Number(event.target.value) })}>
              {pageSizes.map((size) => (
                <option key={size}>{size}</option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>{t("For visitors")}</legend>
        <ul className="ticks">
          <li>
            <label>
              <input type="checkbox" checked={shortlist} onChange={() => change({ shortlist: !shortlist })} />
              <span>
                {t("A shortlist to keep, print and copy")}
                <small>{t("It stays in the browser of each visitor.")}</small>
              </span>
            </label>
          </li>
          <li>
            <label>
              <input type="checkbox" checked={letters} onChange={() => change({ letters: !letters })} />
              <span>
                {t("Put the typefaces into the file")}
                <small>{t("Without them the page is smaller and uses the letters of the device.")}</small>
              </span>
            </label>
          </li>
        </ul>
      </fieldset>
    </div>
  );
}

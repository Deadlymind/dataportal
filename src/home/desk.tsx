"use client";
// The card that was pulled, turned over: the page every entry gets.
import { ChevronLeft, ChevronRight, Link2 } from "lucide-react";
import { Fragment, type RefObject, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { copy } from "@/kit";
import { fileName } from "@/kit/save";
import { pictureFor } from "@/sample/museum";
import { addressOf, type Museum } from "./use-museum";
import "./desk.css";

export function Desk({ museum, card }: { museum: Museum; card: RefObject<HTMLElement | null> }) {
  const { portal, built, sheet, columns, chosen, choose, survey, query, ask } = museum;
  // Leafs through what the search has found, or through all when this card is not among it.
  const list = survey.rows.includes(chosen) ? survey.rows : portal.ordered(query.sort);
  const at = list.indexOf(chosen);
  const title = sheet.rows[chosen][columns.name] || t("Entry {number}", { number: chosen + 1 });
  const note = sheet.rows[chosen][columns.note];
  const address = portal.address({ ...query, entry: chosen });
  const turned = useRef(chosen);
  const [turning, setTurning] = useState(false);
  useEffect(() => {
    if (turned.current === chosen) return;
    turned.current = chosen;
    setTurning(true);
  }, [chosen]);

  const shown = built.data.columns.filter(({ role, source }) => role !== "title" && role !== "picture" && source !== columns.note);
  const value = (column: (typeof shown)[number]) => {
    const facet = portal.facets.find((one) => one.column.key === column.key);
    const cell = portal.rows[chosen][portal.columns.findIndex(({ key }) => key === column.key)];
    if (!facet || !cell) return cell;
    return facet.of[chosen].map((one) => {
      const { text } = facet.values[one];
      return (
        <button
          key={text}
          type="button"
          onClick={() => {
            ask({ ...portal.blank(), picks: { [column.key]: [text] } });
            const wall = document.querySelector("#wall");
            wall?.scrollIntoView();
            // What was found lies up there now, so the keyboard goes there too, to the first card of it.
            requestAnimationFrame(() => wall?.querySelector<HTMLElement>("[data-strip], tr[data-found] input")?.focus({ preventScroll: true }));
          }}
        >
          {text}
        </button>
      );
    });
  };
  const step = (to: number | undefined, back: boolean) => (
    <button
      type="button"
      className="leaf"
      disabled={to === undefined}
      onClick={() => {
        if (to === undefined) return;
        choose(to);
        // At either end this button goes away. The keyboard then goes on at the card.
        if (to === (back ? list[0] : list.at(-1))) requestAnimationFrame(() => card.current?.focus({ preventScroll: true }));
      }}
    >
      {back ? <ChevronLeft size={22} aria-hidden="true" /> : null}
      <span>
        <small>{back ? "Previous" : "Next"}</small>
        <strong data-user-content="">{to === undefined ? "" : sheet.rows[to][columns.name]}</strong>
      </span>
      {back ? null : <ChevronRight size={22} aria-hidden="true" />}
    </button>
  );

  return (
    <section className="desk" aria-labelledby="desk-title">
      <div className="desk-words">
        <h2 id="desk-title">Every card turns over to a page of its own</h2>
        <p>It has an address you can send, and it leads on to the previous and next card of whatever was searched for.</p>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the keyboard lands here after a card was pulled */}
      <article key={chosen} ref={card} tabIndex={-1} className="turned" data-turning={turning || undefined} aria-label={title} data-user-content="">
        <p className="turned-tab">{sheet.rows[chosen][columns.type]}</p>
        <img src={pictureFor(sheet.rows[chosen][columns.picture])} alt={title} width={480} height={480} />
        <div className="turned-words">
          <h3>{title}</h3>
          <p>{note}</p>
          <dl>
            {shown.map((column) => (
              <div key={column.key}>
                <dt>{column.name}</dt>
                <dd>{value(column)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </article>
      <div className="desk-foot">
        {step(list[at - 1], true)}
        <div className="desk-address">
          <p data-user-content="">
            {fileName(t("Museum of Lost Umbrellas"), "html")}
            <b>
              {address.split(/(?<=&)|(?=#)/).map((part) => (
                <Fragment key={part}>
                  <wbr />
                  {part}
                </Fragment>
              ))}
            </b>
          </p>
          <button type="button" onClick={() => void copy(`${location.origin}${addressOf(address)}`, t("Copied the link to this card"))}>
            <Link2 size={18} aria-hidden="true" />
            Copy link
          </button>
        </div>
        {step(list[at + 1], false)}
      </div>
    </section>
  );
}

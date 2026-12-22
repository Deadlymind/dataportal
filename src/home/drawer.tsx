"use client";
import type { CSSProperties } from "react";
import { t } from "@/i18n";
import { thumbFor } from "@/sample/museum";
import { Marked } from "@/ui/marked";
import type { Museum } from "./use-museum";

type Props = {
  name: string;
  place: number;
  total: number;
  /** The entries that stand up, in order. */
  rows: readonly number[];
  open: boolean;
  words: readonly string[];
  museum: Museum;
  onToggle: () => void;
  onOpen: (row: number) => void;
  nameOf: (row: number) => string | undefined;
};

/** The line of a text in which something was found, beginning so close before it that it can be seen in a narrow place. */
function around(text: string, [from, to]: readonly [number, number]): string {
  if (to <= 14) return text;
  const word = text.slice(0, from).trimEnd().lastIndexOf(" ") + 1;
  const start = Math.max(word, from - 10);
  return start > 0 ? `…${text.slice(start)}` : text;
}

/** One drawer: its front slides down, and the cards in it can be read by their upper edge. */
export function Drawer({ name, place, total, rows, open, words, museum, onToggle, onOpen, nameOf }: Props) {
  const { portal, sheet, columns, chosen, query } = museum;
  const rest = total - rows.length;
  // The year is on every card anyway. Any other column they are sorted by has to be shown.
  const sorted = portal.columns.findIndex(({ key, source }) => key === query.sort.replace(/^-/, "") && source !== columns.name && source !== columns.year);
  /** Why this card stands where it stands: the cell with the searched word, the one it is sorted by, or where the thing was found. */
  const reason = (row: number): string => {
    const cells = portal.rows[row];
    const hit = words.length ? portal.columns.findIndex(({ role }, at) => role !== "title" && role !== "picture" && portal.find(cells[at], words).length > 0) : -1;
    if (hit < 0) return sorted < 0 ? sheet.rows[row][columns.found] : cells[sorted];
    const { split } = portal.columns[hit];
    if (!split) return around(cells[hit], portal.find(cells[hit], words)[0]);
    // Of several values the one that was meant comes first.
    const values = cells[hit].split(split).map((value) => value.trim());
    const meant = (value: string) => Number(portal.find(value, words).length > 0);
    return values.sort((a, b) => meant(b) - meant(a)).join(`${split} `);
  };
  return (
    <li className="drawer" data-open={open || undefined} style={{ "--place": place } as CSSProperties}>
      <div className="cave" inert={!open}>
        {rest > 0 ? <span className="edges" style={{ height: Math.min(rest, 12) * 3 }} aria-hidden="true" /> : null}
        <ul data-user-content="">
          {rows.map((row) => (
            <li key={row}>
              <a
                href={portal.address({ ...museum.query, entry: row })}
                data-strip=""
                aria-current={row === chosen ? "true" : undefined}
                style={{ viewTransitionName: nameOf(row) }}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                  event.preventDefault();
                  onOpen(row);
                }}
              >
                <img src={thumbFor(sheet.rows[row][columns.picture])} alt="" width={34} height={34} />
                <span>
                  <strong>
                    <Marked text={sheet.rows[row][columns.name]} words={words} portal={portal} />
                  </strong>
                  <small>
                    <Marked text={reason(row)} words={words} portal={portal} />
                  </small>
                </span>
                <b>{sheet.rows[row][columns.year]}</b>
              </a>
            </li>
          ))}
          {rows.length ? null : <li className="nobody">{t("No matches in this drawer.")}</li>}
        </ul>
      </div>
      <button type="button" className="face" aria-expanded={open} data-user-content="" onClick={onToggle}>
        <span className="face-panel" />
        <span className="holder">
          <span className="holder-name">{name}</span>
          <span className="holder-count">{rows.length !== total ? `${rows.length} / ${total}` : total}</span>
          <span className="pull" />
        </span>
      </button>
    </li>
  );
}

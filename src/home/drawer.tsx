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
  narrowed: boolean;
  open: boolean;
  words: readonly string[];
  museum: Museum;
  onToggle: () => void;
  onOpen: (row: number) => void;
  nameOf: (row: number) => string | undefined;
};

/** One drawer: its front slides down, and the cards in it can be read by their upper edge. */
export function Drawer({ name, place, total, rows, narrowed, open, words, museum, onToggle, onOpen, nameOf }: Props) {
  const { portal, sheet, columns, chosen } = museum;
  const rest = total - rows.length;
  /** The cell that explains why this card came up, or where the thing was found. */
  const reason = (row: number) => {
    const hit = words.length
      ? portal.columns.findIndex((column, at) => column.role !== "title" && column.role !== "picture" && portal.find(portal.rows[row][at], words).length > 0)
      : -1;
    return hit >= 0 ? portal.rows[row][hit] : sheet.rows[row][columns.found];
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
          <span className="holder-count">{narrowed && rows.length !== total ? `${rows.length} / ${total}` : total}</span>
          <span className="pull" />
        </span>
      </button>
    </li>
  );
}

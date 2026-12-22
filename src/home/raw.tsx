"use client";
// The same collection as it lies in the spreadsheet, cell by cell. What each
// column does on the page hangs over it as a tab.
import { memo, useEffect, useRef } from "react";
import { t } from "@/i18n";
import type { Portal } from "@/portal/core";
import type { Role } from "@/portal/types";
import { sampleSettings } from "@/sample/settings";
import type { Museum } from "./use-museum";
import "./raw.css";

const roleNames: Record<Role, string> = {
  title: "Title",
  picture: "Picture",
  category: "Category",
  range: "Number or date",
  text: "Text",
  hidden: "Hidden",
};
const slots = sampleSettings().slots;
const hidden: ReadonlySet<number> = new Set(slots.filter(({ role }) => role === "hidden").map(({ source }) => source));
const widths = [218, 142, 148, 72, 84, 136, 124, 390, 236, 150];

type RowProps = {
  cells: readonly string[];
  row: number;
  headings: readonly string[];
  words: readonly string[];
  portal: Portal;
  found: boolean;
  hidden: ReadonlySet<number>;
  name: string | undefined;
  onWrite: (row: number, column: number, text: string) => void;
};
const Row = memo(function Row({ cells, row, headings, words, portal, found, hidden, name, onWrite }: RowProps) {
  return (
    <tr data-found={found || undefined}>
      <th scope="row">{row + 2}</th>
      {cells.map((cell, column) => (
        <td key={headings[column]} data-hidden={hidden.has(column) || undefined} data-hit={(found && !hidden.has(column) && portal.find(cell, words).length > 0) || undefined} style={column === 0 ? { viewTransitionName: name } : undefined}>
          <input value={cell} aria-label={`${headings[column]}, ${row + 2}`} spellCheck={false} onChange={(event) => onWrite(row, column, event.target.value)} />
        </td>
      ))}
    </tr>
  );
});

export function Raw({ museum, words, narrowed, nameOf }: { museum: Museum; words: readonly string[]; narrowed: boolean; nameOf: (row: number) => string | undefined }) {
  const { sheet, portal, survey, write } = museum;
  const frame = useRef<HTMLDivElement>(null);
  const found = new Set(narrowed ? survey.rows : []);
  const first = narrowed ? Math.min(...survey.rows) : 0;

  // The first match comes into view, without moving the page.
  useEffect(() => {
    const row = frame.current?.querySelectorAll<HTMLElement>("tbody tr")[Number.isFinite(first) ? first : 0];
    if (row && frame.current) frame.current.scrollTop = Math.max(0, row.offsetTop - 130);
  }, [first]);

  return (
    <div className="raw" ref={frame} data-user-content="">
      <table>
        <caption className="hide">{t("The table of the collection")}</caption>
        <colgroup>
          <col style={{ width: 46 }} />
          {widths.map((width, column) => (
            <col key={sheet.headers[column]} style={{ width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th aria-hidden="true" />
            {sheet.headers.map((heading, column) => {
              const role = slots.find(({ source }) => source === column)?.role ?? "hidden";
              return (
                <th key={heading} scope="col" data-role={role}>
                  <span className="raw-role">{t(roleNames[role])}</span>
                  {heading}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((cells, row) => (
            <Row
              // biome-ignore lint/suspicious/noArrayIndexKey: rows keep their places here
              key={row}
              cells={cells}
              row={row}
              headings={sheet.headers}
              words={words}
              portal={portal}
              found={found.has(row)}
              hidden={hidden}
              name={nameOf(row)}
              onWrite={write}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

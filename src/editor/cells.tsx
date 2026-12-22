"use client";
// The second door: the table behind the page, cell by cell. Only the rows in
// sight are in the document, so ten thousand of them scroll like sixty.
import { Plus, Trash2 } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { publishedRows } from "@/portal/build";
import { place } from "@/portal/detect";
import { headingsOf } from "@/portal/table";
import { type Role, roles } from "@/portal/types";
import { jobNames } from "./columns";
import { addRow, dropRow, setCell } from "./project";
import type { Bench } from "./use-project";
import "./cells.css";

const head = 74;

type CellProps = { row: number; column: number; text: string; name: string; hidden: boolean; onWrite: (row: number, column: number, text: string) => void; onStep: (row: number, column: number) => void };
const Cell = memo(function Cell({ row, column, text, name, hidden, onWrite, onStep }: CellProps) {
  const [typed, setTyped] = useState(text);
  useEffect(() => setTyped(text), [text]);
  // The page follows a moment after the last letter, so that long tables do not hold up the typing.
  useEffect(() => {
    if (typed === text) return;
    const timer = setTimeout(() => onWrite(row, column, typed), 250);
    return () => clearTimeout(timer);
  }, [typed, text, row, column, onWrite]);
  return (
    <td data-hidden={hidden || undefined}>
      <input
        value={typed}
        data-cell={`${row} ${column}`}
        aria-label={name}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={() => typed !== text && onWrite(row, column, typed)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === "ArrowDown") onStep(row + 1, column);
          else if (event.key === "ArrowUp") onStep(row - 1, column);
          else if (event.key === "Escape" && typed !== text) setTyped(text);
          else return;
          event.preventDefault();
        }}
      />
    </td>
  );
});

export function Cells({ bench, onLit }: { bench: Bench; onLit: (source: number | null) => void }) {
  const { project, set, change } = bench;
  const { sheet, settings, fresh } = project;
  const headings = headingsOf(sheet);
  const frame = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, tall: 800 });
  const [high, setHigh] = useState(36);
  const wanted = useRef<[number, number] | null>(null);
  const count = sheet.rows.length;

  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    if (matchMedia("(pointer: coarse)").matches) setHigh(44);
    const look = () => setView({ top: box.scrollTop, tall: box.clientHeight });
    const size = new ResizeObserver(look);
    size.observe(box);
    box.addEventListener("scroll", look, { passive: true });
    return () => {
      size.disconnect();
      box.removeEventListener("scroll", look);
    };
  }, []);

  const from = Math.max(0, Math.min(count - 1, Math.floor(view.top / high)) - 6);
  const to = Math.min(count, Math.ceil((view.top + view.tall) / high) + 6);

  /** Wide enough for what is usually in the column. */
  const widths = useMemo(
    () =>
      sheet.headers.map((heading, column) => {
        const lengths = sheet.rows
          .slice(0, 200)
          .map((row) => row[column].length)
          .sort((a, b) => a - b);
        const usual = lengths[Math.floor(lengths.length * 0.9)] ?? 0;
        return Math.round(Math.min(340, Math.max(152, heading.length * 9 + 30, usual * 8.2 + 26)));
      }),
    [sheet.headers, sheet.rows],
  );
  const out = useMemo(() => (settings.publish ? new Set(publishedRows(sheet, settings)) : null), [sheet, settings]);

  const write = useCallback((row: number, column: number, text: string) => set((now) => setCell(now, row, column, text), `cell-${row}-${column}`), [set]);
  const focus = useCallback((row: number, column: number) => {
    const cell = frame.current?.querySelector<HTMLInputElement>(`[data-cell="${row} ${column}"]`);
    cell?.focus({ preventScroll: true });
    cell?.select();
    return Boolean(cell);
  }, []);
  const step = useCallback(
    (row: number, column: number) => {
      const box = frame.current;
      if (!box || row < 0 || row >= count) return;
      const top = row * high;
      if (top < box.scrollTop) box.scrollTop = top;
      else if (top + high > box.scrollTop + box.clientHeight - head - 18) box.scrollTop = top + high - box.clientHeight + head + 18;
      if (!focus(row, column)) wanted.current = [row, column];
    },
    [count, high, focus],
  );
  // The row was not in the document yet: it gets the keyboard as soon as it is.
  useLayoutEffect(() => {
    if (wanted.current && focus(...wanted.current)) wanted.current = null;
  });

  return (
    <div className="cells" ref={frame} data-scroll="" style={{ "--high": `${high}px` } as React.CSSProperties}>
      <table aria-rowcount={count + 1}>
        <caption className="hide">{t("The table behind the page")}</caption>
        <colgroup>
          <col style={{ width: 62 }} />
          {widths.map((width, column) => (
            <col key={sheet.headers[column]} style={{ width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <td />
            {headings.map((heading, column) => {
              const role = settings.slots.find(({ source }) => source === column)?.role ?? "hidden";
              return (
                <th key={sheet.headers[column]} scope="col" data-role={role} onPointerEnter={() => onLit(column)} onPointerLeave={() => onLit(null)}>
                  <select value={role} aria-label={t("Use {name} as", { name: heading })} onChange={(event) => change({ slots: place(settings.slots, column, event.target.value as Role) })}>
                    {roles.map((one) => (
                      <option key={one} value={one}>
                        {t(jobNames[one])}
                      </option>
                    ))}
                  </select>
                  <span title={heading}>{heading}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {from > 0 ? (
            <tr className="room">
              <td colSpan={sheet.headers.length + 1} style={{ height: from * high }} />
            </tr>
          ) : null}
          {sheet.rows.slice(from, to).map((cells, at) => {
            const row = from + at;
            return (
              <tr key={row} aria-rowindex={row + 2} data-new={fresh.includes(row) || undefined} data-out={(out && !out.has(row)) || undefined}>
                <th scope="row">
                  <span>{row + 2}</span>
                  <button
                    type="button"
                    aria-label={t("Delete row {number}", { number: row + 2 })}
                    title={count < 2 ? t("At least one row stays") : t("Delete row {number}", { number: row + 2 })}
                    aria-disabled={count < 2}
                    onClick={() => {
                      if (count < 2) return;
                      set(dropRow(project, row));
                      // The next row moves up under this button. After the last one the keyboard goes on in the row above.
                      if (row === count - 1) requestAnimationFrame(() => frame.current?.querySelector<HTMLElement>("tbody tr:last-child th button")?.focus({ preventScroll: true }));
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </th>
                {cells.map((text, column) => (
                  <Cell key={sheet.headers[column]} row={row} column={column} text={text} name={t("{name}, row {number}", { name: headings[column], number: row + 2 })} hidden={settings.slots.find(({ source }) => source === column)?.role === "hidden"} onWrite={write} onStep={step} />
                ))}
              </tr>
            );
          })}
          {to < count ? (
            <tr className="room">
              <td colSpan={sheet.headers.length + 1} style={{ height: (count - to) * high }} />
            </tr>
          ) : null}
        </tbody>
      </table>
      <button
        type="button"
        className="more-rows"
        onClick={() => {
          set(addRow(project));
          wanted.current = [count, settings.slots.find(({ role }) => role === "title")?.source ?? 0];
          requestAnimationFrame(() => frame.current?.scrollTo({ top: frame.current.scrollHeight, behavior: "instant" }));
        }}
      >
        <Plus size={18} aria-hidden="true" />
        {t("Add a row")}
      </button>
    </div>
  );
}

"use client";
// All umbrellas on one brass rail, by the year they were found and to scale.
// Two number columns of the table are enough for that.
import { useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { artFor, rowNamed } from "@/sample/museum";
import { hanging } from "@/sample/umbrella";
import type { Museum } from "./use-museum";
import "./rack.css";

/** Pixels for each centimetre, and for each unit of the drawings. */
const scale = 2.7;
const unit = 34 / 24;

export function Rack({ museum, onOpen }: { museum: Museum; onOpen: (row: number) => void }) {
  const { portal, sheet, columns, survey, query } = museum;
  const narrowed = portal.narrowed(query);
  const lengths = portal.extents.find(({ column }) => column.source === columns.length)?.of;
  const year = portal.columns.find(({ source }) => source === columns.year)?.key ?? "";
  const periods = useMemo(() => portal.periods(portal.ordered(year)), [portal, year]);
  const [near, setNear] = useState(() => rowNamed("Lemon Promenade"));
  const rail = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: false });

  // On a narrow screen the umbrella on the label may hang out of sight.
  useEffect(() => {
    const box = rail.current;
    const item = box?.querySelector("[data-near]")?.getBoundingClientRect();
    if (!box || !item) return;
    const room = box.getBoundingClientRect();
    if (item.left < room.left + 100 || item.right > room.right) box.scrollLeft += item.left + item.width / 2 - room.left - room.width / 2;
  }, []);

  useEffect(() => {
    const box = rail.current;
    if (!box) return;
    const look = () => setEnds({ start: Math.abs(box.scrollLeft) < 8, end: Math.abs(box.scrollLeft) + box.clientWidth > box.scrollWidth - 8 });
    look();
    box.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    return () => {
      box.removeEventListener("scroll", look);
      window.removeEventListener("resize", look);
    };
  }, []);

  return (
    <section className="rack" aria-labelledby="rack-title">
      <div className="rack-words">
        <h2 id="rack-title">A column of years hangs them in order</h2>
        <p>Every number and date column gives a range to filter by. Years also give a timeline. These hang by the year they were found, at the length written in the table.</p>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the rail scrolls sideways, also by keyboard */}
      <section className="rail" ref={rail} tabIndex={0} aria-label={t("Umbrellas by year")} data-start={ends.start || undefined} data-end={ends.end || undefined} data-user-content="">
        <ol>
          {periods.map((period) => (
            <li key={period.name}>
              <p>{period.name || t("Without a date")}</p>
              <ul>
                {period.rows.map((row) => {
                  const cells = sheet.rows[row];
                  const art = artFor(cells[columns.picture]);
                  const long = (Math.max(12, Math.min(125, lengths?.[row] ?? 60)) * scale) / unit;
                  return (
                    <li key={row} data-near={row === near || undefined} data-off={(narrowed && !survey.rows.includes(row)) || undefined}>
                      <button type="button" aria-label={`${cells[columns.name]}, ${cells[columns.year]}, ${cells[columns.length]}`} onPointerEnter={() => setNear(row)} onFocus={() => setNear(row)} onClick={() => onOpen(row)}>
                        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: our own drawing, made from numbers and colours only */}
                        {art ? <svg viewBox={`-12 -8 24 ${long + 16}`} width="34" height={(long + 16) * unit} aria-hidden="true" dangerouslySetInnerHTML={{ __html: hanging(art, long) }} /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      </section>
      <div className="rail-scale" aria-hidden="true" data-user-content="">
        {[25, 50, 75, 100].map((long) => (
          <span key={long} style={{ top: long * scale }}>
            {long} cm
          </span>
        ))}
      </div>
      <p className="rack-label" data-user-content="" aria-live="off">
        <strong>{sheet.rows[near][columns.name]}</strong>
        <span>{sheet.rows[near][columns.year]}</span>
        <span>{sheet.rows[near][columns.length]}</span>
        <span>{sheet.rows[near][columns.note]}</span>
      </p>
    </section>
  );
}

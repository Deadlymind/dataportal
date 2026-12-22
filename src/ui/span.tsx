"use client";
// A range with two ends: how many stand where, two handles on one track, and a
// field for each end, for people who know the exact number.
import { useEffect, useState } from "react";
import type { Extent, Portal } from "@/portal/core";
import "./span.css";

type Props = {
  portal: Portal;
  extent: Extent;
  bins: readonly number[];
  range: readonly [number | null, number | null] | undefined;
  onRange: (low: number | null, high: number | null) => void;
  /** Translated words for the two ends. */
  from: string;
  to: string;
};

/** One end. It goes from the least to the most that is possible while the other end stays where it is. */
function End({ value, least, most, column, portal, name, onDone }: { value: number; least: number; most: number; column: Extent["column"]; portal: Portal; name: string; onDone: (value: number | null) => void }) {
  const text = portal.written(value, column);
  const [typed, setTyped] = useState(text);
  useEffect(() => setTyped(text), [text]);
  const done = (now: string) => {
    if (now === text) return;
    const asked = portal.read(now, column);
    const next = asked === null ? null : Math.min(most, Math.max(least, asked));
    onDone(next);
    // The field shows what counts, also when more was asked than there is.
    setTyped(next === null ? text : portal.written(next, column));
  };
  return (
    <label>
      <span>{name}</span>
      <input
        type={column.role === "date" ? "date" : "number"}
        inputMode={column.role === "date" ? undefined : "decimal"}
        min={portal.written(least, column)}
        max={portal.written(most, column)}
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
          // A step with the arrows counts at once, what is typed as soon as it is finished.
          if (!(event.nativeEvent instanceof InputEvent)) done(event.target.value);
        }}
        onBlur={() => done(typed)}
        onKeyDown={(event) => {
          if (event.key === "Enter") done(typed);
        }}
      />
    </label>
  );
}

export function Span({ portal, extent, bins, range, onRange, from, to }: Props) {
  const { column, low, high, step } = extent;
  const start = range?.[0] ?? low;
  const end = range?.[1] ?? high;
  const most = Math.max(1, ...bins);
  const place = (value: number) => (high > low ? ((value - low) / (high - low)) * 100 : 0);
  const slider = (side: "low" | "high") => {
    const value = side === "low" ? start : end;
    return (
      <input
        type="range"
        min={low}
        max={high}
        step={step}
        value={value}
        aria-label={`${column.name}, ${side === "low" ? from : to}`}
        aria-valuetext={portal.inWords(value, column)}
        // On the right half the lower handle lies on top. Where both meet at the end, it is the one that can still move.
        style={side === "low" && place(value) > 50 ? { zIndex: 1 } : undefined}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (side === "low") onRange(Math.min(next, end), range?.[1] ?? null);
          else onRange(range?.[0] ?? null, Math.max(next, start));
        }}
      />
    );
  };
  return (
    <div className="span">
      <div className="span-scale">
        <svg viewBox={`0 0 ${bins.length * 10} 40`} preserveAspectRatio="none" aria-hidden="true">
          {bins.map((count, at) => {
            const tall = count ? Math.max(3, (count / most) * 40) : 0.8;
            const value = low + ((at + 0.5) / bins.length) * (high - low);
            // biome-ignore lint/suspicious/noArrayIndexKey: the bars never change places
            return <rect key={at} x={at * 10 + 0.8} y={40 - tall} width="8.4" height={tall} className={value >= start && value <= end ? undefined : "off"} />;
          })}
        </svg>
        <div className="span-track" style={{ "--a": place(start), "--b": place(end) } as React.CSSProperties}>
          {slider("low")}
          {slider("high")}
        </div>
      </div>
      <div className="span-ends">
        <End value={start} least={low} most={end} column={column} portal={portal} name={from} onDone={(value) => onRange(value, range?.[1] ?? null)} />
        <End value={end} least={start} most={high} column={column} portal={portal} name={to} onDone={(value) => onRange(range?.[0] ?? null, value)} />
      </div>
    </div>
  );
}

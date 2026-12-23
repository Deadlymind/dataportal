"use client";
// The drawer with the columns. Each one is an index strip that stands behind
// the guide card of its job. Strips are moved by dragging, by the arrow keys on
// their handle, or with the list in their options.
import { ChevronDown, GripVertical, IdCard, TriangleAlert } from "lucide-react";
import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { createPortal } from "@/portal/core";
import { place, readingOf, unreadable } from "@/portal/detect";
import { headingsOf } from "@/portal/table";
import { type Role, roles, type Slot } from "@/portal/types";
import type { Bench } from "./use-project";
import "./columns.css";

export const roleNames: Record<Role, string> = {
  title: "Title",
  picture: "Picture",
  category: "Categories",
  range: "Numbers and dates",
  text: "Text",
  hidden: "Hidden",
};
/** The same jobs, said of a single column. */
export const jobNames: Record<Role, string> = { ...roleNames, category: "Category", range: "Number or date" };
const empty: Record<Role, string> = {
  title: "Drop the column with the names here.",
  picture: "Drop a column with file names or addresses of pictures here.",
  category: "Drop a column here and visitors can tick its values.",
  range: "Drop a column here and visitors can set from and to.",
  text: "Drop a column here to show it without a filter.",
  hidden: "Drop a column here and it stays out of the file.",
};
type Target = { role: Role; before?: number };

export function Columns({ bench, lit, onLit }: { bench: Bench; lit: number | null; onLit: (source: number | null) => void }) {
  const { project, page, change, lang } = bench;
  const { sheet, settings } = project;
  const { slots } = settings;
  const headings = headingsOf(sheet);
  const [open, setOpen] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const nameOf = (source: number) => slots.find((slot) => slot.source === source)?.name?.trim() || headings[source];
  const inRole = (role: Role) => slots.filter((slot) => slot.role === role);

  const move = (source: number, { role, before }: Target) => {
    const next = place(slots, source, role, before);
    change({ slots: next });
    const at = next.filter((slot) => slot.role === role).findIndex((slot) => slot.source === source);
    setSaid(`${nameOf(source)}: ${t(roleNames[role])}, ${at + 1}`);
  };
  const edit = (source: number, more: Partial<Slot>, label?: string) => change({ slots: slots.map((slot) => (slot.source === source ? { ...slot, ...more } : slot)) }, label);

  const { drag, ghost, grab } = useDrag(list, move);

  /** One place up or down with the keys, also into the next group. Title and picture have one place each: a strip on its way passes them when they are taken. */
  const step = (event: KeyboardEvent, slot: Slot) => {
    const back = event.key === "ArrowUp";
    if (!back && event.key !== "ArrowDown") return;
    event.preventDefault();
    const own = inRole(slot.role);
    const at = own.indexOf(slot);
    const further = back ? roles.slice(0, roles.indexOf(slot.role)).reverse() : roles.slice(roles.indexOf(slot.role) + 1);
    const role = further.find((one) => (one !== "title" && one !== "picture") || !inRole(one).length);
    if (back ? at > 0 : at < own.length - 1) move(slot.source, { role: slot.role, before: back ? own[at - 1].source : own[at + 2]?.source });
    else if (role) move(slot.source, { role, before: back ? undefined : inRole(role)[0]?.source });
    const { source } = slot;
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-source="${source}"] .grip`)?.focus());
  };

  /** Chosen in the list: the strip goes to its new group, and the keyboard with it. */
  const settle = (source: number, role: Role) => {
    move(source, { role });
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`#column-${source}-role`)?.focus());
  };

  const portal = useMemo(() => createPortal(page.data), [page]);
  /** What visitors will find in this column, in a few words. */
  const summary = (slot: Slot): string => {
    const { source, role, because } = slot;
    if (role === "hidden" && because) return { private: t("Looks private, so it starts hidden"), new: t("New in this version, still hidden"), empty: t("This column is empty"), second: t("An entry has one picture, so this one starts hidden") }[because];
    if (role === "range" && unreadable(sheet, slot, lang)?.all) return t("No filter: the cells cannot be compared");
    const facet = portal.facets.find(({ column }) => column.source === source);
    if (facet) return facet.ranked.slice(0, 4).map((value) => facet.values[value].text).join(", ");
    const extent = portal.extents.find(({ column }) => column.source === source);
    if (extent) return `${portal.inWords(extent.low, extent.column)} – ${portal.inWords(extent.high, extent.column)}`;
    if (role === "picture") {
      const at = page.data.columns.findIndex((column) => column.source === source);
      return plural(page.data.rows.filter((row) => row[at]).length, "{count} entry has a picture", "{count} entries have a picture");
    }
    return sheet.rows.find((row) => row[source])?.[source] ?? "";
  };

  const strip = (slot: Slot) => {
    const { source, role, card } = slot;
    const name = nameOf(source);
    const doubt = role === "range" && unreadable(sheet, slot, lang) !== null;
    return (
      <li key={source} className="strip" data-source={source} data-open={open === source || undefined} data-held={drag?.source === source || undefined} data-lit={lit === source || undefined} data-line={(drag?.over?.role === role && drag.over.before === source) || undefined} onPointerEnter={() => onLit(source)} onPointerLeave={() => onLit(open)}>
        <div className="strip-head" onPointerDown={(event) => event.pointerType === "mouse" && grab(event, source)}>
          <button type="button" className="grip" aria-label={t("Move {name}", { name })} title={t("Drag, or use the arrow keys")} onKeyDown={(event) => step(event, slot)} onPointerDown={(event) => event.pointerType !== "mouse" && grab(event, source)}>
            <GripVertical size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="strip-name"
            aria-expanded={open === source}
            onFocus={() => onLit(source)}
            onClick={() => {
              setOpen(open === source ? null : source);
              onLit(open === source ? null : source);
            }}
          >
            <strong>{name}</strong>
            <small>
              {doubt ? <TriangleAlert size={15} role="img" aria-label={t("Some cells need a look")} /> : null}
              {summary(slot)}
            </small>
            <ChevronDown size={18} aria-hidden="true" />
          </button>
          {role === "category" || role === "range" || role === "text" ? (
            <button type="button" className="on-card" aria-pressed={card} aria-label={t("{name}: show on the card", { name })} title={t("Show on the card")} onClick={() => edit(source, { card: !card })}>
              <IdCard size={20} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {open === source ? <Options slot={slot} heading={headings[source]} bench={bench} lang={lang} onRole={(next) => settle(source, next)} onEdit={(more, label) => edit(source, more, label)} /> : null}
      </li>
    );
  };

  return (
    <div className="columns" ref={list} data-dragging={drag ? true : undefined}>
      {roles.map((role, at) => {
        const own = inRole(role);
        return (
          <section key={role} data-role={role} data-over={drag?.over?.role === role || undefined} data-end={(drag?.over?.role === role && drag.over.before === undefined) || undefined} style={{ "--n": at % 3 } as React.CSSProperties}>
            <h3>{t(roleNames[role])}</h3>
            <ol>
              {own.map(strip)}
              {own.length ? null : <li className="gap">{t(empty[role])}</li>}
            </ol>
          </section>
        );
      })}
      {drag ? (
        <div className="strip ghost" ref={ghost} style={{ width: drag.width }} aria-hidden="true">
          <div className="strip-head">
            <span className="grip">
              <GripVertical size={18} />
            </span>
            <span className="strip-name">
              <strong>{nameOf(drag.source)}</strong>
              <small>{drag.over ? t(roleNames[drag.over.role]) : ""}</small>
            </span>
          </div>
        </div>
      ) : null}
      <p className="hide" role="status">
        {said}
      </p>
    </div>
  );
}

function Options({ slot, heading, bench, lang, onRole, onEdit }: { slot: Slot; heading: string; bench: Bench; lang: string; onRole: (role: Role) => void; onEdit: (more: Partial<Slot>, label?: string) => void }) {
  const { source, role, name = "", split = "" } = slot;
  const { sheet } = bench.project;
  const { dates, numbers } = readingOf(sheet, source, lang, slot);
  const left = role === "range" ? unreadable(sheet, slot, lang) : null;
  /** "1.250" once with the sign for the decimals, once with the one for the thousands. */
  const meant = (decimal: "." | ",") => new Intl.NumberFormat(lang, { useGrouping: false, numberingSystem: "latn", maximumFractionDigits: 8 }).format(Number((numbers?.unsure ?? "").replace(decimal === "." ? /,/g : /\./g, "").replace(decimal, ".")));
  const id = `column-${source}`;
  return (
    <div className="options">
      <label htmlFor={`${id}-role`}>{t("Use as")}</label>
      <select id={`${id}-role`} value={role} onChange={(event) => onRole(event.target.value as Role)}>
        {roles.map((one) => (
          <option key={one} value={one}>
            {t(jobNames[one])}
          </option>
        ))}
      </select>
      {role === "hidden" ? null : (
        <>
          <label htmlFor={`${id}-name`}>{t("Name for visitors")}</label>
          <input id={`${id}-name`} value={name} placeholder={heading} onChange={(event) => onEdit({ name: event.target.value }, `name-${source}`)} />
        </>
      )}
      {role === "category" ? (
        <>
          <label htmlFor={`${id}-split`}>{t("Several values in a cell")}</label>
          <select id={`${id}-split`} value={split} onChange={(event) => onEdit({ split: event.target.value || undefined })}>
            <option value="">{t("No, one value each")}</option>
            <option value=",">{t("Parted by commas")}</option>
            <option value=";">{t("Parted by semicolons")}</option>
            <option value="|">{t("Parted by vertical bars")}</option>
            <option value="/">{t("Parted by slashes")}</option>
          </select>
        </>
      ) : null}
      {role === "range" && dates?.unsure ? (
        <>
          <label htmlFor={`${id}-order`}>{t("03/04 means")}</label>
          <select id={`${id}-order`} value={dates.order} onChange={(event) => onEdit({ order: event.target.value === "mdy" ? "mdy" : "dmy" })}>
            <option value="dmy">{t("3 April, the day first")}</option>
            <option value="mdy">{t("March 4, the month first")}</option>
          </select>
        </>
      ) : null}
      {role === "range" && !dates && numbers?.unsure ? (
        <>
          <label htmlFor={`${id}-decimal`}>{t("{number} means", { number: numbers.unsure })}</label>
          <select id={`${id}-decimal`} value={numbers.decimal} onChange={(event) => onEdit({ decimal: event.target.value === "," ? "," : "." })}>
            <option value=".">{meant(".")}</option>
            <option value=",">{meant(",")}</option>
          </select>
        </>
      ) : null}
      {left ? (
        <p className="doubt">
          {left.all
            ? t("Visitors get no from and to here. These cells cannot be compared: {cells}", { cells: left.cells.join("; ") })
            : plural(left.count, "{count} cell is neither number nor date: {cells}. Its entry is missing as soon as somebody sets from or to.", "{count} cells are neither numbers nor dates, such as {cells}. Their entries are missing as soon as somebody sets from or to.", { cells: left.cells.join("; ") })}
        </p>
      ) : null}
    </div>
  );
}

type Drag = { source: number; width: number; over: Target | null };
/** Dragging with any pointer. The strip follows it, and a line shows where it will land. */
function useDrag(list: React.RefObject<HTMLDivElement | null>, onDrop: (source: number, target: Target) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const drop = useRef(onDrop);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => {
    drop.current = onDrop;
  });
  useEffect(() => () => stop.current?.(), []);

  const grab = (event: ReactPointerEvent<HTMLElement>, source: number) => {
    const strip = event.currentTarget.closest<HTMLElement>(".strip");
    const { pointerId, pointerType, clientX, clientY, button } = event;
    if (!strip || button !== 0 || stop.current) return;
    // A finger on the handle always means moving. The page must not scroll away under it.
    if (pointerType !== "mouse") event.preventDefault();
    const box = strip.getBoundingClientRect();
    const hold = { x: clientX - box.left, y: clientY - box.top };
    let over: Target | null = null;
    let moving = false;
    let frame = 0;
    let last = { x: clientX, y: clientY };

    /** The place under the pointer: a group, and the strip that will come after. */
    const look = (): Target | null => {
      const groups = [...(list.current?.querySelectorAll<HTMLElement>("section[data-role]") ?? [])];
      const around = list.current?.getBoundingClientRect();
      if (!around || last.x < around.left - 60 || last.x > around.right + 60) return null;
      const group = groups.find((one) => last.y < one.getBoundingClientRect().bottom) ?? groups.at(-1);
      if (!group) return null;
      const next = [...group.querySelectorAll<HTMLElement>("[data-source]")].find((one) => {
        const { top, height } = one.getBoundingClientRect();
        return last.y < top + Math.min(height, 48) / 2;
      });
      return { role: group.dataset.role as Role, ...(next ? { before: Number(next.dataset.source) } : {}) };
    };
    const follow = () => {
      frame = 0;
      if (ghost.current) ghost.current.style.translate = `${last.x - hold.x}px ${last.y - hold.y}px`;
      const scroller = list.current?.closest<HTMLElement>("[data-scroll]");
      const edge = scroller?.getBoundingClientRect();
      if (scroller && edge) {
        const pull = last.y < edge.top + 44 ? last.y - edge.top - 44 : last.y > edge.bottom - 44 ? last.y - edge.bottom + 44 : 0;
        if (pull) {
          scroller.scrollTop += Math.max(-14, Math.min(14, pull / 3));
          frame = requestAnimationFrame(follow);
        }
      }
      const next = look();
      if (next?.role !== over?.role || next?.before !== over?.before) {
        over = next;
        setDrag((now) => (now ? { ...now, over: next } : now));
      }
    };
    const travel = (moved: PointerEvent) => {
      if (moved.pointerId !== pointerId) return;
      last = { x: moved.clientX, y: moved.clientY };
      if (!moving) {
        if (Math.hypot(last.x - clientX, last.y - clientY) < 5) return;
        moving = true;
        setDrag({ source, width: box.width, over: null });
      }
      frame ||= requestAnimationFrame(follow);
    };
    const end = (keep: boolean) => {
      stop.current?.();
      if (!moving) return;
      if (keep && over) drop.current(source, over);
      // The click that follows a drag is not meant for the strip.
      const swallow = (click: MouseEvent) => {
        click.preventDefault();
        click.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 60);
    };
    const up = (moved: PointerEvent) => moved.pointerId === pointerId && end(true);
    const cancel = (moved: PointerEvent) => moved.pointerId === pointerId && end(false);
    const press = (key: globalThis.KeyboardEvent) => {
      if (key.key !== "Escape") return;
      key.preventDefault();
      end(false);
    };
    window.addEventListener("pointermove", travel);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", press, true);
    stop.current = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", travel);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", press, true);
      stop.current = null;
      setDrag(null);
    };
  };
  return { drag, ghost, grab };
}

"use client";
// The next version of a table beside the one that is open: what came in, what
// was written differently, what is gone.
import { useEffect, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { undecided } from "@/portal/build";
import { headingsOf } from "@/portal/table";
import type { Sheet } from "@/portal/types";
import { leftOut } from "./left-out";
import type { Bench } from "./use-project";
import "./dialogs.css";
import "./forms.css";

type Part = "added" | "changed" | "gone";
const most = 200;
/** New values that can be ticked here. The drawer has them all. */
const few = 60;

export function VersionsDialog({ bench }: { bench: Bench }) {
  const { pending, comparison, carried, project, dismiss } = bench;
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState<Part | null>(null);
  useEffect(() => {
    if (pending && !dialog.current?.open) {
      setChosen(null);
      // Older messages would move into this window and cover its buttons.
      toast.dismiss();
      dialog.current?.showModal();
    }
    if (!pending && dialog.current?.open) dialog.current.close();
  }, [pending]);

  const body = () => {
    if (!pending || !comparison) return null;
    const { sheet, name } = pending;
    const { added, changed, gone, same, columns, renamed, key, newColumns } = comparison;
    const old = project.sheet;
    const rule = carried?.publish;
    const waiting = carried ? undecided(sheet, carried) : [];
    // A column that only names the pictures added here is made again.
    const lostColumns = comparison.lostColumns.filter((column) => old.rows.some((row) => row[column] && !Object.hasOwn(project.album, row[column])));
    const now = headingsOf(sheet);
    const main = project.settings.slots.find(({ role }) => role === "title")?.source ?? 0;
    const mainNow = Math.max(0, columns.indexOf(main));
    const parts: { id: Part; name: string; count: number }[] = [
      { id: "added", name: t("New"), count: added.length },
      { id: "changed", name: t("Changed"), count: changed.length },
      { id: "gone", name: t("Gone"), count: gone.length },
    ];
    const shown = chosen ?? parts.find(({ count }) => count)?.id ?? "added";
    const line = (table: Sheet, row: number, title: number) => {
      const rest = table.rows[row].filter((cell, column) => cell && column !== title && cell.length < 60).slice(0, 5);
      return (
        <li key={row} data-part={shown}>
          <strong>{table.rows[row][title] || t("Entry {number}", { number: row + 1 })}</strong>
          <span>{rest.join(", ")}</span>
        </li>
      );
    };
    const total = parts.find(({ id }) => id === shown)?.count ?? 0;
    return (
      <>
        <h2 id="versions-title">{t("What is new in {name}", { name })}</h2>
        <fieldset className="parts" aria-label={t("Show")}>
          {parts.map((part) => (
            <button key={part.id} type="button" data-part={part.id} aria-pressed={shown === part.id} onClick={() => setChosen(part.id)}>
              <b>{part.count}</b>
              {part.name}
            </button>
          ))}
          <p>
            <b>{same}</b>
            {t("Unchanged")}
          </p>
        </fieldset>
        <div className="list" data-scroll="">
          {total ? (
            <ul>
              {shown === "added"
                ? added.slice(0, most).map((row) => line(sheet, row, mainNow))
                : shown === "gone"
                  ? gone.slice(0, most).map((row) => line(old, row, main))
                  : changed.slice(0, most).map(({ row, cells }) => (
                      <li key={row} data-part="changed">
                        <strong>{sheet.rows[row][mainNow] || t("Entry {number}", { number: row + 1 })}</strong>
                        <dl>
                          {cells.map(({ column, from, to }) => (
                            <div key={column}>
                              <dt>{now[column]}</dt>
                              <dd>
                                <del>{from || t("empty")}</del> <ins>{to || t("empty")}</ins>
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </li>
                    ))}
            </ul>
          ) : (
            <p className="nobody">{t("Nothing here.")}</p>
          )}
          {total > most ? <p className="nobody">{plural(total - most, "and {count} more", "and {count} more")}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="recognise">{t("Recognise entries by")}</label>
          <select id="recognise" value={key ?? ""} onChange={(event) => bench.compareBy(event.target.value === "" ? null : Number(event.target.value))}>
            {columns.map((before, column) =>
              before === null ? null : (
                <option key={now[column]} value={column}>
                  {now[column]}
                </option>
              ),
            )}
            <option value="">{t("The whole row")}</option>
          </select>
        </div>
        {rule && rule.column < 0 ? <p className="warn">{t("The column {name} decided which rows go out, and it is gone. Nothing is published until you choose again.", { name: rule.lost ?? "" })}</p> : null}
        {rule && waiting.length ? (
          <fieldset className="new-values">
            <legend>{t("New values in {name}, the column that decides which rows go out. Tick what may.", { name: now[rule.column] })}</legend>
            <ul className="ticks many">
              {waiting.slice(0, few).map(([value, rows]) => (
                <li key={value}>
                  <label>
                    <input type="checkbox" checked={pending.allowed?.includes(value) ?? false} onChange={() => bench.allow(value)} />
                    <span>{value || t("Empty cells")}</span>
                    <b>{rows}</b>
                  </label>
                </li>
              ))}
            </ul>
            {waiting.length > few ? <p className="quiet">{plural(waiting.length - few, "and {count} more", "and {count} more")}</p> : null}
          </fieldset>
        ) : null}
        {renamed.length ? (
          <div className="renamed">
            <p>{plural(renamed.length, "One column has another heading now. It keeps its job.", "{count} columns have another heading now. They keep their jobs.")}</p>
            <ul>
              {renamed.map((column) => (
                <li key={column}>
                  <del>{headingsOf(old)[columns[column] ?? 0]}</del> <ins>{now[column]}</ins>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {leftOut(sheet).map((line) => (
          <p key={line}>{line}</p>
        ))}
        {newColumns.length ? <p>{t("New columns, hidden until you use them: {names}", { names: newColumns.map((column) => now[column]).join(", ") })}</p> : null}
        {lostColumns.length ? (
          <p className="warn">
            {t("Columns that are no longer there: {names}", {
              names: lostColumns
                .map((column) => headingsOf(old)[column])
                .join(", "),
            })}
          </p>
        ) : null}
        <div className="dialog-foot">
          <button type="button" className="btn" onClick={dismiss}>
            {t("Cancel")}
          </button>
          <button type="button" className="btn" onClick={bench.takeAsNew}>
            {t("Open as another catalogue")}
          </button>
          <button type="button" className="btn main" onClick={bench.takeVersion}>
            {t("Use this version")}
          </button>
        </div>
      </>
    );
  };
  return (
    <dialog ref={dialog} className="card-dialog wide" aria-labelledby="versions-title" onClose={dismiss}>
      {body()}
    </dialog>
  );
}

"use client";
// The drawer with what the page is made from: the table, which rows of it go
// out, its next version, and the pictures.
import { ClipboardPaste, FileDown, FileUp, Folder, FolderOpen, GitCompare, Images, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { save, SendMenu } from "@/kit";
import { publishedRows, undecided } from "@/portal/build";
import { tableFiles } from "@/portal/open.shared";
import { type PictureSize, pictureSizes } from "@/portal/pictures";
import { headingsOf } from "@/portal/table";
import { leftOut } from "./left-out";
import type { Bench } from "./use-project";
import "./forms.css";

/** So many values of a column can be ticked one by one. */
const most = 200;
const sizeNames: Record<PictureSize, string> = { small: "Small", medium: "Medium", large: "Large" };
const pictureFiles = "image/*,.avif,.webp,.svg";

export function TableDrawer({ bench, onOpen, onPaste }: { bench: Bench; onOpen: () => void; onPaste: () => void }) {
  const { project, page, earlier, draft } = bench;
  const { sheet, settings, origin, album, pictureSize, fresh } = project;
  const headings = headingsOf(sheet);
  const next = useRef<HTMLInputElement>(null);
  const some = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  // Phones have no folders to choose.
  const [folders, setFolders] = useState(false);
  useEffect(() => setFolders("webkitdirectory" in HTMLInputElement.prototype && !matchMedia("(pointer: coarse)").matches), []);
  const own = Object.keys(album).length;
  const at = page.data.columns.findIndex(({ role }) => role === "picture");
  const pictured = at < 0 ? 0 : page.data.rows.filter((row) => row[at]).length;
  const filesOf = (field: HTMLInputElement) => {
    const files = [...(field.files ?? [])];
    field.value = "";
    return files;
  };
  const kept = draft.savedAt ? t("Saved on this device at {time}", { time: new Date(draft.savedAt).toLocaleTimeString(bench.lang, { hour: "2-digit", minute: "2-digit" }) }) : "";

  return (
    <div className="form">
      <section>
        <h3>{origin.kind === "sample" ? t("The sample table") : origin.name}</h3>
        <p>
          {plural(sheet.rows.length, "{count} row", "{count} rows")}, {plural(sheet.headers.length, "{count} column", "{count} columns")}
        </p>
        {leftOut(sheet).map((line) => (
          <p key={line}>{line}</p>
        ))}
        {draft.refused ? <p className="warn">{t("This browser keeps no drafts. Download the page before you leave.")}</p> : draft.pending || kept ? <p className="quiet">{draft.pending ? t("Saving…") : kept}</p> : null}
        <div className="row">
          <button type="button" className="btn" onClick={onOpen}>
            <FolderOpen size={18} aria-hidden="true" />
            {t("Open a spreadsheet")}
          </button>
          <button type="button" className="btn" onClick={onPaste}>
            <ClipboardPaste size={18} aria-hidden="true" />
            {t("Paste cells")}
          </button>
        </div>
        <div className="row">
          {origin.kind === "sample" ? null : (
            <button type="button" className="link" onClick={bench.openSample}>
              {t("Use sample data")}
            </button>
          )}
          {earlier ? (
            <button type="button" className="link" onClick={() => bench.bringBack(earlier)}>
              <RotateCcw size={16} aria-hidden="true" />
              {t("Bring back {name}", { name: earlier.origin.name })}
            </button>
          ) : null}
        </div>
        {origin.worksheets.length > 1 ? (
          <div className="field">
            <label htmlFor="worksheet">{t("Worksheet")}</label>
            <select id="worksheet" value={origin.worksheet} onChange={(event) => bench.openWorksheet(event.target.value)}>
              {origin.worksheets.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <small>{t("Check for hidden data, especially in XLS and ODS files. Changing worksheets resets publication settings.")}</small>
          </div>
        ) : null}
      </section>

      <Rows bench={bench} headings={headings} />

      <section>
        <h3>{t("The next version")}</h3>
        <p>{t("Open the newer table and see what is new, changed and gone before it takes the place of this one. Your settings stay.")}</p>
        <input
          ref={next}
          type="file"
          hidden
          accept={tableFiles}
          onChange={(event) => {
            const [file] = filesOf(event.currentTarget);
            if (file) void bench.read({ file }, file.name, { asVersion: true });
          }}
        />
        <div className="row">
          <button type="button" className="btn" onClick={() => next.current?.click()}>
            <FileUp size={18} aria-hidden="true" />
            {t("Open the next version")}
          </button>
          {origin.kind === "sample" ? (
            <button type="button" className="link" onClick={bench.compareSample}>
              <GitCompare size={16} aria-hidden="true" />
              {t("Try it with the museum’s next month")}
            </button>
          ) : null}
        </div>
        {fresh.length ? (
          <ul className="ticks">
            <li>
              <label>
                <input type="checkbox" checked={settings.marks !== false} onChange={(event) => bench.change({ marks: event.target.checked })} />
                <span>{plural(fresh.length, "Mark {count} entry as new", "Mark {count} entries as new")}</span>
              </label>
            </li>
          </ul>
        ) : null}
      </section>

      <section>
        <h3>{t("Pictures")}</h3>
        <p>
          {at < 0
            ? t("Add pictures or a whole folder. They are matched by file name, or by the name of the entry.")
            : t("{shown} of {count} entries have a picture.", { shown: pictured, count: page.data.rows.length })}
        </p>
        <input ref={some} type="file" hidden multiple accept={pictureFiles} onChange={(event) => void bench.take(filesOf(event.currentTarget))} />
        <input
          ref={(field) => {
            folder.current = field;
            field?.setAttribute("webkitdirectory", "");
          }}
          type="file"
          hidden
          multiple
          onChange={(event) => {
            const files = filesOf(event.currentTarget);
            if (files.length) void bench.take(files);
          }}
        />
        <div className="row">
          <button type="button" className="btn" onClick={() => some.current?.click()}>
            <Images size={18} aria-hidden="true" />
            {t("Add pictures")}
          </button>
          {folders ? (
            <button type="button" className="btn" onClick={() => folder.current?.click()}>
              <Folder size={18} aria-hidden="true" />
              {t("Add a folder")}
            </button>
          ) : null}
        </div>
        {page.missing.length ? (
          <details>
            <summary>{plural(page.missing.length, "{count} picture is missing", "{count} pictures are missing")}</summary>
            <ul className="names">
              {page.missing.slice(0, 40).map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </details>
        ) : null}
        {page.away.length ? (
          <>
            <p>{plural(page.away.length, "{count} picture is still on the web.", "{count} pictures are still on the web.")}</p>
            <button
              type="button"
              className="btn"
              aria-disabled={Boolean(bench.busy)}
              onClick={() => {
                if (!bench.busy) void bench.fetchPictures(page.away);
              }}
            >
              {t("Fetch them into the file")}
            </button>
          </>
        ) : null}
        <div className="field">
          <label htmlFor="picture-size">{t("Longest side")}</label>
          <select id="picture-size" value={pictureSize} onChange={(event) => bench.resizePictures(event.target.value as PictureSize)}>
            {(Object.keys(sizeNames) as PictureSize[]).map((size) => (
              <option key={size} value={size}>
                {t(sizeNames[size])}, {pictureSizes[size]} px
              </option>
            ))}
          </select>
          {own ? <small>{t("Pictures are made smaller here before they go into the file.")}</small> : null}
        </div>
      </section>

      <section>
        <h3>{t("The public table")}</h3>
        <p>{t("The same rows and columns as on the page, as a CSV file. Hidden columns stay out of it too.")}</p>
        <div className="row">
          <button
            type="button"
            className="btn"
            onClick={() => {
              const file = bench.table();
              save(file, file.name);
            }}
          >
            <FileDown size={18} aria-hidden="true" />
            {t("Download CSV")}
          </button>
          <SendMenu like={{ name: "table.csv", type: "text/csv" }} make={() => [bench.table()]} className="btn" />
        </div>
      </section>
    </div>
  );
}

/** Which rows go out: those with one of the chosen values in one column. */
function Rows({ bench, headings }: { bench: Bench; headings: readonly string[] }) {
  const { project, change } = bench;
  const { sheet, settings } = project;
  const { publish } = settings;
  const gone = publish !== null && publish.column < 0;
  const waiting = useMemo(() => new Map(undecided(sheet, { publish })), [sheet, publish]);
  const values = useMemo(() => {
    if (!publish || publish.column < 0) return [];
    const counts = new Map<string, number>();
    for (const row of sheet.rows) counts.set(row[publish.column], (counts.get(row[publish.column]) ?? 0) + 1);
    // What nobody has decided about yet comes first.
    return [...counts].sort((a, b) => Number(waiting.has(b[0])) - Number(waiting.has(a[0])) || b[1] - a[1]);
  }, [sheet, publish, waiting]);
  const all = values.map(([value]) => value);
  const shown = publishedRows(sheet, settings).length;
  const pick = (value: string) => {
    if (publish) change({ publish: { ...publish, known: [...new Set([...(publish.known ?? all), value])], values: publish.values.includes(value) ? publish.values.filter((one) => one !== value) : [...publish.values, value] } });
  };
  return (
    <section>
      <div className="field">
        <label htmlFor="publish">{t("Publish rows")}</label>
        <select
          id="publish"
          value={publish?.column ?? ""}
          onChange={(event) => {
            const column = Number(event.target.value);
            const every = [...new Set(sheet.rows.map((row) => row[column]))];
            change({ publish: event.target.value === "" ? null : { column, values: every, known: every } });
          }}
        >
          {gone ? (
            <option value={-1} disabled>
              {t("{name}, no longer in the table", { name: publish.lost ?? "" })}
            </option>
          ) : null}
          <option value="">{t("All rows")}</option>
          {headings.map((heading, column) => (
            <option key={heading} value={column}>
              {t("Choose by {name}", { name: heading })}
            </option>
          ))}
        </select>
      </div>
      {gone ? <p className="warn">{t("The column {name} decided which rows go out, and it is gone. Nothing is published until you choose again.", { name: publish.lost ?? "" })}</p> : null}
      {publish && !gone ? (
        <>
          {waiting.size ? (
            <div className="undecided">
              <p>{plural(waiting.size, "The last version brought a new value. Its rows stay out until you tick it.", "The last version brought {count} new values. Their rows stay out until you tick them.")}</p>
              <button type="button" className="link" onClick={() => change({ publish: { ...publish, known: all } })}>
                {t("Leave them out")}
              </button>
            </div>
          ) : null}
          <ul className="ticks many">
            {values.slice(0, most).map(([value, count]) => (
              <li key={value} data-new={waiting.has(value) || undefined}>
                <label>
                  <input type="checkbox" checked={publish.values.includes(value)} onChange={() => pick(value)} />
                  <span>
                    {value || t("Empty cells")}
                    {waiting.has(value) ? <em>{t("New")}</em> : null}
                  </span>
                  <b>{count}</b>
                </label>
              </li>
            ))}
          </ul>
          {values.length > most ? <p className="quiet">{plural(values.length - most, "and {count} more", "and {count} more")}</p> : null}
          <div className="row">
            <button type="button" className="link" onClick={() => change({ publish: { ...publish, values: all, known: all } })}>
              {t("Choose all")}
            </button>
            <button type="button" className="link" onClick={() => change({ publish: { ...publish, values: [], known: all } })}>
              {t("Choose none")}
            </button>
          </div>
        </>
      ) : null}
      <p className={shown ? "quiet" : "warn"}>{t("{shown} of {count} rows will be published.", { shown, count: sheet.rows.length })}</p>
    </section>
  );
}

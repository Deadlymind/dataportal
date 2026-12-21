"use client";
import { useMemo, useRef, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  ClipboardPaste,
  Monitor,
  Smartphone,
  UploadCloud,
  Check,
  Eye,
  X,
} from "lucide-react";
import type { WorkBook } from "xlsx";
import {
  publishedRows,
  defaults,
  generate,
  sample,
  type Settings,
  type Sheet,
} from "./catalog";
import { download } from "./files";
import { decodeText, getSheet, parseText, readBook, visibleSheets } from "./imports";
import "./tool.css";

export default function DataPortal() {
  const [sheet, update] = useState(sample),
    [opt, set] = useState(() => defaults(sample)),
    [source, name] = useState("Sample · City guide"),
    [mobile, resize] = useState(false),
    [pasted, edit] = useState(""),
    [separator, setSeparator] = useState(""),
    [error, warn] = useState(""),
    [pending, loading] = useState(false),
    [book, store] = useState<WorkBook>(),
    [sheetName, choose] = useState("");
  const open = useRef<HTMLInputElement>(null),
    pasteDialog = useRef<HTMLDialogElement>(null),
    preview = useRef<HTMLDialogElement>(null);
  const markup = useMemo(() => generate(sheet, opt), [sheet, opt]);
  const count = useMemo(() => publishedRows(sheet, opt).length, [sheet, opt]);
  const publishColumn = opt.publish?.column;
  const values = useMemo(
    () => publishColumn === undefined ? [] :
      Array.from(new Set(sheet.rows.map(row => row[publishColumn]))).sort(),
    [sheet, publishColumn],
  );
  function amend(v: Partial<Settings>) {
    set({ ...opt, ...v });
  }
  function load(
    data: Sheet,
    fileName: string,
    savedBook?: WorkBook,
    selected = "",
  ) {
    update(data);
    store(savedBook);
    choose(selected);
    set(defaults(data, data === sample ? "City guide" : "Directory"));
    name(fileName);
    warn("");
    edit("");
    pasteDialog.current?.close();
  }
  async function read(file?: File) {
    if (pending || (!file && !pasted.trim())) return;
    loading(true);
    warn("");
    try {
      if (
        (file && file.size > 8 * 1024 * 1024) ||
        (!file && pasted.length > 2000000)
      )
        throw Error(
          "Choose a file under 8 MB or paste up to 2 million characters.",
        );
      if (!file) {
        load(parseText(pasted, separator), "Pasted data");
        return;
      }
      if (!/\.(csv|txt|tsv|tab|xlsx|xls|xlsm|ods)$/i.test(file.name))
        throw Error("Choose a CSV, TSV, TXT, Excel or ODS file.");
      if (!file.size) throw Error("That file is empty.");
      const buffer = await file.arrayBuffer();
      if (/\.(csv|tsv|tab|txt)$/i.test(file.name)) {
        const delimiter = /\.(tsv|tab)$/i.test(file.name) ? "\t" : "";
        load(parseText(decodeText(buffer), delimiter), file.name);
        return;
      }
      const workbook = await readBook(buffer);
      const visible = visibleSheets(workbook);
      if (!visible.length) throw Error("No visible sheets found.");
      let problem: unknown;
      for (const title of visible) {
        try {
          const groups = await getSheet(workbook, title);
          load(groups, file.name, workbook, title);
          return;
        } catch (e) {
          problem = e;
        }
      }
      throw problem;
    } catch (e) {
      warn(
        e instanceof Error
          ? e.message
          : "Could not read this data. Try a UTF-8 CSV file.",
      );
    } finally {
      loading(false);
    }
  }
  function toggle(i: number) {
    const enabled = opt.visible.includes(i),
      visible = enabled
        ? opt.visible.filter((x) => x !== i)
        : [...opt.visible, i].sort((a, b) => a - b);
    amend({
      visible,
      category: enabled && opt.category === i ? -1 : opt.category,
    });
  }
  const choices = opt.visible.map((i) => (
    <option value={i} key={i} data-user-content="">
      {sheet.headers[i]}
    </option>
  ));
  return (
    <div
      className="dataportal stack"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) void read(e.dataTransfer.files[0]);
      }}
    >
      <div className="row dp-head">
        <div>
          <h1>Spreadsheet to website</h1>
          <p className="muted">
            Build a searchable directory from a table. No server required.
          </p>
        </div>
        <div className="row dp-head-actions">
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() => preview.current?.showModal()}
          >
            <Eye />
            Preview site
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={pending || count === 0}
            onClick={() => download("directory.html", markup)}
          >
            <Download />
            Export HTML
          </button>
        </div>
      </div>
      <div className="dp-grid">
        <section className="panel stack dp-panel">
          <div className="dp-drop">
            <input
              type="file"
              hidden
              accept=".csv,.txt,.tsv,.tab,.xlsx,.xlsm,.xls,.ods"
              ref={open}
              onChange={(e) => {
                if (e.target.files?.length) void read(e.target.files[0]);
                e.target.value = "";
              }}
            />
            <UploadCloud />
            <strong>Drop a spreadsheet</strong>
            <p className="muted">Excel, CSV, TSV or ODS · 8 MB</p>
            <div className="row">
              <button
                type="button"
                className="btn"
                disabled={pending}
                onClick={() => open.current?.click()}
              >
                <FileSpreadsheet />
                Open
              </button>
              <button
                type="button"
                className="btn"
                disabled={pending}
                onClick={() => {
                  warn("");
                  pasteDialog.current?.showModal();
                }}
              >
                <ClipboardPaste />
                Paste
              </button>
            </div>
          </div>
          {pending && <p role="status">Reading your spreadsheet…</p>}
          {error && <p role="alert">{error}</p>}
          <div className="row dp-caption">
            <b data-user-content={sheet === sample || source === "Pasted data" ? undefined : ""}>{source}</b>
            <span className="muted">{sheet.rows.length} rows</span>
          </div>
          {book && visibleSheets(book).length > 1 && (
            <label>
              Worksheet
              <select
                className="field"
                value={sheetName}
                disabled={pending}
                onChange={async (e) => {
                  const n = e.target.value;
                  loading(true);
                  try {
                    load(await getSheet(book, n), source, book, n);
                  } catch (err) {
                    warn(
                      err instanceof Error
                        ? err.message
                        : "Could not open worksheet.",
                    );
                  } finally {
                    loading(false);
                  }
                }}
              >
                {visibleSheets(book).map(v => (
                  <option key={v} value={v} data-user-content="">{v}</option>
                ))}
              </select>
            </label>
          )}
          {book && (
            <p className="muted">
              Check for hidden data, especially in XLS and ODS files. Changing worksheets resets publication settings.
            </p>
          )}
          <label>
            Website title
            <input
              className="field"
              value={opt.title}
              placeholder="Directory"
              onChange={(e) => amend({ title: e.target.value })}
            />
          </label>
          <label>
            Description
            <textarea
              className="field"
              rows={2}
              value={opt.summary}
              onChange={(e) => amend({ summary: e.target.value })}
            />
          </label>
          <div className="dp-double">
            <label>
              Card title
              <select
                className="field"
                value={opt.primary}
                onChange={(e) => {
                  const primary = Number(e.target.value);
                  amend({
                    primary,
                    category: opt.category === primary ? -1 : opt.category,
                  });
                }}
              >
                {choices}
              </select>
            </label>
            <label>
              Filter by
              <select
                className="field"
                value={opt.category}
                onChange={(e) => amend({ category: +e.target.value })}
              >
                <option value="-1">No filter</option>
                {choices.filter((_, i) => opt.visible[i] !== opt.primary)}
              </select>
            </label>
            <label>
              First view
              <select
                className="field"
                value={opt.mode}
                onChange={(e) =>
                  amend({ mode: e.target.value as Settings["mode"] })
                }
              >
                <option value="cards">Cards</option>
                <option value="table">Table</option>
              </select>
            </label>
            <label>
              Header tint
              <input
                type="color"
                value={opt.accent}
                onChange={(e) => amend({ accent: e.target.value })}
              />
            </label>
            <label>
              Rows per page
              <select className="field" value={opt.pageSize} onChange={e => amend({ pageSize: +e.target.value })}>
                {[6, 12, 24, 48].map(n => <option key={n}>{n}</option>)}
              </select>
            </label>
            <label>
              Publish rows
              <select
                className="field"
                value={publishColumn ?? -1}
                onChange={e => {
                  const column = +e.target.value;
                  amend({ publish: column === -1 ? undefined : { column, value: sheet.rows[0][column] } });
                }}
              >
                <option value="-1">All rows</option>
                {sheet.headers.map((h, i) => <option key={h} value={i} data-user-content="">{h}</option>)}
              </select>
            </label>
          </div>
          {opt.publish && (
            <label>
              Exact value
              <select
                className="field"
                value={opt.publish.value}
                onChange={e => amend({ publish: { column: Number(publishColumn), value: e.target.value } })}
              >
                {values.map(v => <option key={v} value={v} data-user-content={v ? "" : undefined}>{v || "(Blank)"}</option>)}
              </select>
            </label>
          )}
          <details open>
            <summary>
              Published columns · {opt.visible.length} of {sheet.headers.length}
            </summary>
            <div className="row">
              <button type="button" className="btn" disabled={opt.visible.length === 1}
                onClick={() => amend({ visible: [opt.primary], category: -1 })}>
                Title only
              </button>
              <button type="button" className="btn" disabled={opt.visible.length === sheet.headers.length}
                onClick={() => amend({ visible: sheet.headers.map((_, i) => i) })}>
                All columns
              </button>
            </div>
            <div className="dp-fields">
              {sheet.headers.map((h, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    disabled={opt.primary === i}
                    checked={opt.visible.includes(i)}
                    onChange={() => toggle(i)}
                  />
                  <span data-user-content="">{h}</span>
                </label>
              ))}
            </div>
          </details>
          <p className="muted">
            <strong aria-live="polite">{count} of {sheet.rows.length} rows will be published. </strong>
            Preview searches and filters only change the view. Uncheck private columns before sharing.
            {count === 0 && " Select a column with data or change the row selection to export."}
          </p>
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() => load(sample, "Sample · City guide")}
          >
            Use sample data
          </button>
        </section>
        <div className="dp-window panel">
          <div className="row dp-actions">
            <span className="row">
              <Check /> Live preview
            </span>
            <button
              type="button"
              className="btn"
              onClick={() => resize(false)}
              aria-pressed={!mobile}
              aria-label="Desktop preview"
              title="Fit preview to available width"
            >
              <Monitor />
            </button>
            <button
              type="button"
              aria-label="Mobile preview"
              title="Mobile preview"
              className="btn"
              aria-pressed={mobile}
              onClick={() => resize(true)}
            >
              <Smartphone />
            </button>
          </div>
          <iframe
            title="Directory preview"
            className={mobile ? "dp-phone" : undefined}
            style={{ maxWidth: mobile ? 375 : undefined }}
            sandbox="allow-scripts"
            srcDoc={markup}
          />
        </div>
      </div>
      <dialog aria-label="Paste cells" ref={pasteDialog} onClose={() => warn("")}>
        <h2>Paste a table</h2>
        <p className="muted">
          Put headings in the first row. Paste up to 2 million characters.
        </p>
        <label>
          Separator
          <select className="field" value={separator} onChange={e => setSeparator(e.target.value)}>
            <option value="">Auto-detect</option>
            <option value=",">Comma</option>
            <option value={"\t"}>Tab</option>
            <option value=";">Semicolon</option>
            <option value="|">Pipe</option>
          </select>
        </label>
        <textarea
          className="field"
          rows={8}
          aria-label="Spreadsheet data"
          placeholder={"Name,Category,City\nJuniper,Books,Bristol"}
          value={pasted}
          onChange={(e) => edit(e.target.value)}
        />
        {error && <p role="alert">{error}</p>}
        <div className="row">
          <button
            type="button"
            className="btn primary"
            disabled={pending || !pasted.trim()}
            onClick={() => void read()}
          >
            Use table
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => pasteDialog.current?.close()}
          >
            Cancel
          </button>
        </div>
      </dialog>
      <dialog className="dp-full" aria-label="Site preview" ref={preview}>
        <button
          type="button"
          className="btn"
          onClick={() => preview.current?.close()}
        >
          <X />
          Close preview
        </button>
        <iframe
          title="Full directory"
          loading="lazy"
          sandbox="allow-scripts"
          srcDoc={markup}
        />
      </dialog>
    </div>
  );
}

"use client";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { plural, t } from "../i18n";
import { useLocale } from "../use-locale";
import {
  DataError,
  displayCell,
  displayHeaders,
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

function usePreviewSession(edits: Partial<Settings>) {
  const ref = useRef<HTMLIFrameElement>(null);
  const session = useRef<{ port: MessagePort; controls: unknown } | null>(null);
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    // Keep the controls across language changes only. Replacing the sheet
    // or changing an editor setting starts a fresh preview as before.
    function connect() {
      const target = frame?.contentWindow;
      if (!target) return;
      const { port1, port2 } = new MessageChannel();
      const previous = session.current;
      previous?.port.close();
      const next = { port: port1, controls: previous?.controls };
      session.current = next;
      port1.onmessage = (event) => { next.controls = event.data; };
      // A sandbox without allow-same-origin has an opaque origin.
      target.postMessage("dataportal-preview", "*", [port2]);
      if (next.controls) port1.postMessage(next.controls);
    }
    frame.addEventListener("load", connect);
    connect();
    return () => {
      frame.removeEventListener("load", connect);
      session.current?.port.close();
      session.current = null;
    };
  }, [edits]);
  return ref;
}

export default function DataPortal() {
  const lang = useLocale();
  const [sheet, update] = useState(sample),
    [edits, set] = useState<Partial<Settings>>({}),
    [source, name] = useState(""),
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
  // Only untouched defaults should follow a language change. An explicit edit
  // (including clearing a field) always takes priority over a translated value.
  const opt = useMemo(() => ({ ...defaults(sheet), ...edits }), [sheet, edits, lang]);
  const headers = useMemo(() => displayHeaders(sheet), [sheet, lang]);
  const markup = useMemo(() => generate(sheet, opt, true), [sheet, opt, lang]);
  const inlineFrame = usePreviewSession(edits);
  const fullFrame = usePreviewSession(edits);
  const count = useMemo(() => publishedRows(sheet, opt).length, [sheet, opt]);
  const publishColumn = opt.publish?.column;
  const values = useMemo(() => {
    if (publishColumn === undefined) return [];
    const values = new Set(sheet.rows.map((row) => row[publishColumn]));
    const compare = new Intl.Collator(lang, { numeric: true }).compare;
    return Array.from(values, (value) => ({
      value,
      label: value ? displayCell(sheet, publishColumn, value) : t("(Blank)"),
    })).sort((a, b) => compare(a.label, b.label));
  }, [sheet, publishColumn, lang]);
  const delimiter = separator || ",";
  const pasteExample = [
    [t("Name"), t("Category"), t("City")],
    [t("Juniper"), t("Books"), t("Bristol")],
  ].map((row) => row.join(delimiter)).join("\n");
  function amend(v: Partial<Settings>) {
    set((previous) => ({ ...previous, ...v }));
  }
  function load(
    data: Sheet,
    fileName = "",
    savedBook?: WorkBook,
    selected = "",
  ) {
    update(data);
    store(savedBook);
    choose(selected);
    set({});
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
        throw new DataError(
          "Choose a file under 8 MB or paste up to 2 million characters.",
        );
      if (!file) {
        load(parseText(pasted, separator));
        return;
      }
      if (!/\.(csv|txt|tsv|tab|xlsx|xls|xlsm|ods)$/i.test(file.name))
        throw new DataError("Choose a CSV, TSV, TXT, Excel or ODS file.");
      if (!file.size) throw new DataError("That file is empty.");
      const buffer = await file.arrayBuffer();
      if (/\.(csv|tsv|tab|txt)$/i.test(file.name)) {
        const delimiter = /\.(tsv|tab)$/i.test(file.name) ? "\t" : "";
        load(parseText(decodeText(buffer), delimiter), file.name);
        return;
      }
      const workbook = await readBook(buffer);
      const visible = visibleSheets(workbook);
      if (!visible.length) throw new DataError("No visible sheets found.");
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
        e instanceof DataError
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
      {headers[i]}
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
            onClick={() => download("directory.html", generate(sheet, opt))}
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
          {error && <p role="alert" translate="no">{t(error)}</p>}
          <div className="row dp-caption">
            <b translate="no" dir="auto">
              {source || (sheet === sample ? t("Sample · City guide") : t("Pasted data"))}
            </b>
            <span className="muted" translate="no">
              {plural(sheet.rows.length, "{count} row", "{count} rows")}
            </span>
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
                      err instanceof DataError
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
              dir="auto"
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
              dir="auto"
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
                {headers.map((h, i) => <option key={i} value={i} data-user-content="">{h}</option>)}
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
                {values.map(({ value, label }) => (
                  <option key={value} value={value} translate="no">{label}</option>
                ))}
              </select>
            </label>
          )}
          <details open>
            <summary translate="no">
              {t("Published columns · {shown} of {total}", {
                shown: opt.visible.length, total: headers.length,
              })}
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
              {headers.map((h, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    disabled={opt.primary === i}
                    checked={opt.visible.includes(i)}
                    onChange={() => toggle(i)}
                  />
                  <span data-user-content="" dir="auto">{h}</span>
                </label>
              ))}
            </div>
          </details>
          <p className="muted">
            <strong aria-live="polite" translate="no">
              {plural(sheet.rows.length, "{shown} of {count} row will be published.",
                "{shown} of {count} rows will be published.", { shown: count })}
            </strong>
            Preview searches and filters only change the view. Uncheck private columns before sharing.
            {count === 0 && " Select a column with data or change the row selection to export."}
          </p>
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() => load(sample)}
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
            ref={inlineFrame}
            translate="no"
            title={t("Directory preview")}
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
          translate="no"
          dir="auto"
          aria-label={t("Spreadsheet data")}
          placeholder={pasteExample}
          value={pasted}
          onChange={(e) => edit(e.target.value)}
        />
        {error && <p role="alert" translate="no">{t(error)}</p>}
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
          ref={fullFrame}
          translate="no"
          title={t("Full directory")}
          loading="lazy"
          sandbox="allow-scripts"
          srcDoc={markup}
        />
      </dialog>
    </div>
  );
}

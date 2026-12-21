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
  convert,
  defaults,
  generate,
  sample,
  type Settings,
  type Sheet,
} from "./catalog";
import { download } from "./files";
import "./tool.css";

async function getSheet(book: WorkBook, name: string) {
  const { utils } = await import("xlsx");
  const worksheet = book.Sheets[name],
    range = worksheet?.["!ref"];
  if (!range) throw Error("That sheet is empty. Choose a different worksheet.");
  const { s, e } = utils.decode_range(range);
  if (
    e.r - s.r >= 10001 ||
    e.c - s.c >= 80 ||
    (e.r - s.r + 1) * (e.c - s.c + 1) > 300000
  )
    throw Error(
      "Use a sheet with up to 10,000 records, 80 columns and 300,000 cells.",
    );
  return convert(
    utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: "",
      raw: false,
      blankrows: false,
      skipHidden: true,
    }),
  );
}
export default function DataPortal() {
  const [sheet, update] = useState(sample),
    [opt, set] = useState(() => defaults(sample)),
    [source, name] = useState("Sample · City guide"),
    [mobile, resize] = useState(false),
    [pasted, edit] = useState(""),
    [error, warn] = useState(""),
    [pending, loading] = useState(false),
    [book, store] = useState<WorkBook>(),
    [sheetName, choose] = useState("");
  const open = useRef<HTMLInputElement>(null),
    pasteDialog = useRef<HTMLDialogElement>(null),
    preview = useRef<HTMLDialogElement>(null);
  const markup = useMemo(() => generate(sheet, opt), [sheet, opt]);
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
    set(defaults(data, fileName.split(/\.[^.]+$/)[0]));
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
      const { read: parse } = await import("xlsx");
      const csv = !file || /\.(csv|tsv|txt)$/i.test(file.name);
      const data = file
        ? csv
          ? await file.text()
          : await file.arrayBuffer()
        : pasted;
      const workbook = parse(data, {
        type: csv ? "string" : "array",
        raw: true,
        cellHTML: false,
        cellStyles: true,
        cellFormula: false,
      });
      const visible = workbook.SheetNames.filter(
        (_, i) => !workbook.Workbook?.Sheets?.[i]?.Hidden,
      );
      if (!visible.length) throw Error("No visible sheets found.");
      let problem: unknown;
      for (const title of visible) {
        try {
          const groups = await getSheet(workbook, title);
          load(groups, file?.name || "Pasted data", workbook, title);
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
    <option value={i} key={i}>
      {sheet.headers[i]}
    </option>
  ));
  return (
    <div
      className="dataportal stack"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void read(e.dataTransfer.files[0]);
      }}
    >
      <div className="row dp-head">
        <div>
          <h1>Spreadsheet to website</h1>
          <p className="muted">
            Build a searchable directory from a table. No server required.
          </p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => preview.current?.showModal()}
        >
          <Eye />
          Preview site
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => download("directory.html", markup)}
        >
          <Download />
          Export HTML
        </button>
      </div>
      <div className="dp-grid">
        <section className="panel stack dp-panel">
          <div className="dp-drop">
            <input
              type="file"
              hidden
              accept=".csv,.txt,.tsv,.xlsx,.xls,.ods"
              ref={open}
              onChange={(e) => {
                void read(e.target.files?.[0]);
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
            <b>{source}</b>
            <span className="muted">{sheet.rows.length} rows</span>
          </div>
          {book && book.SheetNames.length > 1 && (
            <label>
              Worksheet
              <select
                className="field"
                value={sheetName}
                onChange={async (e) => {
                  const n = e.target.value;
                  try {
                    load(await getSheet(book, n), source, book, n);
                  } catch (err) {
                    warn(
                      err instanceof Error
                        ? err.message
                        : "Could not open worksheet.",
                    );
                  }
                }}
              >
                {book.SheetNames.map((v, i) =>
                  book.Workbook?.Sheets?.[i]?.Hidden ? null : (
                    <option key={i}>{v}</option>
                  ),
                )}
              </select>
            </label>
          )}
          <label>
            Website title
            <input
              className="field"
              value={opt.title}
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
          </div>
          <details open>
            <summary>
              Published columns · {opt.visible.length} of {sheet.headers.length}
            </summary>
            <div className="dp-fields">
              {sheet.headers.map((h, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    disabled={opt.primary === i}
                    checked={opt.visible.includes(i)}
                    onChange={() => toggle(i)}
                  />
                  <span>{h}</span>
                </label>
              ))}
            </div>
          </details>
          <p className="muted">
            Every row in the selected columns is included in the download, even
            if filtered out in the preview. Uncheck private columns before
            sharing.
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              load(sample, "Sample · City guide");
              set(defaults(sample));
            }}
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
            >
              <Monitor />
            </button>
            <button
              type="button"
              aria-label="Mobile preview"
              className="btn"
              aria-pressed={mobile}
              onClick={() => resize(true)}
            >
              <Smartphone />
            </button>
          </div>
          <iframe
            title="Directory preview"
            style={{ maxWidth: mobile ? 375 : undefined }}
            sandbox="allow-scripts"
            srcDoc={markup}
          />
        </div>
      </div>
      <dialog aria-label="Paste cells" ref={pasteDialog}>
        <h2>Paste a table</h2>
        <p className="muted">
          Include headings in the first row. Separate columns with commas or
          tabs.
        </p>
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

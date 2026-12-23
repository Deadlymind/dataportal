"use client";
// The workspace: a cabinet with three drawers at the side, and the page that
// comes out of it, large.
import { ClipboardPaste, Download, FolderOpen, PanelsTopLeft, Redo2, Table2, Undo2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { readableSize, useCommands, useIntake } from "@/kit";
import { tableFiles } from "@/portal/open.shared";
import { filesIn, hasFolder } from "@/portal/pictures";
import { useHeldPlace } from "@/ui/use-held-place";
import { Cells } from "./cells";
import { Columns } from "./columns";
import { PasteDialog } from "./paste";
import { type Device, Preview, type Screen } from "./preview";
import { StyleDrawer } from "./style-drawer";
import { TableDrawer } from "./table-drawer";
import { useProject } from "./use-project";
import { VersionsDialog } from "./versions";
import "./editor.css";

type Drawer = "columns" | "page" | "table";
type Door = "page" | "cells";

export function Editor() {
  const [drawer, setDrawer] = useState<Drawer | null>("columns");
  const bench = useProject(() => setDrawer("table"));
  const { project, page, take, weight, busy } = bench;
  const [ready, setReady] = useState(false);
  const [door, setDoor] = useState<Door>("page");
  const [device, setDevice] = useState<Device>("desktop");
  const [lit, setLit] = useState<number | null>(null);
  const [pasting, setPasting] = useState(false);
  /** While a window asks something, no other file gets in behind it. */
  const asking = pasting || Boolean(bench.pending);
  const [whole, setWhole] = useState(false);
  const screen = useRef<Screen | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const paster = useRef<HTMLButtonElement>(null);
  useHeldPlace();

  // On a phone the drawers cover part of the page, so they start closed.
  useEffect(() => {
    if (matchMedia("(max-width: 860px)").matches) setDrawer(null);
    setReady(true);
  }, []);

  const intake = useIntake({
    accept: `${tableFiles},image/*,.avif,.webp,.svg`,
    multiple: true,
    dropText: t("Drop a table, pictures or a folder of pictures"),
    onFiles: (files) => void take(files),
    enabled: !asking,
  });
  // A dropped folder has to be read here: the browser hands it over as one item without its files.
  useEffect(() => {
    const drop = (event: DragEvent) => {
      const { dataTransfer } = event;
      if (asking || !dataTransfer || !hasFolder(dataTransfer)) return;
      event.preventDefault();
      void filesIn(dataTransfer).then((files) => take(files.filter(({ name }) => !name.startsWith("."))));
    };
    window.addEventListener("drop", drop, true);
    return () => window.removeEventListener("drop", drop, true);
  }, [asking, take]);

  const file = t("File");
  const view = t("View");
  useCommands([
    { id: "download", title: t("Download page"), group: file, keys: "mod+s", run: () => void bench.download(), also: "export html save" },
    { id: "open", title: t("Open a spreadsheet"), group: file, keys: "mod+o", run: intake.pick, also: "csv xlsx excel" },
    { id: "paste", title: t("Paste cells"), group: file, run: () => setPasting(true) },
    { id: "sample", title: t("Use sample data"), group: file, run: bench.openSample, when: project.origin.kind !== "sample" },
    { id: "undo", title: t("Undo"), group: t("Edit"), keys: "mod+z", run: bench.undo, when: bench.canUndo },
    { id: "redo", title: t("Redo"), group: t("Edit"), keys: ["mod+shift+z", "mod+y"], run: bench.redo, when: bench.canRedo },
    { id: "search", title: t("Search the page"), group: view, keys: "/", run: () => screen.current?.search(), when: door === "page" },
    { id: "door", title: door === "page" ? t("Show the table") : t("Show the page"), group: view, keys: "mod+e", run: () => setDoor(door === "page" ? "cells" : "page") },
    { id: "columns", title: t("Columns"), group: view, run: () => setDrawer("columns") },
    { id: "move", title: t("Move a column, on its handle"), group: t("Edit"), keys: ["up", "down"], when: drawer === "columns" },
    { id: "style", title: t("Design"), group: view, run: () => setDrawer("page") },
    { id: "table", title: t("Data"), group: view, run: () => setDrawer("table") },
    { id: "phone", title: t("Mobile preview"), group: view, run: () => setDevice("phone"), when: door === "page" && device !== "phone" },
    { id: "desktop", title: t("Desktop preview"), group: view, run: () => setDevice("desktop"), when: door === "page" && device !== "desktop" },
    { id: "whole", title: t("Preview site"), group: view, run: () => setWhole(true), when: door === "page" },
    { id: "close-drawer", title: "", keys: "escape", run: () => setDrawer(null), when: drawer !== null && ready && typeof matchMedia !== "undefined" && matchMedia("(max-width: 860px)").matches, onlyKeys: true },
  ]);

  const hidden = project.settings.slots.filter(({ role }) => role === "hidden").length;
  const drawers: { id: Drawer; name: string; note: string; inside: () => ReactNode }[] = [
    { id: "columns", name: t("Columns"), note: hidden ? plural(hidden, "{count} hidden", "{count} hidden") : String(project.sheet.headers.length), inside: () => <Columns bench={bench} lit={lit} onLit={setLit} /> },
    { id: "page", name: t("Design"), note: t({ index: "Index cards", exhibition: "Exhibition", ledger: "Ledger" }[project.settings.look]), inside: () => <StyleDrawer bench={bench} /> },
    { id: "table", name: t("Data"), note: plural(page.data.rows.length, "{count} row", "{count} rows"), inside: () => <TableDrawer bench={bench} onOpen={intake.pick} onPaste={() => setPasting(true)} /> },
  ];
  const tool = (label: string, run: () => void, can: boolean, why: string, icon: ReactNode) => (
    <button type="button" aria-label={label} title={can ? label : why} aria-disabled={!can} onClick={() => can && run()}>
      {icon}
    </button>
  );

  return (
    <div className="bench-top" data-user-content="" data-ready={ready || undefined} data-drawer={drawer ?? undefined}>
      {intake.field}
      <h1 className="hide">{t("Editor")}</h1>
      <div className="tools">
        <button type="button" className="tools-open" ref={opener} onClick={intake.pick}>
          <FolderOpen size={19} aria-hidden="true" />
          {t("Open a spreadsheet")}
        </button>
        <button type="button" className="tools-paste" ref={paster} onClick={() => setPasting(true)}>
          <ClipboardPaste size={19} aria-hidden="true" />
          {t("Paste cells")}
        </button>
        <fieldset className="tools-doors" aria-label={view}>
          <button type="button" aria-pressed={door === "page"} onClick={() => setDoor("page")}>
            <PanelsTopLeft size={18} aria-hidden="true" />
            {t("Page")}
          </button>
          <button type="button" aria-pressed={door === "cells"} onClick={() => setDoor("cells")}>
            <Table2 size={18} aria-hidden="true" />
            {t("Table")}
          </button>
        </fieldset>
        <div className="tools-steps">
          {tool(t("Undo"), bench.undo, bench.canUndo, t("Nothing to undo"), <Undo2 size={20} aria-hidden="true" />)}
          {tool(t("Redo"), bench.redo, bench.canRedo, t("Nothing to redo"), <Redo2 size={20} aria-hidden="true" />)}
        </div>
      </div>
      {/* Not "disabled" while it works, like the two above: a button that is loses the focus, and whoever uses the keyboard starts from the top again. */}
      <button
        type="button"
        className="btn main export"
        aria-disabled={Boolean(busy)}
        onClick={() => {
          if (!busy) void bench.download();
        }}
      >
        <Download size={19} aria-hidden="true" />
        <span>{t("Download page")}</span>
        <small>{weight ? readableSize(weight) : ""}</small>
      </button>

      <div className="chest">
        {drawers.map(({ id, name, note, inside }) => (
          <section key={id} data-open={drawer === id || undefined}>
            <h2>
              <button type="button" className="chest-face" aria-expanded={drawer === id} onClick={() => setDrawer(drawer === id ? null : id)}>
                <span className="chest-label">
                  {name}
                  <small>{note}</small>
                </span>
                <i />
              </button>
            </h2>
            {drawer === id ? (
              <div className="chest-inside" data-scroll="" data-drawer={id}>
                {inside()}
              </div>
            ) : null}
          </section>
        ))}
      </div>

      <div className="floor" data-door={door}>
        <Preview bench={bench} lit={lit} device={device} onDevice={setDevice} whole={whole} onWhole={setWhole} screen={screen} />
        {door === "cells" ? (
          <div className="floor-cells">
            <Cells bench={bench} onLit={setLit} />
          </div>
        ) : null}
        <p className="hide" role="status">
          {busy?.text}
        </p>
        {busy ? (
          <div className="busy">
            <p>
              {busy.text}
              {busy.all ? ` ${busy.done} / ${busy.all}` : ""}
            </p>
            {busy.stop ? (
              <button type="button" onClick={busy.stop}>
                {t("Cancel")}
              </button>
            ) : null}
            <progress {...(busy.all ? { value: busy.done, max: busy.all } : {})} aria-label={busy.text} />
          </div>
        ) : null}
      </div>
      <PasteDialog bench={bench} open={pasting} onClose={() => setPasting(false)} back={paster} />
      <VersionsDialog bench={bench} />
    </div>
  );
}

"use client";
// Opens tables, takes pictures in, compares versions, remembers everything.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { takeOver, takeOverFile } from "@/handover";
import { plural, rtl, t } from "@/i18n";
import { fileName, readKey, removeKey, save, toast, useDraft, useHistory, writeKey } from "@/kit";
import { buildPage } from "@/portal/build";
import { carry, type Comparison, compare } from "@/portal/compare";
import { titleFrom } from "@/portal/detect";
import { pageLabels } from "@/portal/labels";
import { openTable, tableFiles } from "@/portal/open";
import type { Order } from "@/portal/open.shared";
import { type Album, fetchPicture, isPicture, type PictureSize, pictureKey, pictureSizes, prepare } from "@/portal/pictures";
import { DataError, toCsv } from "@/portal/table";
import type { Settings, Sheet } from "@/portal/types";
import { nextMuseum } from "@/sample/museum";
import { useLocale } from "@/use-locale";
import { likeness, openedProject, type Project, pictureOf, sampleProject, withPictures } from "./project";

type Kept = { project: Project; file: File | null };
/** A table that was opened while another one was there, waiting for a decision. */
export type Pending = { sheet: Sheet; name: string; file: File | null; comparison: Comparison; project: Project };
export type Busy = { text: string; done?: number; all?: number };

const isTable = (file: File) => new RegExp(`(${tableFiles.replaceAll(".", "\\.").replaceAll(",", "|")})$`, "i").test(file.name);
const titleColumn = ({ settings }: Project) => settings.slots.find(({ role }) => role === "title")?.source;

export function useProject() {
  const lang = useLocale();
  const { value: project, set, undo, redo, canUndo, canRedo, reset } = useHistory<Project>(sampleProject);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [earlier, setEarlier] = useState<Kept | null>(null);
  /** Where the preview opens: the search somebody made on the home page. */
  const [start, setStart] = useState("");
  const file = useRef<File | null>(null);
  const untouched = useRef(project);
  const originals = useRef(new Map<string, File>());
  const latest = useRef(project);
  useEffect(() => {
    latest.current = project;
  });

  /* The draft */

  const kept = useMemo<Kept | null>(() => (project === untouched.current ? null : { project, file: file.current }), [project]);
  const draft = useDraft<Kept>(
    "editor",
    kept,
    (value) => {
      file.current = value.file;
      reset(value.project);
    },
    2,
  );
  const { forget } = draft;
  // The sample speaks the language of the visitor, as long as nothing was changed in it.
  const spoken = useRef(lang);
  useEffect(() => {
    if (spoken.current === lang) return;
    spoken.current = lang;
    if (latest.current !== untouched.current) return;
    untouched.current = sampleProject();
    latest.current = untouched.current;
    reset(untouched.current);
  }, [lang, reset]);

  /** Somebody's own table is never simply gone: the last one waits until it is asked for. */
  const putAside = useCallback((): Kept | null => {
    const own = latest.current;
    if (own === untouched.current || own.origin.kind === "sample") return null;
    const value = { project: own, file: file.current };
    setEarlier(value);
    void writeKey("editor-earlier", value).catch(() => undefined);
    return value;
  }, []);
  const bringBack = useCallback(
    (value: Kept) => {
      file.current = value.file;
      set(value.project);
      setEarlier(null);
      void removeKey("editor-earlier").catch(() => undefined);
    },
    [set],
  );

  /* Opening */

  const accept = useCallback(
    (next: Project, from: File | null) => {
      putAside();
      file.current = from;
      originals.current.clear();
      latest.current = next;
      set(next);
    },
    [putAside, set],
  );
  const read = useCallback(
    async (order: Omit<Order, "language">, name: string, asVersion = false) => {
      setBusy({ text: t("Reading {name}…", { name }) });
      try {
        const opened = await openTable({ ...order, language: lang });
        if (!opened) return false;
        const now = latest.current;
        const from = order.file ?? null;
        const next = openedProject(opened, name, from ? titleFrom(name) : t("My catalogue"), lang, from ? "file" : "paste");
        // The same headings as in the table that is open: most likely its next version.
        if (asVersion || (now.origin.kind !== "sample" && !order.worksheet && likeness(now.sheet, opened.sheet) >= 0.6)) {
          setPending({ sheet: opened.sheet, name, file: from, comparison: compare(now.sheet, opened.sheet, titleColumn(now)), project: next });
          return true;
        }
        accept(next, from);
        toast.success(t("Opened {name}", { name }), { id: "opened", description: plural(opened.sheet.rows.length, "{count} row", "{count} rows") });
        return true;
      } catch (error) {
        toast.error(error instanceof DataError ? t(error.message) : t("Could not read this data. Try a UTF-8 CSV file."), { id: "opened", description: name });
        return false;
      } finally {
        setBusy(null);
      }
    },
    [accept, lang],
  );
  const openWorksheet = (worksheet: string) => {
    if (file.current) void read({ file: file.current, worksheet }, file.current.name);
    else toast.error(t("Open the workbook again to switch to another worksheet."));
  };
  const openSample = () => {
    putAside();
    file.current = null;
    originals.current.clear();
    untouched.current = sampleProject();
    set(untouched.current);
    void forget();
  };

  /* The next version */

  const compareSample = () => {
    const sheet = nextMuseum();
    const now = latest.current;
    setPending({ sheet, name: t("Next month’s table"), file: null, comparison: compare(now.sheet, sheet, titleColumn(now)), project: { ...sampleProject(sheet), settings: now.settings } });
  };
  const compareBy = (key: number | null) => {
    if (pending) setPending({ ...pending, comparison: compare(project.sheet, pending.sheet, undefined, key) });
  };
  const takeVersion = () => {
    if (!pending) return;
    const { sheet, comparison, name } = pending;
    file.current = pending.file;
    const { origin } = pending.project;
    set({ ...project, sheet, settings: carry(project.settings, comparison), fresh: comparison.added, origin: { ...origin, kind: project.origin.kind === "sample" ? "sample" : origin.kind, name } });
    setPending(null);
    toast.success(t("The new version is in. Your settings stayed."), { action: { label: t("Undo"), onClick: undo } });
  };
  const takeAsNew = () => {
    if (!pending) return;
    accept(pending.project, pending.file);
    setPending(null);
  };

  /* Pictures */

  const takePictures = useCallback(
    async (files: readonly File[], size?: PictureSize) => {
      const limit = pictureSizes[size ?? latest.current.pictureSize];
      const album: Album = {};
      const failed: string[] = [];
      const text = t("Making the pictures ready…");
      setBusy({ text, done: 0, all: files.length });
      for (const [at, one] of files.entries()) {
        try {
          album[pictureKey(one.name)] = await prepare(one, one.name, limit);
          originals.current.set(pictureKey(one.name), one);
        } catch {
          failed.push(one.name);
        }
        setBusy({ text, done: at + 1, all: files.length });
      }
      setBusy(null);
      const count = Object.keys(album).length;
      if (failed.length) toast.error(plural(failed.length, "{count} picture could not be read.", "{count} pictures could not be read."), { description: failed.slice(0, 5).join(", ") });
      if (!count) return;
      const next = withPictures(latest.current, album);
      set({ ...next.project, ...(size ? { pictureSize: size } : {}) });
      if (size) return;
      if (next.found) toast.success(plural(count, "{count} picture taken in", "{count} pictures taken in"), { id: "pictures", description: plural(next.found, "{count} entry has one now.", "{count} entries have one now.") });
      else toast.error(t("No entry names these files."), { id: "pictures", description: t("Add a column with the file names, or name each file like its entry.") });
    },
    [set],
  );
  const resizePictures = (size: PictureSize) => {
    const names = Object.keys(project.album);
    const files = names.flatMap((name) => originals.current.get(name) ?? []);
    if (names.length && files.length === names.length) void takePictures(files, size);
    else {
      set({ ...project, pictureSize: size });
      if (names.length) toast.info(t("The new size counts for the pictures you add from now on. Choose the folder again to change these."));
    }
  };
  const fetchPictures = async (addresses: readonly string[]) => {
    const limit = pictureSizes[project.pictureSize];
    const album: Album = {};
    let done = 0;
    const text = t("Fetching the pictures…");
    const waiting = [...addresses];
    setBusy({ text, done, all: addresses.length });
    const work = async () => {
      for (let address = waiting.shift(); address; address = waiting.shift()) {
        try {
          album[address] = await fetchPicture(address, limit);
        } catch {
          // This site does not let other pages read its pictures. The address stays in the table.
        }
        done += 1;
        setBusy({ text, done, all: addresses.length });
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    setBusy(null);
    const count = Object.keys(album).length;
    if (count) set({ ...latest.current, album: { ...latest.current.album, ...album } });
    const left = addresses.length - count;
    if (left) toast.info(plural(left, "{count} picture stays on the web.", "{count} pictures stay on the web."), { description: t("Their sites do not let other pages copy them. They still show for visitors who are online.") });
    else toast.success(plural(count, "{count} picture taken in", "{count} pictures taken in"), { id: "pictures" });
  };

  /** Files of any kind, however they arrived. */
  const take = useCallback(
    async (files: readonly File[]) => {
      const table = files.find(isTable);
      const images = files.filter(isPicture);
      if (table && !(await read({ file: table }, table.name))) return;
      if (images.length) await takePictures(images);
      else if (!table) toast.error(t("Choose a CSV, TSV, TXT, Excel or ODS file."), { description: files[0]?.name });
    },
    [read, takePictures],
  );

  // What the home page sent along, once the draft of the last visit has been read.
  const arrived = useRef(false);
  useEffect(() => {
    if (!draft.ready || arrived.current) return;
    arrived.current = true;
    void readKey<Kept>("editor-earlier")
      .then((value) => setEarlier((now) => now ?? value ?? null))
      .catch(() => undefined);
    const parcel = takeOver();
    if (parcel) {
      setStart(parcel.address);
      const own = putAside();
      if (own) toast.info(t("Your own table is put aside."), { action: { label: t("Bring it back"), onClick: () => bringBack(own) } });
      const next = sampleProject(parcel.sheet);
      if (!parcel.sheet) untouched.current = next;
      file.current = null;
      latest.current = next;
      reset(next);
    }
    void takeOverFile().then((given) => (given ? take([given]) : undefined));
  }, [draft.ready, bringBack, putAside, reset, take]);

  /* The page that comes out of it */

  const page = useMemo(() => buildPage({ sheet: project.sheet, settings: project.settings, picture: pictureOf(project), fresh: project.fresh }, lang, rtl(), pageLabels()), [project, lang]);
  const write = useCallback(async () => {
    const [{ finish }, { lettersFor }] = await Promise.all([import("@/portal/generate"), import("@/portal/letters")]);
    const { data, labels, options } = page;
    const letters = options.letters ? await lettersFor(JSON.stringify([data.rows, data.columns.map(({ name }) => name), labels, options.title, options.summary])) : "";
    return finish(page, letters);
  }, [page]);
  // How heavy the file is right now. It is written for this, so the number is the true one.
  const [weight, setWeight] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      write().then(
        ({ size }) => {
          if (active) setWeight(size.all);
        },
        () => undefined,
      );
    }, 1200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [write]);
  const empty = !page.data.rows.length || !page.data.columns.length;
  const download = async () => {
    if (empty) {
      toast.error(t("Select a column with data or change the row selection to export."));
      return;
    }
    setBusy({ text: t("Writing the page…") });
    try {
      const { html } = await write();
      save(new Blob([html], { type: "text/html" }), fileName(project.settings.title, "html"));
    } catch {
      toast.error(t("The page could not be written. Try again, or switch off the embedded typefaces."));
    } finally {
      setBusy(null);
    }
  };
  /** The same rows and columns as a plain table. */
  const table = () => new File([toCsv([page.data.columns.map(({ name }) => name), ...page.origin.map((row) => page.data.columns.map(({ source }) => project.sheet.rows[row][source ?? 0]))])], fileName(project.settings.title, "csv"), { type: "text/csv" });

  const change = useCallback((settings: Partial<Settings>, label?: string) => set((now) => ({ ...now, settings: { ...now.settings, ...settings } }), label), [set]);

  return {
    lang,
    project,
    page,
    weight,
    empty,
    set,
    change,
    undo,
    redo,
    canUndo,
    canRedo,
    draft,
    busy,
    start,
    earlier,
    bringBack,
    take,
    read,
    openWorksheet,
    openSample,
    pending,
    dismiss: () => setPending(null),
    compareSample,
    compareBy,
    takeVersion,
    takeAsNew,
    resizePictures,
    fetchPictures,
    write,
    download,
    table,
  };
}
export type Bench = ReturnType<typeof useProject>;

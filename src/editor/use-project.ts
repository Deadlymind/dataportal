"use client";
// Opens tables, takes pictures in, compares versions, remembers everything.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { takeOver, takeOverFile } from "@/handover";
import { plural, rtl, t } from "@/i18n";
import { fileName, readKey, removeKey, save, toast, useDraft, useHistory, writeKey } from "@/kit";
import { buildPage, pageId, undecided } from "@/portal/build";
import { carry, compare } from "@/portal/compare";
import { titleFrom } from "@/portal/detect";
import { pageLabels } from "@/portal/labels";
import { openTable, stopOpening, tableFiles } from "@/portal/open";
import type { Order } from "@/portal/open.shared";
import { type Album, fetchPicture, isPicture, pathOf, type PictureSize, pictureKey, pictureSizes, prepare } from "@/portal/pictures";
import { DataError, toCsv } from "@/portal/table";
import type { Settings, Sheet } from "@/portal/types";
import { nextMuseum } from "@/sample/museum";
import { useLocale } from "@/use-locale";
import { leftOut } from "./left-out";
import { isUntouched, likeness, openedProject, type Project, pictureOf, sampleProject, withPictures, withVersion } from "./project";

/** A table that was opened while another one was there, waiting for a decision. The pictures that came with it wait too. */
export type Pending = {
  sheet: Sheet;
  name: string;
  project: Project;
  images: readonly File[];
  /** The column that entries are recognised by, once somebody has chosen one. */
  key?: number | null;
  /** New values of the column that decides which rows go out, as far as they may go out too. */
  allowed?: readonly string[];
};
export type Busy = { id: number; text: string; done?: number; all?: number; stop?: () => void };

const isTable = (file: File) => new RegExp(`(${tableFiles.replaceAll(".", "\\.").replaceAll(",", "|")})$`, "i").test(file.name);
const titleColumn = ({ settings }: Project) => settings.slots.find(({ role }) => role === "title")?.source;
/** Work from the first weeks does not say yet what the shortlists of its visitors are kept under. It is what it was at the last download. */
const settled = (project: Project): Project =>
  project.settings.id === undefined && project.origin.kind !== "sample" ? { ...project, settings: { ...project.settings, id: pageId(project.sheet, project.settings) } } : project;

/** `toRows` shows the place where the maker says which rows go out. */
export function useProject(toRows: () => void) {
  const lang = useLocale();
  const { value: project, set, amend, undo, redo, canUndo, canRedo, reset } = useHistory<Project>(sampleProject);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  // Always with the table that is open now, whatever happened to it since the other one arrived.
  const comparison = useMemo(() => (pending ? compare(project.sheet, pending.sheet, titleColumn(project), pending.key) : null), [project, pending]);
  /** The settings as they would be with it. */
  const carried = useMemo(() => (pending && comparison ? carry(project.settings, comparison, project.sheet, pending.sheet) : null), [project, pending, comparison]);
  const [earlier, setEarlier] = useState<Project | null>(null);
  /** Where the preview opens: the search somebody made on the home page. */
  const [start, setStart] = useState("");
  const untouched = useRef(project);
  const originals = useRef(new Map<string, File>());
  const latest = useRef(project);
  useEffect(() => {
    latest.current = project;
  });
  /** Says that something takes a while. Whoever began last is shown, and nobody takes down the sign of another. */
  const signs = useRef(0);
  const working = useCallback((text: string, all?: number, stop?: () => void) => {
    signs.current += 1;
    const id = signs.current;
    setBusy({ id, text, stop, ...(all ? { done: 0, all } : {}) });
    return {
      step: (done: number) => setBusy((now) => (now?.id === id ? { ...now, done } : now)),
      end: () => setBusy((now) => (now?.id === id ? null : now)),
    };
  }, []);

  /* The draft */

  /** The first time this is the work of the last visit. After that it is the version from another tab, and undo leads back. */
  const restored = useRef(false);
  const restore = (stored: Project) => {
    const value = settled(stored);
    originals.current.clear();
    if (isUntouched(value)) untouched.current = value;
    latest.current = value;
    (restored.current ? set : reset)(value);
    restored.current = true;
  };
  // The sample as it was is not worth keeping. But where something is stored already, it has to
  // take its place, or a change that was undone would be back after the next visit.
  const [stored, setStored] = useState(false);
  const draft = useDraft<Project>("editor", project === untouched.current && !stored ? null : project, restore, 3);
  const { forget } = draft;
  useEffect(() => setStored(draft.savedAt !== null), [draft.savedAt]);
  /** Opens as soon as the draft of the last visit has been read. */
  const [gate] = useState(() => {
    let open: () => void = () => undefined;
    const passed = new Promise<void>((resolve) => {
      open = resolve;
    });
    return { open, passed };
  });
  useEffect(() => {
    if (draft.ready) gate.open();
  }, [draft.ready, gate]);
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
  const putAside = useCallback((): Project | null => {
    const own = latest.current;
    if (own.origin.kind === "sample") return null;
    setEarlier(own);
    void writeKey("editor-earlier", own).catch(() => undefined);
    return own;
  }, []);
  /** Takes it out again. What is open now waits in its place. */
  const bringBack = useCallback(
    (kept: Project) => {
      const value = settled(kept);
      if (!putAside()) {
        setEarlier(null);
        void removeKey("editor-earlier").catch(() => undefined);
      }
      originals.current.clear();
      latest.current = value;
      set(value);
    },
    [putAside, set],
  );

  /* Opening */

  const accept = useCallback(
    (next: Project) => {
      putAside();
      originals.current.clear();
      latest.current = next;
      set(next);
      setPending(null);
    },
    [putAside, set],
  );
  const read = useCallback(
    async (order: Omit<Order, "language">, name: string, { asVersion = false, images = [], tell }: { asVersion?: boolean; images?: readonly File[]; tell?: (problem: string) => void } = {}): Promise<"open" | "asked" | null> => {
      const sign = working(t("Reading {name}…", { name }), 0, stopOpening);
      try {
        const opened = await openTable({ ...order, language: lang });
        if (!opened) return null;
        const now = latest.current;
        const { rows, above } = opened.sheet;
        const next = openedProject(opened, name, above?.[0].slice(0, 120) || (order.file ? titleFrom(name) : t("My catalogue")), lang, order.file ? "file" : "paste", order.file);
        // The same headings as in the table that is open: most likely its next version.
        if (asVersion || (now.origin.kind !== "sample" && !order.worksheet && likeness(now.sheet, opened.sheet) >= 0.6)) {
          setPending({ sheet: opened.sheet, name, project: next, images });
          return "asked";
        }
        accept(next);
        // What was said about the table before has no meaning any more.
        toast.dismiss();
        const notes = [...(above ? [plural(above.length, "The line above the headings became the title.", "The first line above the headings became the title. The others are left out.")] : []), ...leftOut(opened.sheet)];
        toast.success(t("Opened {name}", { name }), { id: "opened", description: notes.join(" ") || plural(rows.length, "{count} row", "{count} rows") });
        return "open";
      } catch (error) {
        const problem = error instanceof DataError ? t(error.message) : t("Could not read this data. Try a UTF-8 CSV file.");
        if (tell) tell(problem);
        else toast.error(problem, { id: "opened", description: name });
        return null;
      } finally {
        sign.end();
      }
    },
    [accept, lang, working],
  );
  const openWorksheet = (worksheet: string) => {
    const { file } = project.origin;
    if (file) void read({ file, worksheet }, file.name);
  };
  const openSample = () => {
    putAside();
    originals.current.clear();
    untouched.current = sampleProject();
    latest.current = untouched.current;
    set(untouched.current);
    void forget();
  };

  /* Pictures */

  const takePictures = useCallback(
    async (files: readonly File[], size?: PictureSize) => {
      const limit = pictureSizes[size ?? latest.current.pictureSize];
      const album: Album = {};
      const failed: string[] = [];
      let going = true;
      const sign = working(t("Making the pictures ready…"), files.length, () => {
        going = false;
      });
      for (const [at, one] of files.entries()) {
        if (!going) break;
        try {
          const key = pictureKey(pathOf(one));
          album[key] = await prepare(one, one.name, limit);
          originals.current.set(key, one);
        } catch {
          failed.push(one.name);
        }
        sign.step(at + 1);
      }
      sign.end();
      // Half of the pictures in another size would be of no use.
      if (size && !going) return;
      const count = Object.keys(album).length;
      if (failed.length) toast.error(plural(failed.length, "{count} picture could not be read.", "{count} pictures could not be read."), { description: failed.slice(0, 5).join(", ") });
      if (!count) return;
      const next = withPictures(latest.current, album);
      set({ ...next.project, ...(size ? { pictureSize: size } : {}) });
      if (size) return;
      if (next.found) toast.success(plural(count, "{count} picture taken in", "{count} pictures taken in"), { id: "pictures", description: plural(next.found, "{count} entry has one now.", "{count} entries have one now.") });
      else toast.error(t("No entry names these files."), { id: "pictures", description: t("Add a column with the file names, or name each file like its entry.") });
    },
    [set, working],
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
    const waiting = [...addresses];
    const halt = new AbortController();
    toast.dismiss();
    const sign = working(t("Fetching the pictures…"), addresses.length, () => halt.abort());
    const work = async () => {
      for (let address = waiting.shift(); address && !halt.signal.aborted; address = waiting.shift()) {
        try {
          album[address] = await fetchPicture(address, limit, halt.signal);
        } catch {
          // This site does not let other pages read its pictures. The address stays in the table.
        }
        done += 1;
        sign.step(done);
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    sign.end();
    const count = Object.keys(album).length;
    if (count) set({ ...latest.current, album: { ...latest.current.album, ...album } });
    const left = addresses.length - count;
    if (left) toast.info(plural(left, "{count} picture stays on the web.", "{count} pictures stay on the web."), halt.signal.aborted ? {} : { description: t("Their sites do not let other pages copy them. They still show for visitors who are online.") });
    else toast.success(plural(count, "{count} picture taken in", "{count} pictures taken in"), { id: "pictures" });
  };

  /* The next version */

  const compareSample = () => {
    const sheet = nextMuseum();
    setPending({ sheet, name: t("Next month’s table"), project: { ...sampleProject(sheet), settings: project.settings }, images: [] });
  };
  const compareBy = (key: number | null) => {
    if (pending) setPending({ ...pending, key });
  };
  const allow = (value: string) => {
    if (pending) setPending({ ...pending, allowed: pending.allowed?.includes(value) ? pending.allowed.filter((one) => one !== value) : [...(pending.allowed ?? []), value] });
  };
  const takeVersion = () => {
    if (!pending || !comparison) return;
    const { sheet, name, images, allowed = [] } = pending;
    const { origin } = pending.project;
    const next = withVersion(project, sheet, comparison, { ...origin, kind: project.origin.kind === "sample" ? "sample" : origin.kind, name }, lang);
    const { publish } = next.settings;
    latest.current = publish && allowed.length ? { ...next, settings: { ...next.settings, publish: { ...publish, values: [...publish.values, ...allowed], known: [...(publish.known ?? []), ...allowed] } } } : next;
    set(latest.current);
    setPending(null);
    const action = { label: t("Undo"), onClick: () => set(project) };
    // Only what is true: a column that is gone takes its settings with it.
    const lost = comparison.lostColumns.some((column) => project.settings.slots.some((slot) => slot.source === column && slot.role !== "hidden"));
    if (publish && publish.column < 0) {
      toRows();
      toast.info(t("The new version is in."), { description: t("Choose again which rows go out. Until then none does."), action });
    } else toast.success(lost ? t("The new version is in.") : t("The new version is in. Your settings stayed."), { action });
    if (images.length) void takePictures(images);
  };
  const takeAsNew = () => {
    if (!pending) return;
    accept(pending.project);
    if (pending.images.length) void takePictures(pending.images);
  };

  /* Files of any kind, however they arrived */

  const take = useCallback(
    async (files: readonly File[]) => {
      // The last visit comes first, or it would replace what is opened here.
      await gate.passed;
      const images = files.filter(isPicture);
      // A text file among pictures is their licence and not the table.
      const table = files.find((file) => isTable(file) && !(images.length && /\.txt$/i.test(file.name)));
      if (table && (await read({ file: table }, table.name, { images })) !== "open") return;
      if (images.length) await takePictures(images);
      else if (!table) toast.error(t("Choose a CSV, TSV, TXT, Excel or ODS file."), { description: files[0]?.name });
    },
    [gate, read, takePictures],
  );

  // What the home page sent along, once the draft of the last visit has been read.
  const arrived = useRef(false);
  useEffect(() => {
    if (!draft.ready || arrived.current) return;
    arrived.current = true;
    void readKey<Project>("editor-earlier")
      .then((value) => setEarlier((now) => now ?? (value?.sheet ? value : null)))
      .catch(() => undefined);
    const parcel = takeOver();
    if (parcel) {
      setStart(parcel.address);
      const own = putAside();
      if (own) toast.info(t("Your own table is put aside."), { action: { label: t("Bring it back"), onClick: () => bringBack(own) } });
      const next = sampleProject(parcel.sheet);
      if (!parcel.sheet) untouched.current = next;
      latest.current = next;
      (restored.current ? set : reset)(next);
    }
    void takeOverFile().then((given) => (given ? take([given]) : undefined));
  }, [draft.ready, bringBack, putAside, reset, set, take]);

  /* The page that comes out of it */

  const page = useMemo(() => buildPage({ sheet: project.sheet, settings: project.settings, picture: pictureOf(project), fresh: project.settings.marks === false ? [] : project.fresh }, lang, rtl(), pageLabels()), [project, lang]);
  const write = useCallback(async () => {
    const [{ finish }, { lettersFor }] = await Promise.all([import("@/portal/generate"), import("@/portal/letters")]);
    return finish(page, page.options.letters ? await lettersFor(page) : "");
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
    const sign = working(t("Writing the page…"));
    try {
      const { html } = await write();
      save(new Blob([html], { type: "text/html" }), fileName(project.settings.title, "html"));
      const { id } = page.data;
      if (project !== untouched.current && !project.settings.id) amend((now) => ({ ...now, settings: { ...now.settings, id } }));
      const waiting = undecided(project.sheet, project.settings).reduce((sum, [, rows]) => sum + rows, 0);
      if (waiting) toast.info(plural(waiting, "{count} row is not in the page: nobody has decided about its new value yet.", "{count} rows are not in the page: nobody has decided about their new values yet."), { id: "undecided", action: { label: t("Choose rows"), onClick: toRows } });
    } catch {
      toast.error(t("The page could not be written. Try again, or switch off the embedded typefaces."));
    } finally {
      sign.end();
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
    comparison,
    carried,
    dismiss: () => setPending(null),
    compareSample,
    compareBy,
    allow,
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

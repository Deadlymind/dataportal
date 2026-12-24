"use client";
// The file itself: written here from the collection above, running beside its
// own figures. Nothing in this section is an estimate.
import { Download } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { fileName, save } from "@/kit";
import type { Finished as File } from "@/portal/generate";
import { useLocale } from "@/use-locale";
import { Still } from "./still";
import type { Museum } from "./use-museum";
import "./finished.css";

/** The whole page as a file, written when the browser has a moment. */
function useFile({ built }: Museum) {
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    let active = true;
    const write = async () => {
      const [{ finish }, { lettersFor }] = await Promise.all([import("@/portal/generate"), import("@/portal/letters")]);
      const letters = await lettersFor(built).catch(() => "");
      const done = await finish(built, letters);
      if (active) setFile(done);
    };
    // Typing in the table above should stay quick: the file waits for a pause.
    const timer = setTimeout(() => void write().catch(() => undefined), 700);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [built]);
  return file;
}

/** Whether any of this can be seen at the moment. */
function useInView<Box extends HTMLElement>() {
  const box = useRef<Box>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    // While a page starts, several reports can arrive at once, and only the last one is true.
    const watcher = new IntersectionObserver((entries) => setSeen(entries[entries.length - 1].isIntersecting));
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);
  return { box, seen };
}


export function Finished({ museum }: { museum: Museum }) {
  const lang = useLocale();
  const kilobytes = (bytes: number) => Math.round(bytes / 1000).toLocaleString(lang, { numberingSystem: "latn" });
  const file = useFile(museum);
  const { sheet, columns, built } = museum;
  const secret = sheet.rows[0][columns.finder];
  const open = sheet.rows[1][columns.found];
  const [asked, setAsked] = useState<string | null>(null);
  const word = asked ?? secret;
  const times = useMemo(() => (file && word.trim() ? file.html.split(word.trim()).length - 1 : 0), [file, word]);
  const addresses = useMemo(() => file?.html.match(/(?:src|href)=["']?https?:|url\(["']?https?:/gi)?.length ?? 0, [file]);
  const { box, seen } = useInView<HTMLElement>();
  const [running, setRunning] = useState(false);
  const name = fileName(built.options.title, "html");
  const parts = [
    ["pictures", plural(built.data.pictures.length, "{count} picture", "{count} pictures")],
    ["letters", t("Typefaces")],
    ["program", t("Search, filters and layouts")],
    ["data", t("The table")],
  ] as const;

  return (
    <section className="finished" aria-labelledby="finished-title">
      <div className="finished-words">
        <h2 id="finished-title">Then it all fits in one file</h2>
        <p>Pictures, letters, search and filters are inside. Put the file on any web space, send it by mail or open it from your disk.</p>
        <p className="finished-size" data-user-content="">
          <strong>{file ? kilobytes(file.size.all) : "…"}</strong> KB
        </p>
        <div className="finished-bar" aria-hidden="true">
          {file ? parts.map(([part]) => <i key={part} data-part={part} style={{ flexGrow: file.size[part] }} />) : null}
        </div>
        <dl className="finished-parts" data-user-content="">
          {parts.map(([part, label]) => (
            <div key={part}>
              <dt>
                <i data-part={part} />
                {label}
              </dt>
              <dd>{file ? `${kilobytes(file.size[part])} KB` : "…"}</dd>
            </div>
          ))}
          <div>
            <dt>{t("Addresses it loads anything from")}</dt>
            <dd>{file ? addresses : "…"}</dd>
          </div>
        </dl>
        <div className="finished-probe">
          <label htmlFor="probe">Look for a word in the file</label>
          <input id="probe" value={word} onChange={(event) => setAsked(event.target.value)} autoComplete="off" spellCheck={false} />
          <output htmlFor="probe" data-user-content="">
            {file ? plural(times, "{count} time", "{count} times") : ""}
          </output>
          <p data-user-content="">
            {secret && word === secret && !times
              ? t("{name} handed in the first umbrella. That column is hidden, so the file has never heard of the name.", { name: secret })
              : t("The names in the column “{column}” are hidden. Try one of them, or a word that is on the cards, such as {word}.", { column: sheet.headers[columns.finder], word: open })}
          </p>
        </div>
        <button type="button" className="btn main" title={file ? undefined : t("Writing the page…")} disabled={!file} onClick={() => file && save(new Blob([file.html], { type: "text/html" }), name)}>
          <Download size={19} aria-hidden="true" />
          Download this file
        </button>
      </div>
      <figure className="finished-file" ref={box}>
        <figcaption translate="no">{name}</figcaption>
        <div className="finished-screen" data-live={(running && seen) || undefined}>
          <Still page={built} />
          {file ? <iframe title={t("The finished file, running")} srcDoc={file.html} onLoad={() => setRunning(true)} sandbox="allow-scripts allow-popups allow-modals allow-downloads" /> : null}
        </div>
      </figure>
    </section>
  );
}

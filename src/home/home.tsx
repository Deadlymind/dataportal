"use client";
import { FolderOpen } from "lucide-react";
import { useRef } from "react";
import { handOverFile } from "@/handover";
import { t } from "@/i18n";
import { toast, useIntake } from "@/kit";
import { tableFiles } from "@/portal/open.shared";
import { Desk } from "./desk";
import { Finished } from "./finished";
import { Rack } from "./rack";
import { useMuseum } from "./use-museum";
import { Wall } from "./wall";
import "./home.css";

export function Home() {
  const museum = useMuseum();
  const card = useRef<HTMLElement>(null);
  const intake = useIntake({
    accept: tableFiles,
    dropText: t("Drop to open the table"),
    onFiles: ([file]) => {
      handOverFile(file).then(
        () => {
          location.href = "/editor/";
        },
        () => toast.error(t("This browser keeps no files between pages. Open the editor and choose the file there.")),
      );
    },
  });
  /** Pull a card: it lies on the desk, turned over. */
  const pull = (row: number) => {
    museum.choose(row);
    requestAnimationFrame(() => {
      card.current?.focus({ preventScroll: true });
      card.current?.closest("section")?.scrollIntoView({ block: "start" });
    });
  };
  const open = (
    <button type="button" className="btn main" onClick={intake.pick}>
      <FolderOpen size={20} aria-hidden="true" />
      Open a spreadsheet
    </button>
  );

  return (
    <>
      {intake.field}
      <section className="opening">
        <h1>Pull a catalogue out of your spreadsheet</h1>
        <div>
          <p>Open a CSV or Excel file, say what each column is and save one HTML page that anyone can search, filter and print. Nothing is uploaded.</p>
          <div className="opening-do">{open}</div>
        </div>
      </section>
      <section id="wall" aria-label="Sample catalogue">
        <Wall museum={museum} onOpen={pull} />
      </section>
      <Desk museum={museum} card={card} />
      <Finished museum={museum} />
      <Rack museum={museum} onOpen={pull} />
      <section className="closing">
        <div>
          <h2>Now your own table</h2>
          <p>CSV, TSV, Excel and ODS files up to 8 MB, or cells pasted from anywhere. The first row holds the headings.</p>
          <div className="closing-do">
            {open}
            <a className="btn" href="/editor/">
              Start with the umbrellas
            </a>
          </div>
        </div>
        <button type="button" className="waiting" onClick={intake.pick}>
          <span className="waiting-card">
            <span>Put your table in here</span>
          </span>
          <span className="waiting-front">
            <span className="holder">
              <span className="holder-name">Reserved</span>
              <span className="pull" />
            </span>
          </span>
        </button>
      </section>
    </>
  );
}

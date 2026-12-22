"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import type { Bench } from "./use-project";
import "./dialogs.css";

const example = "Name\tKind\tYear\nMoss House\tShed\t1931\nTall Anna\tLighthouse\t1904";

/** Cells copied from any spreadsheet, or lines of CSV typed by hand. */
export function PasteDialog({ bench, open, onClose, back }: { bench: Bench; open: boolean; onClose: () => void; back: RefObject<HTMLElement | null> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [separator, setSeparator] = useState("");
  /** Stands beside the button. A message at the bottom of the window would lie on it. */
  const [problem, setProblem] = useState("");
  useEffect(() => {
    if (open && !dialog.current?.open) {
      setProblem("");
      toast.dismiss();
      dialog.current?.showModal();
    }
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  const use = async () => {
    setProblem("");
    if (!(await bench.read({ text, separator }, t("Pasted data"), { tell: setProblem }))) return;
    setText("");
    onClose();
  };
  const lines = text.split(/\r?\n/).filter((line) => line.trim()).length;
  return (
    <dialog
      ref={dialog}
      className="card-dialog"
      aria-labelledby="paste-title"
      onClose={() => {
        onClose();
        back.current?.focus();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void use();
        }}
      >
        <h2 id="paste-title">{t("Paste a table")}</h2>
        <p>{t("Put headings in the first row. Paste up to 2 million characters.")}</p>
        <textarea
          aria-labelledby="paste-title"
          aria-describedby={problem ? "paste-problem" : undefined}
          aria-invalid={problem ? true : undefined}
          value={text}
          placeholder={example}
          rows={12}
          spellCheck={false}
          wrap="off"
          dir="ltr"
          onChange={(event) => {
            setText(event.target.value);
            setProblem("");
          }}
        />
        <div className="field">
          <label htmlFor="separator">{t("Separator")}</label>
          <select
            id="separator"
            value={separator}
            onChange={(event) => {
              setSeparator(event.target.value);
              setProblem("");
            }}
          >
            <option value="">{t("Auto-detect")}</option>
            <option value=",">{t("Comma")}</option>
            <option value=";">{t("Semicolon")}</option>
            <option value={"\t"}>{t("Tab")}</option>
            <option value="|">{t("Pipe")}</option>
          </select>
        </div>
        <div className="dialog-foot">
          {problem ? (
            <p id="paste-problem" className="warn" role="alert">
              {problem}
            </p>
          ) : (
            <p className="quiet">{lines > 1 ? plural(lines, "{count} line", "{count} lines") : t("Include a header row and at least one row of data.")}</p>
          )}
          <button type="button" className="btn" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="submit" className="btn main" disabled={lines < 2}>
            {t("Use table")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

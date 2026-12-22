"use client";
// What this browser holds of your work, and the button that takes it away.
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Project } from "@/editor/project";
import { plural, t } from "@/i18n";
import { readKey, removeKey } from "@/kit";
import { useLocale } from "@/use-locale";

type Stored = { at?: number; value?: { project?: Project } } | undefined;
const keys = ["editor", "editor-earlier", "handover-file"];

export function KeptHere() {
  const lang = useLocale();
  const [found, setFound] = useState<{ name: string; rows: number; at: number } | "nothing" | "gone" | "refused" | null>(null);
  useEffect(() => {
    let active = true;
    readKey<Stored>("editor").then(
      (stored) => {
        if (!active) return;
        const project = stored?.value?.project;
        setFound(project ? { name: project.settings.title || project.origin.name, rows: project.sheet.rows.length, at: stored?.at ?? 0 } : "nothing");
      },
      () => active && setFound("refused"),
    );
    return () => {
      active = false;
    };
  }, []);
  const clear = async () => {
    await Promise.all(keys.map((key) => removeKey(key).catch(() => undefined)));
    setFound("gone");
  };
  const saved = typeof found === "object" && found ? found : null;
  return (
    <div className="kept-here" data-user-content="">
      <p role="status">
        {found === null
          ? t("Looking for saved work…")
          : found === "nothing"
            ? t("There is no saved work in this browser.")
            : found === "gone"
              ? t("Cleared. The editor starts with the sample again.")
              : found === "refused"
                ? t("This browser keeps no drafts.")
                : t("Saved in this browser")}
      </p>
      {saved ? (
        <>
          <strong>{saved.name}</strong>
          <p>
            {plural(saved.rows, "{count} row", "{count} rows")}, {new Date(saved.at).toLocaleString(lang, { dateStyle: "long", timeStyle: "short" })}
          </p>
        </>
      ) : null}
      <button type="button" className="btn" disabled={!saved} onClick={() => void clear()}>
        <Trash2 size={18} aria-hidden="true" />
        {t("Clear saved work")}
      </button>
    </div>
  );
}

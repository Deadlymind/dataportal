"use client";
// What this browser holds of your work, and the button that takes it away.
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Project } from "@/editor/project";
import { plural, t } from "@/i18n";
import { asideOf, readKey, removeKeys } from "@/kit";
import { useLocale } from "@/use-locale";

type Stored = { at?: number; value?: Project } | undefined;
type Saved = { name: string; rows: number; at?: number };
/** What is open, the same from another tab, the table that was open before, and a file on its way to the editor. */
const keys = ["editor", asideOf("editor"), "editor-earlier", "handover-file"];

async function look(): Promise<Saved[]> {
  const [now, other, before] = await Promise.all([readKey<Stored>(keys[0]), readKey<Stored>(keys[1]), readKey<Project>(keys[2])]);
  const line = (project: Project | undefined, at?: number): Saved[] => (project?.sheet ? [{ name: project.settings.title || project.origin.name, rows: project.sheet.rows.length, at }] : []);
  return [...line(now?.value, now?.at), ...line(other?.value, other?.at), ...line(before)];
}

export function KeptHere() {
  const lang = useLocale();
  const [found, setFound] = useState<Saved[] | "nothing" | "gone" | "refused" | null>(null);
  useEffect(() => {
    let active = true;
    look().then(
      (saved) => active && setFound(saved.length ? saved : "nothing"),
      () => active && setFound("refused"),
    );
    return () => {
      active = false;
    };
  }, []);
  const clear = async () => {
    await removeKeys(keys).catch(() => undefined);
    // What could not be removed stays on the list.
    const left = await look().catch(() => []);
    setFound(left.length ? left : "gone");
  };
  const saved = typeof found === "object" ? found : null;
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
        <ul>
          {saved.map(({ name, rows, at }, place) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the list never changes its order
            <li key={place}>
              <strong>{name}</strong>
              <p>
                {plural(rows, "{count} row", "{count} rows")}
                {at ? `, ${new Date(at).toLocaleString(lang, { dateStyle: "long", timeStyle: "short" })}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        className="btn"
        aria-disabled={!saved}
        onClick={() => {
          if (saved) void clear();
        }}
      >
        <Trash2 size={18} aria-hidden="true" />
        {t("Clear saved work")}
      </button>
    </div>
  );
}

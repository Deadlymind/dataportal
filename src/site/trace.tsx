"use client";
// One row of the sample table and the card it becomes. Choosing a job shows
// where the column goes.
import { useState } from "react";
import { t } from "@/i18n";
import type { Role } from "@/portal/types";
import { at, museum, pictureFor, rowNamed } from "@/sample/museum";
import { useLocale } from "@/use-locale";

const jobs: { role: Role; name: string; does: string }[] = [
  { role: "title", name: "Title", does: "The name of the entry. It heads the card, leads to its own page and is the first thing the search looks at." },
  { role: "picture", name: "Picture", does: "A file name or an address. The picture goes onto the card and large onto the page of the entry." },
  { role: "category", name: "Categories", does: "Words that repeat. Visitors tick one or several of them and see how many entries each one has." },
  { role: "range", name: "Numbers and dates", does: "Anything that can be more or less, earlier or later. Visitors set from and to, and sort by it." },
  { role: "text", name: "Text", does: "Everything else that should be read. It is searched too, but there is no filter for it." },
  { role: "hidden", name: "Hidden", does: "Not on the page and not in the file. Addresses, phone numbers and prices you paid belong here." },
];
const roleOf: Role[] = ["title", "category", "category", "range", "range", "category", "category", "text", "picture", "hidden"];

export function Trace() {
  useLocale();
  const [role, setRole] = useState<Role>("category");
  const { headers, rows } = museum();
  const row = rows[rowNamed("Professor Duck")];
  const on = (column: number) => (roleOf[column] === role ? true : undefined);
  const fields = [at.found, at.year, at.length, at.state, at.colour];
  return (
    <figure className="trace" data-user-content="">
      <fieldset className="trace-roles" aria-label={t("What the column is")}>
        {jobs.map((job) => (
          <button key={job.role} type="button" aria-pressed={role === job.role} onClick={() => setRole(job.role)}>
            {t(job.name)}
          </button>
        ))}
      </fieldset>
      <div className="trace-body">
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the row scrolls sideways, also by keyboard */}
        <section className="trace-row" tabIndex={0} aria-label={t("One row of the table")}>
          <table>
            <thead>
              <tr>
                {headers.map((heading, column) => (
                  <th key={heading} scope="col" data-on={on(column)}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {row.map((cell, column) => (
                  <td key={headers[column]} data-on={on(column)} data-note={column === at.note || undefined}>
                    {cell}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>
        <div className="trace-out">
          <div className="trace-card">
            <p className="trace-tab" data-on={on(at.type)}>
              {row[at.type]}
            </p>
            <div>
              <h3 data-on={on(at.name)}>{row[at.name]}</h3>
              <dl>
                {fields.map((column) => (
                  <div key={column} data-on={on(column)}>
                    <dt>{headers[column]}</dt>
                    <dd>{row[column]}</dd>
                  </div>
                ))}
              </dl>
              <p data-on={on(at.note)}>{row[at.note]}</p>
            </div>
            <img src={pictureFor(row[at.picture])} alt={row[at.name]} width={240} height={240} data-on={on(at.picture)} />
          </div>
          <p aria-live="polite">{t(jobs.find((job) => job.role === role)?.does ?? "")}</p>
        </div>
      </div>
    </figure>
  );
}

import { KeyNames } from "@/site/key-names";
import { pageMetadata } from "@/site/product";
import { Trace } from "@/site/trace";
import "@/site/pages.css";

export const metadata = pageMetadata("/guide/", "How it works");

const keys: { keys: string[]; does: string }[] = [
  { keys: ["mod+o"], does: "Open a spreadsheet" },
  { keys: ["mod+s"], does: "Download page" },
  { keys: ["mod+z"], does: "Undo" },
  { keys: ["mod+shift+z"], does: "Redo" },
  { keys: ["mod+e"], does: "Page or table" },
  { keys: ["/"], does: "Search the page" },
  { keys: ["up", "down"], does: "Move a column, on its handle" },
  { keys: ["?"], does: "All keys" },
];

export default function Guide() {
  return (
    <article className="read">
      <h1>One row, one card</h1>
      <Trace />
      <section className="chapter">
        <h2>Get the table ready</h2>
        <div>
          <p>Use a header row with a short name for each column.</p>
          <ul className="points">
            <li>Every row below it becomes one entry. Empty rows are skipped, and rows and columns that are hidden in a workbook stay out.</li>
            <li>A title above the header row is welcome. It becomes the title of the page.</li>
            <li>CSV, TSV, Excel and ODS files work, up to 8 MB, with up to 10,000 rows, 80 columns and 300,000 cells.</li>
            <li>A cell can hold several values, such as “red, white”. Say so in the options of the column.</li>
            <li>For pictures, write the file name or the web address into a column.</li>
          </ul>
        </div>
      </section>
      <section className="chapter">
        <h2>Put each column to work</h2>
        <div>
          <p>The editor looks at your columns and makes a first suggestion. Drag a column behind another guide card, or pick its job from the list in its options.</p>
          <p>Columns that look private start out hidden, such as mail addresses, phone numbers and purchase prices. Check the others yourself: only you know what is private.</p>
        </div>
      </section>
      <section className="chapter">
        <h2>Add the pictures</h2>
        <div>
          <p>Drop a folder onto the editor. Pictures are matched by their file name, or by the name of the entry, and made smaller before they go into the file.</p>
          <p>Pictures with a web address stay where they are until you fetch them. Some sites do not allow that. Their pictures then need a connection.</p>
        </div>
      </section>
      <section className="chapter">
        <h2>Publish it</h2>
        <div>
          <p>Download page gives you one HTML file with everything in it. It needs no server and no database.</p>
          <ul className="points">
            <li>Put it on any web space, or send it by mail.</li>
            <li>Open it from a disk or a USB stick. It works without a connection.</li>
            <li>Once the page is on the web, every search has an address. Copy it from the address bar and others see the same entries.</li>
          </ul>
        </div>
      </section>
      <section className="chapter">
        <h2>Bring in the next version</h2>
        <div>
          <p>Open the newer table over the old one. You see what is new, changed and gone, and your settings stay, also when a column has another heading now. New columns are hidden until you use them.</p>
          <p>If a column decides which rows go out, a value that it never had before counts as undecided. Rows with that value stay out until you tick it.</p>
        </div>
      </section>
      <section className="chapter">
        <h2>Keys</h2>
        <div>
          <dl className="keys">
            {keys.map(({ keys: list, does }) => (
              <div key={does}>
                <dt>{does}</dt>
                <dd>
                  {list.map((combination) => (
                    <KeyNames key={combination} combination={combination} />
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          <a className="btn main" href="/editor/">
            Open editor
          </a>
        </div>
      </section>
    </article>
  );
}

![The home page: a steel cabinet with a drawer for every kind of umbrella. The search for yellow has opened six of them.](.github/screenshot.jpg)

# DataPortal

A spreadsheet goes in, a catalogue comes out: one HTML file that anyone can search, filter, leaf through and print. It needs no server, and nothing is uploaded.

[Open DataPortal](https://dataportal.deadlymind.com), or see [more free tools](https://deadlymind.com/en/loadout).

## The page you get

- A search over every field, and filters that belong to the data: tick several values in several columns, or set a range of numbers, years and dates. Each value shows how many entries it has at the moment.
- Four layouts: cards, a table, a gallery and a timeline.
- A page of its own for every entry, with the previous and next one of the same search.
- The view is kept in the address, so a search can be sent to somebody else.
- A shortlist for visitors that survives a reload, prints, and copies as text or, on the web, as a link.
- Printing puts what was found on paper, up to 1,000 entries, black on white and without buttons.
- Three looks, your own two colours, light and dark, right to left where the language asks for it.
- Pictures, typefaces, data and program are all in the one file. A rule in the page itself forbids it to load anything else.

## The editor

- Opens CSV, TSV, Excel and ODS files with their worksheets, or cells pasted from anywhere.
- Finds the headings below the title of a report, reads numbers, units, dates and lists the way people write them, and suggests what each column should do. Where a number can be meant in two ways, it asks. Drag a column behind another guide card to change its job. Columns that look private start out hidden, and hidden columns are left out of the file, as are rows and columns that are hidden in a workbook.
- Takes pictures from a folder, from file names in the table, by the name of the entry, or from the web, makes them smaller first and leaves out the notes a camera writes into them.
- Shows the finished page live, in three widths, and the table behind it with cells to edit.
- Compares the next version of a table with the open one: new, changed, gone. Settings stay, also for columns with a new heading, and no row goes out that you have not decided about.
- Undo and redo for everything, keyboard shortcuts, and a draft that is there again next time.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/dataportal/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

An address with a search in it opens the new design for everybody. The classic design keeps no work, so there is nothing to take over from it. Finished pages belong to neither: they carry their own program and never ask for this site.

## Privacy

Files are read, changed and written in the browser. There is no account, no analytics and no upload. A cookie remembers which of the two designs of this site you chose, and nothing else. The draft stays in the storage of the browser and can be cleared on the privacy page. One exception is yours to decide: pictures that you leave at their web address are loaded from there.

## How it is built

A static Next.js site with strict TypeScript and plain CSS.

| Folder | What is in it |
|---|---|
| `src/portal` | The engine: reading tables, guessing columns, the core, the views and the program of the finished page. The same functions run on the home page, in the editor and in the exported file, which carries their source text. |
| `src/editor` | The workspace |
| `src/home` | The home page |
| `src/sample` | The Museum of Lost Umbrellas: sixty entries, drawn by a small program |
| `src/kit` | What this app shares with the other tools |

## Development

Node.js 26 and npm 12.

```sh
npm ci
npm run dev        # http://localhost:3000
npm run check      # lint, types, unit tests and the static build in out/
npm run e2e        # browser tests against out/, with Playwright and Chrome
```

A push to `main` builds both designs, tries them in a browser and publishes them.

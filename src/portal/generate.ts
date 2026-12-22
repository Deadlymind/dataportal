// Writes the finished page: one file with its data, its style, its letters and
// its program. The program is the source text of the very functions that the
// home page and the editor run.
import { forFile } from "./build";
import { createPortal } from "./core";
import { mountPortal, startPortal } from "./mount";
import { colours, sheetFor } from "./style";
import type { PortalPage } from "./types";
import { createViews } from "./views";

const safe = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
/** The program must not contain what would end its own element. */
const sourceOf = (work: (...args: never[]) => unknown) => `(${work.toString()})`.replace(/<(?=\/script|!--)/gi, "\\x3c");
export const program = (): string =>
  `(()=>{const make={createPortal:${sourceOf(createPortal)},createViews:${sourceOf(createViews)},mountPortal:${sourceOf(mountPortal)}};${sourceOf(startPortal)}(make,JSON.parse(document.getElementById("data").textContent))})()`;

const bytes = (text: string) => new TextEncoder().encode(text).length;
export type Finished = {
  html: string;
  /** How much of it is what, in bytes. */
  size: { all: number; data: number; pictures: number; letters: number; program: number };
};

async function fingerprint(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return `'sha256-${btoa(String.fromCharCode(...digest))}'`;
}

/** The mark in the tab of the browser: a drawer in the colours of the page. */
const mark = (accent: string, tab: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="${tab}" d="M8 3h9v8H8z"/><path fill="${accent}" d="M2 9h28v20H2z"/><path fill="#fff" d="M10 14h12v5H10zM12 22h8v3h-8z"/></svg>`)}`;

export async function finish(page: PortalPage, letters = ""): Promise<Finished> {
  const { data, labels, options } = forFile(page);
  // The first view stands in the file as it is, for readers without JavaScript. The pictures are not written twice.
  const portal = createPortal({ ...data, pictures: [] });
  const first = createViews(portal, labels, options, 1).page({ query: portal.blank(), kept: [], open: false, more: [] });
  const code = program();
  const json = JSON.stringify({ data, labels, options }).replaceAll("<", "\\u003c");
  const away = data.rows.some((row) => /^http/i.test(row[portal.picture] ?? ""));
  // The page itself forbids what it promises not to do. Only pictures that stay on the web are let through.
  const policy = `default-src 'none';script-src ${await fingerprint(code)};style-src 'unsafe-inline';font-src data:;img-src data:${away ? " https: http:" : ""};base-uri 'none';form-action 'none'`;
  const scheme = { auto: "light dark", light: "light", dark: "dark" }[options.scheme];
  const style = `:root{color-scheme:${scheme}}body{margin:0}@media screen{#portal{min-height:100vh}}${colours(options, data.lang)}${sheetFor(options.look)}`;
  const html = `<!doctype html>
<html lang="${data.lang}" dir="${data.rtl ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${safe(policy)}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safe(options.title)}</title>
${options.summary ? `<meta name="description" content="${safe(options.summary)}">\n` : ""}<meta name="generator" content="DataPortal">
<link rel="icon" href="${mark(options.accent, options.tab)}">
<style>${letters}${style}</style>
</head>
<body>
<noscript><p style="margin:0;padding:12px 16px;font:16px/1.5 system-ui">${safe(labels.script)}</p></noscript>
<div id="portal" class="dp" lang="${data.lang}" dir="${data.rtl ? "rtl" : "ltr"}" data-look="${options.look}" data-scheme="${options.scheme}">${first}</div>
<script type="application/json" id="data">${json}</script>
<script>${code}</script>
</body>
</html>
`;
  const size = { all: bytes(html), pictures: data.pictures.reduce((sum, picture) => sum + bytes(picture), 0), letters: bytes(letters), program: bytes(code) + bytes(style) };
  return { html, size: { ...size, data: size.all - size.pictures - size.letters - size.program } };
}

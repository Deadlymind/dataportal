import { locale, plural, rtl, t } from "../i18n";
import { html, payload } from "./files";

export class DataError extends Error {}

export type Sheet = {
  headers: string[];
  rows: string[][];
  generatedHeaders?: number[];
};
export type Settings = {
  title: string;
  summary: string;
  accent: string;
  primary: number;
  category: number;
  visible: number[];
  mode: "cards" | "table";
  pageSize: number;
  publish?: { column: number; value: string };
};
export const sample: Sheet = {
  headers: ["Place", "Category", "Neighbourhood", "Best for", "Opens"],
  rows: [
    ["Casa Arco", "Coffee", "Old town", "Cardamom coffee", "08:00"],
    ["Moss House", "Gallery", "Riverside", "Local ceramics", "10:00"],
    ["After Hours", "Music", "North end", "Vinyl sessions", "18:00"],
    ["Driftwood", "Coffee", "Riverside", "Fresh pastries", "08:30"],
    ["Pine & Ink", "Books", "Old town", "Art books", "09:30"],
    ["Mellow Room", "Music", "Old town", "Live jazz", "17:00"],
    ["The Atrium", "Gallery", "North end", "Photography", "10:30"],
    ["Second Story", "Books", "Riverside", "Independent press", "09:00"],
    ["Ruby Street", "Coffee", "North end", "Pour-over", "07:30"],
    ["East Wing", "Gallery", "Old town", "Large installations", "10:00"],
    ["Folio", "Books", "North end", "Poetry readings", "11:00"],
    ["Low Tide", "Music", "Riverside", "Acoustic sets", "19:00"],
  ],
};
export function convert(lines: unknown[][]): Sheet {
  const data = lines
    .map((r) => r.map((c) => String(c ?? "").trim()))
    .filter((r) => r.some(Boolean));
  if (data.length < 2)
    throw new DataError("Include a header row and at least one row of data.");
  let width = data.reduce((v, row) => Math.max(v, row.length), 0);
  if (data.length > 10001 || width > 80 || width * data.length > 300000)
    throw new DataError(
      "Limit a worksheet to 10,000 rows, 80 columns and 300,000 cells.",
    );
  while (width > 1 && data.every((row) => !row[width - 1])) width--;
  const seen = new Set<string>();
  const generatedHeaders: number[] = [];
  const headers = Array.from({ length: width }, (_, i) => {
    if (!data[0][i]) generatedHeaders.push(i);
    const base = data[0][i] || "Column " + (i + 1);
    let name = base,
      n = 2;
    while (seen.has(name.toLowerCase())) name = base + " (" + n++ + ")";
    seen.add(name.toLowerCase());
    return name;
  });
  return {
    headers,
    ...(generatedHeaders.length ? { generatedHeaders } : {}),
    rows: data.slice(1).map((row) => headers.map((_, k) => row[k] ?? "")),
  };
}

// Only generated headings and the built-in example belong to the interface.
// Keep original values as stable filter keys, even when they match UI text.
export function displayHeaders(sheet: Sheet) {
  if (sheet === sample) return sheet.headers.map((name) => t(name));
  const generated = sheet.generatedHeaders;
  if (!generated || locale() === "en") return sheet.headers;
  const headers = [...sheet.headers];
  const used = new Set(
    headers.filter((_, i) => !generated.includes(i)).map((h) => h.toLowerCase()),
  );
  for (const i of generated) {
    const base = t("Column {number}", { number: i + 1 });
    let name = base, suffix = 2;
    while (used.has(name.toLowerCase())) name = base + " (" + suffix++ + ")";
    headers[i] = name;
    used.add(name.toLowerCase());
  }
  return headers;
}

export function displayCell(sheet: Sheet, column: number, value: string) {
  return sheet === sample && column !== 4 ? t(value) : value;
}

export function defaults(sheet: Sheet, title = sheet === sample ? t("City guide") : t("Directory")): Settings {
  return {
    title,
    summary:
      sheet === sample
        ? t("Independent places to explore this weekend.")
        : t("Browse and search this collection."),
    accent: "#185e54",
    primary: 0,
    category: sheet.headers.length > 1 ? 1 : -1,
    visible: sheet.headers.map((_, i) => i),
    mode: "cards",
    pageSize: 12,
  };
}
export function publishedRows(s: Sheet, c: Settings) {
  const rule = c.publish;
  return s.rows.filter(row =>
    (!rule || row[rule.column] === rule.value) && c.visible.some(i => row[i]),
  );
}
export function project(s: Sheet, c: Settings) {
  const headers = displayHeaders(s);
  return {
    headers: c.visible.map((i) => headers[i]),
    rows: publishedRows(s, c).map((row) =>
      c.visible.map((i) => displayCell(s, i, row[i])),
    ),
    primary: c.visible.indexOf(c.primary),
    category: c.visible.indexOf(c.category),
  };
}
// The sandboxed preview cannot be read from the editor. Exchange only its
// transient controls over a private port, never in the downloaded directory.
// A row index identifies the same category after sample values are translated.
const previewSession = `
 let previewPort;
 window.addEventListener('message', event => {
   if (event.source !== parent || event.data !== 'dataportal-preview' || !event.ports[0]) return;
   previewPort?.close();
   previewPort = event.ports[0];
   previewPort.onmessage = ({data}) => {
     if (!data) return;
     term.value = data.term;
     filter.value = rows[data.row]?.[category] || '';
     order.value = data.order;
     mode = data.mode;
     page = data.page;
     render();
   };
 });
 function savePreview() {
   if (!previewPort) return;
   const row = filter.value ? rows.findIndex(r => r[category] === filter.value) : -1;
   previewPort.postMessage({term:term.value, row, order:order.value, mode, page});
 }
`;

export function generate(s: Sheet, c: Settings, preview = false) {
  if (
    !/^#[a-f0-9]{6}$/i.test(c.accent) ||
    !c.visible.includes(c.primary) ||
    ![6, 12, 24, 48].includes(c.pageSize) ||
    !["table", "cards"].includes(c.mode)
  )
    throw new DataError("Check the title column and colour.");
  const title = html(c.title.trim() || t("Directory"));
  const data = project(s, c);
  const dir = rtl() ? "rtl" : "ltr";
  const labels = {
    all: data.category === -1 ? "" : t("All · {column}", { column: data.headers[data.category] }),
    untitled: t("Untitled"),
    // The total is fixed in the exported page. Only the search result changes.
    count: plural(data.rows.length, "{shown} of {count} record", "{shown} of {count} records", { shown: "{shown}" }),
  };
  return `<!doctype html><html lang="${html(locale())}" dir="${dir}"><head><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width,initial-scale=1">
 <style>
 *{box-sizing:border-box}body{margin:0;background:#f6f7f4;color:#192323;font:14px/1.45 system-ui;--accent:${c.accent};overflow-wrap:anywhere}
 main{width:min(1140px,93%);margin:auto;padding:clamp(16px,3.5vw,48px) 0}
 header{background:#173734;background:color-mix(in srgb,var(--accent) 36%,#102021);border-radius:17px;position:relative;overflow:hidden;isolation:isolate;padding:clamp(18px,4vw,42px);color:white}
 header:after,header:before{content:'';position:absolute;right:2%;top:-62%;width:28%;aspect-ratio:1;border:30px solid #ffffff15;border-radius:50%;z-index:-1}
 header:before{right:-6%;top:18%;border:40px solid #ffffff14}
 h1{font:500 clamp(30px,5vw,60px)/1.06 Georgia,serif;letter-spacing:-.045em;margin:0 0 6px}
 header p{font-size:16px;margin:0;max-width:72ch}
 form,nav,footer{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin:18px 0}
 input,button,select{font:inherit;padding:10px 12px;border:1px solid #d6ddd8;border-radius:10px;background:white;color:#192323;max-width:100%;cursor:pointer}
 input{cursor:text;flex:1 1 230px;min-width:0}select{flex:1 1 15em;min-width:0;max-width:min(290px,100%)}
 button:hover,button[aria-pressed=true]{background:#192323;color:white}button:disabled{opacity:.45;cursor:default}
 #count{margin-inline-end:auto;font-weight:600}
 .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(224px,100%),1fr));gap:14px}
 article{background:#fff;border:1px solid #dfe4e0;border-radius:14px;padding:18px;box-shadow:0 2px 5px #15282006}
 section{display:flex;align-items:center;justify-content:space-between;gap:12px}
 section b{padding:5px 11px;border-radius:40px;background:#eff1ee;font-size:12px}
 i{display:grid;place-items:center;min-width:46px;width:46px;height:46px;border-radius:50% 50% 50% 15%;font:24px Georgia,serif;color:#17302b;background:#ddedbd}
 h2{font-size:21px;line-height:1.17;letter-spacing:-.04em;margin:18px 0}
 dl{margin:0}dt{font-weight:550;color:#626d69;font-size:12px}dd{margin:0;font-size:14px}dl div{border-top:1px solid #e8eae7;padding:8px 0;display:flex;gap:6px 10px;flex-wrap:wrap;justify-content:space-between}
 .table{overflow:auto}table{width:100%;border-collapse:collapse;text-align:start;background:white}
 th,td{text-align:start}
 th,td,dt,dd,h2,section b,option{unicode-bidi:plaintext}
 :is(:lang(ar),:lang(ur),:lang(bn),:lang(hi)) :is(h1,h2){letter-spacing:normal;line-height:1.4}
 th,td{padding:12px 15px;min-width:115px;border-bottom:1px solid #e5e9e6}th{background:#e8ede9}
 footer{justify-content:center}#empty{padding:70px 8px;text-align:center}
 dd,td,header p{white-space:pre-wrap}th,td{max-width:36ch}
 @media(max-width:500px){input,select{font-size:16px;max-width:100%}input,#filter{flex-basis:100%}#order{flex-basis:14em}button{min-height:44px}button[type=reset]{flex:1 0 auto}}
 </style></head><body><main>
 <header><h1 dir="auto">${title}</h1><p dir="auto">${html(c.summary)}</p></header>
 <form><input type="search" id="term" dir="auto" aria-label="${html(t("Search all fields"))}" placeholder="${html(t("Search the collection…"))}"><select id="filter" aria-label="${html(t("Filter"))}"></select><select id="order" aria-label="${html(t("Sort by"))}"><option value="">${html(t("Original order"))}</option></select><button type="reset">${html(t("Clear"))}</button></form>
 <nav><span aria-live="polite" id="count"></span><button id="cards">${html(t("Cards"))}</button><button id="table">${html(t("Table"))}</button></nav>
 <div id="results"></div><p id="empty" hidden>${html(t("No matches. Try another search or clear the filters."))}</p>
 <footer><button id="prev">${rtl() ? "→" : "←"} ${html(t("Previous"))}</button><span id="page" dir="ltr"></span><button id="next">${html(t("Next"))} ${rtl() ? "←" : "→"}</button></footer>
 </main><script>
 const {headers,rows,primary,category}=${payload(data)},id=s=>document.getElementById(s),filter=id('filter'),term=id('term'),order=id('order'),results=id('results');
 const labels=${payload(labels)},lang=document.documentElement.lang;
 const size=${c.pageSize};
 let mode='${c.mode}',page=0;
 ${preview ? previewSession : ""}
 const compare=new Intl.Collator(lang,{numeric:true,sensitivity:'base'}).compare;
 function el(node,text=''){const e=document.createElement(node);e.textContent=text;return e}
 if(category===-1)filter.hidden=true;else{
 filter.add(new Option(labels.all,''));
 const values=Array.from(new Set(rows.map(r=>r[category]).filter(Boolean))).sort(compare);
 for(const v of values)filter.add(new Option(v,v))
 }
 headers.forEach((name,i)=>{order.add(new Option(name+' ↑',String(i+1)));order.add(new Option(name+' ↓',String(-(i+1))))});
 function render(){
 const words=term.value.trim().toLocaleLowerCase(lang).split(/\\s+/),sort=Number(order.value),index=Math.abs(sort)-1;
 const found=rows.filter(row=>{
 if(filter.value&&row[category]!==filter.value)return false;
 if(!words[0])return true;
 const string=row.join(' ').toLocaleLowerCase(lang);return words.every(word=>string.includes(word))
 });
 if(sort)found.sort((a,b)=>Math.sign(sort)*compare(a[index],b[index]));
 id('count').textContent=labels.count.replace('{shown}',String(found.length));id('empty').hidden=found.length>0;
 const total=Math.max(1,Math.ceil(found.length/size));page=Math.min(page,total-1);
 ${preview ? "savePreview();" : ""}
 id('page').textContent=(page+1)+' / '+total;id('prev').disabled=page===0;id('next').disabled=page+1===total;
 results.className=mode;results.replaceChildren();id('cards').setAttribute('aria-pressed',String(mode==='cards'));id('table').setAttribute('aria-pressed',String(mode==='table'));
 const visible=found.slice(page*size,page*size+size);
 if(mode==='cards'){
 for(const row of visible){
 const article=el('article'),top=el('section'),heading=row[primary]||labels.untitled,icon=el('i',String.fromCodePoint(heading.codePointAt(0)).toLocaleUpperCase(lang));
 icon.style.background=['#eedbd2','#d5e6ee','#dfedbc','#f6deb0','#e5daf4'][heading.codePointAt(0)%5];icon.setAttribute('aria-hidden','true');
 top.append(icon);if(category!==-1&&row[category])top.append(el('b',row[category]));
 article.append(top,el('h2',heading));const details=el('dl');
 row.forEach((value,i)=>{if(i===primary||i===category||!value)return;const line=el('div');line.append(el('dt',headers[i]),el('dd',value));details.append(line)});
 article.append(details);results.append(article)
 }
 }else{
 const table=el('table'),head=el('thead'),h=el('tr');headers.forEach(t=>h.append(el('th',t)));head.append(h);table.append(head);
 const body=el('tbody');visible.forEach(row=>{const tr=el('tr');row.forEach(value=>tr.append(el('td',value)));body.append(tr)});table.append(body);results.append(table)
 }
 }
 function first(){page=0;render()}
 const form=document.querySelector('form');form.onsubmit=e=>e.preventDefault();form.onreset=()=>setTimeout(first,0);term.oninput=filter.onchange=order.onchange=first;
 id('cards').onclick=()=>{mode='cards';render()};id('table').onclick=()=>{mode='table';render()};
 id('prev').onclick=()=>{page--;render();window.scrollTo(0,0)};id('next').onclick=()=>{page++;render();window.scrollTo(0,0)};render();
 </script></body></html>`;
}

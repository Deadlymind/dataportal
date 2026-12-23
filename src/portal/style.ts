// How the finished page looks. Sizes follow the width of the page itself
// (container queries), so the preview in the editor is true to every device.
import { inkOn, mix, readable } from "./colour";
import { stacks } from "./faces";
import type { Look, PageOptions } from "./types";

type Ground = { ground: string; card: string; ink: string; muted: string; line: string };
const grounds: Record<Look, { light: Ground; dark: Ground }> = {
  index: {
    light: { ground: "#dfe4e1", card: "#fbfcfa", ink: "#0f3133", muted: "#4a6261", line: "#c2ccc8" },
    dark: { ground: "#0b2527", card: "#17474a", ink: "#ecf3f0", muted: "#b0c9c5", line: "#2f6568" },
  },
  exhibition: {
    light: { ground: "#fcfcfb", card: "#f0f1ef", ink: "#1a1d1e", muted: "#5d6466", line: "#d8dbda" },
    dark: { ground: "#141718", card: "#202425", ink: "#f2f2ee", muted: "#aab0b1", line: "#363c3e" },
  },
  ledger: {
    light: { ground: "#edf2ea", card: "#f9fbf6", ink: "#1b2a22", muted: "#51645a", line: "#b8cab9" },
    dark: { ground: "#121b16", card: "#1b2821", ink: "#e8f0e9", muted: "#a2b6a8", line: "#34493d" },
  },
};

function shades({ look, accent, tab }: PageOptions, dark: boolean): string {
  const { ground, card, ink, muted, line } = grounds[look][dark ? "dark" : "light"];
  // The band keeps the chosen colour. In the dark a pale one would glare, so it steps back.
  const band = dark ? mix(accent, ground, 0.35) : accent;
  const strong = readable(accent, [card, ground]);
  const values = {
    ground,
    card,
    ink,
    muted,
    line,
    band,
    "on-band": inkOn(band),
    accent: strong,
    "on-accent": inkOn(strong),
    tab,
    "on-tab": readable(inkOn(tab), [tab]),
    rule: mix(tab, card, dark ? 0.25 : 0.35),
    tint: mix(card, strong, dark ? 0.16 : 0.09),
    mark: mix(tab, dark ? "#000000" : "#ffffff", dark ? 0.35 : 0.68),
    ring: readable(tab, [card, ground], 3),
  };
  return Object.entries(values)
    .map(([name, value]) => `--${name}:${value}`)
    .join(";");
}

/** The colours for both themes, and the letters. */
export const colours = (options: PageOptions, lang: string): string => {
  const dark = shades(options, true);
  const { serif, sans } = stacks(lang, options.letters);
  return `.dp{--serif:${serif};--sans:${sans};color-scheme:light;${shades(options, false)}}.dp[data-scheme=dark]{color-scheme:dark;${dark}}@media (prefers-color-scheme:dark){.dp[data-scheme=auto]{color-scheme:dark;${dark}}}`;
};

const base = `
*,*::before,*::after{box-sizing:border-box}
.dp{container:portal/inline-size;min-height:100%;background:var(--ground);color:var(--ink);font:400 16px/1.5 var(--sans);-webkit-text-size-adjust:100%;overflow-wrap:break-word}
.dp :is(h1,h2,h3,h4,p,ul,ol,dl,dt,dd,fieldset,legend){margin:0;padding:0;border:0;min-width:0}
.dp :is(ul,ol){list-style:none}
.dp :is(h1,h2,h3,h4,legend){font-family:var(--serif);font-weight:600;line-height:1.15;text-wrap:balance}
.dp :is(button,input,select){font:inherit;color:inherit;border-radius:0;margin:0}
.dp a{color:inherit}
.dp img{display:block;max-width:100%}
.dp svg{flex:none}
.dp mark{background:var(--mark);color:inherit;padding-block:1px}
.dp :focus-visible{outline:3px solid var(--ring);outline-offset:2px}
.dp :focus:not(:focus-visible){outline:0}
.dp :is(.say,.find label,.views span){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.dp .plain{display:inline-block;min-height:32px;padding:4px 0;border:0;background:none;color:var(--accent);font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.dp :is(.button,.does button){display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 16px;border:1px solid var(--accent);background:var(--card);color:var(--accent);font-weight:600;text-decoration:none;cursor:pointer}
@media(hover:hover){.dp :is(.button,.does button):hover{background:var(--accent);color:var(--on-accent)}}
.dp .new{display:inline-block;padding:1px 7px;background:var(--mark);color:var(--ink);font-size:13px;font-weight:600;line-height:1.5}

.head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:end;padding:20px 16px 16px;background:var(--band);color:var(--on-band)}
.head .name{grid-column:1/-1;display:grid;gap:8px}
.site{font-size:clamp(28px,5.2cqi,60px);line-height:1.04;letter-spacing:-.015em}
.site a{text-decoration:none}
.site a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.14em}
.head .name p{max-width:62ch;font-size:17px;text-wrap:pretty}
.slim{align-items:center}
.head.slim .site{font-size:clamp(22px,2.7cqi,30px)}
.find{position:relative;display:flex;align-items:center;color:var(--ink)}
.find svg{position:absolute;inset-inline-start:13px;color:var(--muted);pointer-events:none}
.find input{width:100%;height:48px;padding:0 14px 0 42px;border:1px solid var(--line);background:var(--card);font-size:17px;appearance:none}
.dp[dir=rtl] .find input{padding:0 42px 0 14px}
.find input::placeholder{color:var(--muted);opacity:1}
.mine{display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:0 14px;border:1px solid currentColor;text-decoration:none;font-weight:600}
@media(hover:hover){.mine:hover{background:var(--on-band);color:var(--band)}}
.mine b{min-width:1.2em;text-align:center}

.body{padding:16px 16px 48px}
.unfold{display:flex;align-items:center;gap:9px;width:100%;min-height:50px;padding:0 14px;border:1px solid var(--muted);background:var(--card);font-weight:600;text-align:start;cursor:pointer}
.unfold b{margin-inline-start:auto;min-width:24px;padding:1px 7px;background:var(--tab);color:var(--on-tab);text-align:center}
.groups{display:none;padding:4px 14px 18px;background:var(--card);border:1px solid var(--line)}
.groups.open{display:block}
.groups fieldset{padding:18px 0 14px}
.groups fieldset+fieldset{border-top:1px solid var(--line)}
.groups legend{float:inline-start;width:100%;margin-bottom:8px;font-size:18px}
.groups legend+*{clear:both}
.dp .fold{position:sticky;bottom:0;z-index:2;margin:6px -14px -18px;padding:12px 14px;border-top:1px solid var(--line);background:var(--card)}
.fold button{width:100%;min-height:50px;border:1px solid var(--accent);background:var(--accent);color:var(--on-accent);font-weight:600;cursor:pointer}
.values.long{max-height:340px;overflow-y:auto;margin-inline-end:-6px;padding-inline-end:6px}
.value{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;min-height:44px;padding:4px 8px 4px 10px;cursor:pointer}
@media(hover:hover){.value:hover{background:var(--tint)}}
.value.on{background:var(--tint);box-shadow:inset 4px 0 var(--tab);font-weight:600}
.dp[dir=rtl] .value.on{box-shadow:inset -4px 0 var(--tab)}
.value b{font-weight:400;color:var(--muted)}
.value.off:not(.on) span{color:var(--muted)}
.value input{appearance:none;display:grid;place-content:center;width:20px;height:20px;border:2px solid var(--muted);background:var(--card);cursor:pointer}
.value input:checked{border-color:var(--accent);background:var(--accent)}
.value input:checked::before{content:"";width:12px;height:12px;background:var(--on-accent);clip-path:polygon(14% 47%,0 61%,40% 100%,100% 22%,86% 8%,39% 71%)}
.scale{--way:to right;padding:4px 9px 0}
.dp[dir=rtl] .scale{--way:to left}
.dp[dir=rtl] .scale svg{transform:scaleX(-1)}
.scale svg{display:block;width:100%;height:44px;fill:var(--accent)}
.scale .off{fill:var(--line)}
.track{position:relative;height:30px;margin-inline:-9px}
.track::before{content:"";position:absolute;inset:0 9px auto;height:4px;background:linear-gradient(var(--way),var(--line) calc(var(--a)*1%),var(--accent) 0 calc(var(--b)*1%),var(--line) 0)}
.track input{appearance:none;position:absolute;inset:-9px 0 auto;width:100%;height:24px;background:none;pointer-events:none}
.track input::-webkit-slider-thumb{appearance:none;width:18px;height:24px;border:2px solid var(--accent);border-radius:2px;background:var(--card);pointer-events:auto;cursor:ew-resize}
.track input::-moz-range-thumb{box-sizing:border-box;width:18px;height:24px;border:2px solid var(--accent);border-radius:2px;background:var(--card);pointer-events:auto;cursor:ew-resize}
.track input:focus-visible{outline:0}
.track input:focus-visible::-webkit-slider-thumb{outline:3px solid var(--ring);outline-offset:1px}
.track input:focus-visible::-moz-range-thumb{outline:3px solid var(--ring);outline-offset:1px}
.ends{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:10px}
.ends label{display:grid;gap:3px;font-size:14px;color:var(--muted)}
.ends input{width:100%;min-width:0;height:44px;padding:0 9px;border:1px solid var(--muted);background:var(--card);font-size:16px;color:var(--ink)}

.results{padding-top:20px;min-width:0}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin-bottom:22px}
.count{margin-inline-end:auto!important;font-family:var(--serif);font-size:20px;color:var(--muted)}
.count strong{font-size:32px;line-height:1;color:var(--ink)}
.sort{display:flex;align-items:center;gap:8px;min-width:0}
.sort span{color:var(--muted)}
.sort select{min-width:0;max-width:240px;height:44px;padding:0 8px;text-overflow:ellipsis;border:1px solid var(--muted);background:var(--card)}
.views{display:flex;border:1px solid var(--muted);background:var(--card)}
.views a{display:grid;place-items:center;width:44px;height:42px}
.views a+a{border-inline-start:1px solid var(--line)}
@media(hover:hover){.views a:hover{background:var(--tint)}}
.views a[aria-current]{background:var(--accent);color:var(--on-accent)}
.set{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin-bottom:22px}
.set ul{display:flex;flex-wrap:wrap;gap:8px}
.set li a{display:inline-flex;align-items:center;gap:7px;min-height:34px;padding:4px 7px 4px 11px;background:var(--tint);border:1px solid var(--accent);color:var(--accent);font-weight:600;text-decoration:none}
@media(hover:hover){.set li a:hover{background:var(--accent);color:var(--on-accent)}}
.set svg{width:15px;height:15px}
.nothing{display:grid;justify-items:center;gap:16px;padding:64px 16px;text-align:center;color:var(--muted)}
.nothing p{max-width:44ch;color:var(--ink);font-size:18px}

.title a{text-decoration:none}
.title a::after{content:"";position:absolute;inset:0}
.none{background:repeating-linear-gradient(-45deg,var(--tint) 0 8px,transparent 8px 16px)}
.keep{position:relative;z-index:1;display:inline-flex;align-items:center;gap:7px;min-height:44px;border:0;background:none;color:var(--muted);cursor:pointer}
@media(hover:hover){.keep:hover{color:var(--accent)}}
.keep[aria-pressed=true]{color:var(--accent)}
.keep[aria-pressed=true] svg{fill:var(--tab);stroke:var(--tab)}
.dp dt{color:var(--muted)}
.dp dd a{position:relative;z-index:1;color:var(--accent);text-underline-offset:3px}

.dp .cards{display:grid;gap:42px 22px;padding-top:16px;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}
.cards:not(:has(.tab)){padding-top:0;row-gap:22px}
.card{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 41%;grid-template-rows:auto 1fr;align-content:start;background:var(--card);border:1px solid var(--line)}
.card .tab,.sheet .tab{position:absolute;bottom:100%;inset-inline-start:14px;max-width:62%;padding:4px 12px 2px;background:var(--tab);color:var(--on-tab);font-size:14px;font-weight:600;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card:nth-child(3n+2) .tab{inset-inline-start:24%}
.card:nth-child(3n) .tab{inset-inline-start:38%}
.card .words{display:grid;align-content:start;gap:7px;padding:13px 14px 0;grid-column:1/-1}
.card .picture~.words{grid-column:1;grid-row:1/3;padding-bottom:16px}
.card .title{font-size:19px;padding-bottom:7px;border-bottom:2px solid var(--rule)}
.card dl{font-size:15px;line-height:1.35}
.card dl div{display:flex;flex-wrap:wrap;gap:0 10px;padding:5px 0 4px;border-bottom:1px solid var(--line)}
.card :is(dt,dd){flex:1 1 auto;width:min-content}
.card dt{align-self:start;max-width:max-content}
.card dd{margin-inline-start:auto;text-align:end}
.card [data-as=text]{display:block;border:0}
.card [data-as=text] dt{display:none}
.card [data-as=text] dd{width:auto;text-align:start;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
.card .picture{grid-column:2;grid-row:1;width:calc(100% - 12px);aspect-ratio:1;margin:12px 0 0;object-fit:cover}
.card .keep{grid-column:1/-1;margin:0 0 4px;margin-inline-start:5px;justify-self:start;align-self:end;font-size:15px}
.card .picture~.keep{grid-column:2;grid-row:2;margin:0 0 4px;margin-inline-end:6px;justify-self:end}
.card:hover .title a{text-decoration:underline;text-underline-offset:3px}

.gallery{display:grid;gap:22px;grid-template-columns:repeat(auto-fill,minmax(min(46%,190px),1fr))}
.gallery li{position:relative;display:grid;grid-template-rows:auto 1fr;padding:10px 10px 6px;background:var(--card);border:1px solid var(--line)}
.gallery .picture{display:block;width:100%;aspect-ratio:1;object-fit:cover}
.gallery .words{display:grid;align-content:start;gap:3px;padding:12px 2px 4px}
.gallery .title{font-size:18px}
.gallery p{color:var(--muted);font-size:15px}
.gallery .keep{justify-self:start;margin-inline-start:-8px;font-size:15px}
.gallery li:hover .title a,.timeline li:hover>.words .title a{text-decoration:underline;text-underline-offset:3px}

.frame{--row:var(--card);overflow-x:auto;background:var(--row);border:1px solid var(--line)}
.dp table{width:100%;border-collapse:collapse;font-size:15px;line-height:1.35}
.dp :is(th,td){padding:8px 14px;text-align:start;vertical-align:middle;border-bottom:1px solid var(--line);font-weight:400}
.dp thead th{padding-block:0;border-bottom:2px solid var(--rule);white-space:nowrap}
.dp thead td{border-bottom:2px solid var(--rule)}
.dp thead a{display:flex;align-items:center;gap:7px;min-height:46px;font-weight:600;text-decoration:none}
.dp thead a:hover{text-decoration:underline;text-underline-offset:3px}
.dp thead i{width:8px;height:12px;background:var(--line);clip-path:polygon(50% 0,100% 38%,50% 38%,50% 62%,100% 62%,50% 100%,0 62%,50% 62%,50% 38%,0 38%)}
.dp [aria-sort=ascending] i{background:var(--accent);clip-path:polygon(50% 0,100% 45%,0 45%)}
.dp [aria-sort=descending] i{background:var(--accent);clip-path:polygon(0 55%,100% 55%,50% 100%)}
.dp tbody tr{position:relative}
.dp tbody tr:hover{background:var(--tint)}
.dp tbody tr:last-child>*{border-bottom:0}
.dp tbody th{min-width:180px;font-weight:600}
.dp tbody th a{display:flex;align-items:center;gap:12px;min-height:36px;text-decoration:none}
.dp tbody th a:hover span{text-decoration:underline;text-underline-offset:3px}
.dp td[data-as=text]{min-width:225px}
.dp td[data-as=text] span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.dp td .keep span{display:none}
.dp :is(thead td,td[data-as=keep]){position:sticky;inset-inline-end:0;padding-inline:5px;background:var(--row);box-shadow:inset 1px 0 var(--line)}
.dp[dir=rtl] :is(thead td,td[data-as=keep]){box-shadow:inset -1px 0 var(--line)}
@media screen{
.frame{--deep:color-mix(in srgb,var(--ink) 30%,transparent)}
.frame[data-more]:not(:has(td[data-as=keep])){box-shadow:inset -18px 0 14px -14px var(--deep)}
.dp[dir=rtl] .frame[data-more]:not(:has(td[data-as=keep])){box-shadow:inset 18px 0 14px -14px var(--deep)}
.dp .frame[data-more] :is(thead td,td[data-as=keep])::before{content:"";position:absolute;inset-block:0;inset-inline-end:100%;width:16px;background:linear-gradient(to right,transparent,var(--deep));pointer-events:none}
.dp[dir=rtl] .frame[data-more] :is(thead td,td[data-as=keep])::before{background:linear-gradient(to left,transparent,var(--deep))}
}
.dp tr:hover td[data-as=keep]{background:var(--tint)}
.thumb{width:40px;height:40px;flex:none;object-fit:cover}

.timeline>li{display:grid;gap:12px;padding:20px 0 26px;border-top:2px solid var(--rule)}
.period{font-size:24px}
.dp .years{white-space:nowrap}
.timeline ul{display:grid;gap:14px 20px;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr))}
.timeline ul li{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center}
.dp :is(.timeline ul,.listed) li:not(:has(.thumb)){grid-template-columns:minmax(0,1fr) auto}
.timeline .thumb{width:60px;height:60px}
.timeline .title{font-size:17px}
.timeline p{color:var(--muted);font-size:15px}
.timeline .keep{min-width:36px;justify-content:center}
.timeline .keep span{display:none}

.pages{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:32px}
.pages span{width:44px}

.entry,.listed{max-width:1180px;margin-inline:auto;padding:16px 16px 56px}
.way{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:44px}
.listed .way{margin-bottom:20px}
.way a{display:inline-flex;align-items:center;gap:9px;min-height:44px;font-weight:600;color:var(--accent);text-underline-offset:3px}
.dp[dir=rtl] :is(.way,.steps,.pages) svg{transform:scaleX(-1)}
.way p{color:var(--muted)}
.sheet{position:relative;display:grid;gap:22px;padding:18px 18px 24px;background:var(--card);border:1px solid var(--line)}
.sheet .tab{font-size:16px;padding:6px 16px 4px}
.sheet .tab a{color:inherit;text-underline-offset:3px}
.stage .picture{width:100%;height:auto;max-height:78vh;object-fit:contain;background:var(--tint)}
.sheet .words{display:grid;align-content:start;gap:16px;min-width:0}
.sheet .title{font-size:clamp(30px,5cqi,56px);line-height:1.06;letter-spacing:-.012em;padding-bottom:14px;border-bottom:3px solid var(--rule)}
.dp [data-focus]:focus-visible{outline:0}
.sheet dl div{display:grid;grid-template-columns:minmax(96px,30%) minmax(0,1fr);gap:4px 18px;padding:11px 0 9px;border-bottom:1px solid var(--line);font-size:17px}
.sheet :is([data-as=text],[data-as=short]) dd{white-space:pre-line;text-wrap:pretty}
.does{display:flex;flex-wrap:wrap;gap:10px}
.does .keep{border:1px solid var(--accent);padding:8px 16px;background:var(--card);color:var(--accent)}
.steps{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}
.steps a{display:flex;align-items:center;gap:12px;min-height:64px;padding:10px 12px;color:var(--ink);text-decoration:none;font-family:var(--serif);font-weight:600;line-height:1.2;border:1px solid var(--line)}
.steps a:hover{background:var(--card)}
.steps a[rel=next]{justify-content:flex-end;text-align:end}
.steps small{display:block;font:400 15px/1.3 var(--sans);color:var(--muted)}
.listed .top{display:grid;gap:16px;margin-bottom:24px}
.listed .top .title{font-size:clamp(32px,5cqi,52px)}
.listed li{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:start;padding:14px;background:var(--card);border:1px solid var(--line);margin-bottom:-1px}
.listed .thumb{width:76px;height:76px}
.listed li .title{font-size:20px}
.listed dl{display:flex;flex-wrap:wrap;gap:2px 18px;margin-top:5px;font-size:15px}
.listed dl div{display:flex;gap:6px}
.listed li .keep span{display:none}
.listed .nothing{color:var(--ink)}

@container portal (min-width:560px){
.sheet{padding:26px 28px 30px}
.steps{gap:16px}
}
@container portal (min-width:1240px){
.dp .views span{position:static;width:auto;height:auto;clip-path:none}
.views a{display:flex;align-items:center;gap:7px;width:auto;padding:0 12px;text-decoration:none}
}
@container portal (min-width:860px){
.head,.body,.entry,.listed{--side:clamp(24px,2.9cqi,40px)}
.head{grid-template-columns:minmax(0,1fr) minmax(240px,34%) auto;gap:14px 24px;padding:30px var(--side) 26px}
.head .name{display:contents}
.site{grid-column:1/-1}
.head .name:not(:has(p)) .site{grid-column:1}
.body{display:grid;grid-template-columns:clamp(196px,19cqi,252px) minmax(0,1fr);gap:clamp(24px,2.7cqi,36px);padding:26px var(--side) 72px;align-items:start}
.unfold,.fold{display:none}
.groups,.groups.open{display:block;padding:0;background:none;border:0}
.groups fieldset:first-child{padding-top:4px}
.value{min-height:36px}
.ends input{height:40px}
.results{padding-top:0}
.timeline>li{grid-template-columns:164px minmax(0,1fr);gap:24px}
.entry,.listed{padding:20px var(--side) 72px}
.entry.pictured .sheet{grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:36px;padding:30px 34px 34px}
.listed .top{grid-template-columns:1fr auto;align-items:end}
}
@container portal (max-width:859px){
.body{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
.filters,.results,.bar{display:contents}
.dp .results>*,.dp .groups{grid-column:1/-1;grid-row:5;min-width:0;margin-top:18px}
.unfold{grid-area:1/1}
.dp .groups{grid-row:2;margin-top:-1px;border-color:var(--muted)}
.sort{grid-area:1/2;position:relative}
.sort span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.sort select{flex:1;width:100%;max-width:none;height:50px}
.body:not(:has(.filters)) .sort{grid-column:1/-1}
.dp .bar>*{margin-top:16px}
.dp .bar .sort{margin-top:0}
.count{grid-area:3/1;align-self:center}
.views{grid-area:3/2;justify-self:end}
.dp .results>.set{grid-row:4;margin:16px 0 0}
.dp .results>.pages{grid-row:6;margin-top:32px}
}
@container portal (max-width:559px){
.mine span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.count{font-size:18px}
.count strong{font-size:28px}
.views a{width:41px}
}
@media (pointer:coarse){.value{min-height:44px}.track input{height:32px;inset-block-start:-13px}.track input::-webkit-slider-thumb{width:26px;height:32px}.track input::-moz-range-thumb{width:26px;height:32px}}
`;

const index = `
.dp[data-look=index] .head{box-shadow:inset 0 -5px color-mix(in srgb,#000 22%,transparent)}
.dp[data-look=index] .gallery li::before{--k:color-mix(in srgb,var(--line) 72%,var(--muted)) 14px,transparent 0;content:"";position:absolute;inset:7px 7px auto;aspect-ratio:1;background:linear-gradient(135deg,var(--k)) 0 0,linear-gradient(225deg,var(--k)) 100% 0,linear-gradient(45deg,var(--k)) 0 100%,linear-gradient(315deg,var(--k)) 100% 100%;background-size:22px 22px;background-repeat:no-repeat;pointer-events:none}
`;
const exhibition = `
.dp[data-look=exhibition] .head{background:none;color:var(--ink);border-bottom:1px solid var(--line)}
@media(hover:hover){.dp[data-look=exhibition] .mine:hover{background:var(--ink);color:var(--ground)}}
.dp[data-look=exhibition] .site{font-size:clamp(34px,8cqi,104px);font-weight:500;letter-spacing:-.03em;line-height:.98;color:var(--accent)}
.dp[data-look=exhibition] .slim{align-items:center}
.dp[data-look=exhibition] .slim .site{font-size:clamp(24px,3.2cqi,40px);letter-spacing:-.02em}
.dp[data-look=exhibition] .cards{padding-top:0;gap:44px 28px;grid-template-columns:repeat(auto-fill,minmax(min(100%,232px),1fr))}
.dp[data-look=exhibition] .card{display:flex;flex-direction:column;min-height:0;background:none;border:0}
.dp[data-look=exhibition] .card .picture{order:-1;width:100%;aspect-ratio:4/5;margin:0}
.dp[data-look=exhibition] .card .words{padding:14px 0 0;gap:4px}
.dp[data-look=exhibition] .card .tab{position:static;order:3;max-width:none;padding:2px 0 0;background:none;color:var(--muted);font-weight:400;font-size:16px}
.dp[data-look=exhibition] .card .title{font-size:23px;border:0;padding:0}
.dp[data-look=exhibition] .card dl div{border:0;padding:0}
.dp[data-look=exhibition] .card dl div:not([data-as=text]):nth-child(n+3){display:none}
.dp[data-look=exhibition] .card dt{display:none}
.dp[data-look=exhibition] .card dd{margin:0;text-align:start;color:var(--muted)}
.dp[data-look=exhibition] .card .keep{order:4;margin:0;margin-inline-start:-10px;align-self:start}
.dp[data-look=exhibition] .gallery{gap:6px;grid-template-columns:repeat(auto-fill,minmax(min(46%,220px),1fr))}
.dp[data-look=exhibition] .gallery li{padding:0 0 8px;background:none;border:0}
.dp[data-look=exhibition] .gallery .words{padding:10px 8px 0 0}
.dp[data-look=exhibition] .gallery .keep{margin-inline-start:-10px}
.dp[data-look=exhibition] .sheet{padding:0;background:none;border:0}
.dp[data-look=exhibition] .sheet .title{border:0;padding:0;font-weight:500;font-size:clamp(34px,6.4cqi,76px)}
.dp[data-look=exhibition] .sheet .tab{position:static;order:-1;max-width:none;justify-self:start;padding:0;background:none;color:var(--accent);font-size:17px}
.dp[data-look=exhibition] .way{margin-bottom:22px}
.dp[data-look=exhibition] .frame{--row:var(--ground);border-width:0 0 1px}
.dp[data-look=exhibition] .steps a{border-width:1px 0 0;padding-inline:0}
`;
const ledger = `
.dp[data-look=ledger]{font-size:15px}
.dp[data-look=ledger] .head{background:none;color:var(--ink);border-bottom:6px double var(--accent);padding-block:18px 14px}
@media(hover:hover){.dp[data-look=ledger] .mine:hover{background:var(--ink);color:var(--ground)}}
.dp[data-look=ledger] .site{font-size:clamp(24px,3.4cqi,38px)}
.dp[data-look=ledger] .slim .site{font-size:clamp(20px,2.4cqi,26px)}
.dp[data-look=ledger] .head .name p{font-size:16px}
.dp[data-look=ledger] .cards{gap:0;padding:0;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));border-top:1px solid var(--line);background:var(--card)}
.dp[data-look=ledger] .card{grid-template-columns:76px minmax(0,1fr) auto;grid-template-rows:none;align-items:start;min-height:0;background:none;border-width:0 1px 1px 0;padding:10px 6px 10px 12px;gap:0 12px}
.dp[data-look=ledger] .card .picture{grid-column:1;grid-row:1;width:76px;margin:0}
.dp[data-look=ledger] .card .words{grid-column:1/3;padding:0;gap:2px}
.dp[data-look=ledger] .card .picture~.words{grid-column:2;grid-row:1;padding:0}
.dp[data-look=ledger] .card .tab{position:static;grid-column:3;grid-row:1;max-width:130px;padding:1px 0;background:none;color:var(--accent);font-size:14px;margin-inline-end:8px}
.dp[data-look=ledger] .card .title{font-size:17px;border:0;padding:0}
.dp[data-look=ledger] .card dl{display:flex;flex-wrap:wrap;gap:0 14px;font-size:14px}
.dp[data-look=ledger] .card dl div{flex-wrap:nowrap;border:0;padding:0;gap:5px}
.dp[data-look=ledger] .card :is(dt,dd){flex:0 1 auto;width:auto}
.dp[data-look=ledger] .card dd{margin:0;text-align:start}
.dp[data-look=ledger] .card [data-as=text]{flex-basis:100%}
.dp[data-look=ledger] .card [data-as=text] dd{-webkit-line-clamp:1}
.dp[data-look=ledger] .card .keep{position:absolute;bottom:4px;inset-inline-end:10px;margin:0;min-width:32px;min-height:36px;justify-content:center}
.dp[data-look=ledger] .card .keep span{display:none}
.dp[data-look=ledger] .gallery{gap:0;border-top:1px solid var(--line);border-inline-start:1px solid var(--line)}
.dp[data-look=ledger] .gallery li{border-width:0 1px 1px 0}
.dp[data-look=ledger] :is(th,td){padding:5px 10px;border-inline-end:1px solid var(--line)}
.dp[data-look=ledger] .period{font-size:21px}
.dp[data-look=ledger] .sheet .title{font-size:clamp(26px,3.6cqi,40px)}
.dp[data-look=ledger] .sheet .tab{position:static;order:-1;max-width:none;justify-self:start;padding:0;background:none;color:var(--accent)}
.dp[data-look=ledger] .way{margin-bottom:14px}
.dp[data-look=ledger] .sheet dl div{padding:7px 0 6px;font-size:16px}
@container portal (min-width:860px){.dp[data-look=ledger] :is(.head,.body){--side:28px}.dp[data-look=ledger] .body{gap:28px}.dp[data-look=ledger] .head .name{display:grid;gap:4px;grid-column:1}.dp[data-look=ledger] .site{grid-column:auto}}
`;
const looks: Record<Look, string> = { index, exhibition, ledger };
/**
 * Scripts with marks above and below their letters need more room between the lines, whatever the look.
 * Korean lines end between words and Japanese headings between phrases, not in the middle of them.
 */
const tall = `
.dp.dp:is([lang=ar],[lang=ur],[lang=hi],[lang=bn]) :is(h1,h2,h3,h4,legend,.title,.site){line-height:1.4;letter-spacing:0}
.dp:lang(ko){word-break:keep-all}
.dp:lang(ja) :is(h1,h2,h3,h4,legend){word-break:auto-phrase}
`;

/** A contrast theme of the system replaces every colour, and with them what only a background tells. */
const contrast = `
@media screen and (forced-colors:active){
.dp.dp :is(.views a[aria-current],.value input:checked){forced-color-adjust:none;border-color:Highlight;background:Highlight;color:HighlightText}
.dp.dp .value input:checked::before{background:HighlightText}
.dp.dp :is(.tab,.unfold b){border:1px solid}
.dp.dp .scale svg{fill:CanvasText}
.dp.dp .scale .off{fill:GrayText}
.dp.dp .track::before{forced-color-adjust:none;background:linear-gradient(var(--way),GrayText calc(var(--a)*1%),Highlight 0 calc(var(--b)*1%),GrayText 0)}
.dp.dp thead i{forced-color-adjust:none;background:CanvasText}
}
`;

/**
 * On paper: black on white whatever the colours of the page, nothing to press, every text in full.
 * It comes last and names the page more than once, so that no look and no theme overrules it.
 */
const paper = `
@media print{
:root{color-scheme:light}
.dp.dp.dp{--ground:#fff;--card:#fff;--tint:#fff;--mark:#fff;--tab:#fff;--on-tab:#000;--ink:#000;--muted:#444;--line:#aaa;--band:#fff;--on-band:#000;--accent:#000;--rule:#000;min-height:0;color-scheme:light;font-size:11pt}
.dp.dp :is(.find,.mine,.filters,.sort,.views,.way,.steps,.does,.keep,.say,.button,.set svg,.set .plain,thead i,thead td,td[data-as=keep]){display:none}
.dp.dp a{text-decoration:none}
.dp.dp[data-look] .head{display:block;padding:0 0 8pt;border-bottom:1.5pt solid #000;box-shadow:none}
.dp.dp[data-look] .head .name{display:grid;gap:3pt}
.dp.dp[data-look] .head .site{font-size:21pt}
.dp.dp[data-look] .slim .site{font-size:12pt}
.dp.dp .head .name p{font-size:11pt}
.dp.dp .body{display:block;padding:9pt 0 0}
.dp.dp :is(.results,.bar){display:block;margin:0;padding:0}
.dp.dp .results>*{margin-top:0}
.dp.dp .cut{margin-bottom:9pt}
.dp.dp .count{margin-top:0;font-size:11pt}
.dp.dp .count strong{font-size:15pt}
.dp.dp .results>.set{display:block;margin:5pt 0 0}
.dp.dp .set ul{gap:0 12pt}
.dp.dp .set li a{min-height:0;padding:0;border:0}
.dp.dp .results>:is(.cards,.gallery,.timeline,.frame,.pages){margin-top:11pt}
.dp.dp .pages{display:block}
.dp.dp :focus-visible{outline:0}
.dp.dp[data-look=index] .tab{border:1px solid var(--line);border-bottom:0}
.dp.dp[data-look=index] .cards:has(.tab){row-gap:14px;padding-top:0}
.dp.dp[data-look=index] .card:has(.tab){border:0;padding:27px 1px 1px}
.dp.dp[data-look=index] .card:has(.tab)::before{content:"";position:absolute;inset:26px 0 0;border:1px solid var(--line)}
.dp.dp[data-look=index] .card .tab{top:0;bottom:auto;height:27px}
.dp.dp :is(td[data-as=text] span,.card [data-as=text] dd){display:block;overflow:visible;-webkit-line-clamp:none}
.dp.dp .frame{overflow:visible;border:0}
.dp.dp table{font-size:9pt}
.dp.dp :is(th,td){min-width:0;padding:4pt 5pt;white-space:normal}
.dp.dp :is(thead,tbody th) a{min-height:0}
.dp.dp :is(.entry,.listed){max-width:none;padding:14pt 0 0}
.dp.dp[data-look=index] .entry:has(.tab){padding-top:38pt}
.dp.dp .entry.pictured .sheet{grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:16pt}
.dp.dp .stage .picture{max-height:130mm;object-position:50% 0}
.dp.dp .sheet .title{font-size:24pt}
.dp.dp .sheet dl div{font-size:11pt}
.dp.dp .listed .top{margin-bottom:9pt}
.dp.dp .listed .top .title{font-size:22pt}
.dp.dp .new{border:1px solid #000}
.dp.dp :is(.card,.gallery li,.timeline ul li,.listed li,tr,.stage,.sheet dl div){break-inside:avoid}
.dp.dp :is(.period,.title){break-after:avoid}
}
`;

/** The style sheet of the finished page, without what this look does not need. */
export const sheetFor = (look: Look): string => (base + looks[look] + tall + contrast + paper).replace(/\n+/g, "");

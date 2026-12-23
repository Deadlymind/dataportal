// The part of the page that draws: it turns the state into markup, always the
// whole page at once. Like the core it refers to nothing outside itself.
import type { Extent, Facet, Portal } from "./core";
import type { Labels, PageOptions, PortalColumn, Query, View } from "./types";

export type State = {
  query: Query;
  /** The visitor's own shortlist. */
  kept: readonly number[];
  /** Filters unfolded on a narrow screen. */
  open: boolean;
  /** Lists of values that show all they have. */
  more: readonly string[];
  /** Drawn for a sheet of paper, where nobody can turn to the next page of the results. */
  paper?: boolean;
  /** Opened from a disk: its address leads nobody else here. */
  local?: boolean;
};
export type Views = ReturnType<typeof createViews>;
type Piece = { html: string } | string | number | boolean | null | undefined | readonly Piece[];

/** `level` is the rank of the page's main heading: 1 in its own file, 2 inside another page. */
export function createViews(portal: Portal, labels: Labels, options: PageOptions, level: 1 | 2) {
  const { columns, rows, data } = portal;

  const safe = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
  const flat = (piece: Piece): string => {
    if (piece === null || piece === undefined || typeof piece === "boolean") return "";
    if (typeof piece === "string") return safe(piece);
    if (typeof piece === "number") return String(piece);
    return "html" in piece ? piece.html : piece.map(flat).join("");
  };
  /** Markup with everything put into it made harmless. */
  const html = (parts: TemplateStringsArray, ...values: Piece[]): { html: string } => ({ html: parts.reduce((out, part, at) => out + flat(values[at - 1]) + part) });
  const raw = (text: string) => ({ html: text });
  const heading = (rank: number, name: string, content: Piece, more = "") => raw(`<h${rank + level} class="${name}"${more}>${flat(content)}</h${rank + level}>`);

  const icon = (name: "search" | "keep" | "close" | "back" | "print" | "copy" | "link" | "left" | "right" | "filter" | View) => {
    const path = {
      search: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM16 16l5 5",
      keep: "M6 3h12v18l-6-4.5L6 21Z",
      close: "M6 6l12 12M18 6 6 18",
      back: "M10 5l-7 7 7 7M4 12h17",
      print: "M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7Z",
      copy: "M9 8h11v13H9ZM15 8V3H4v13h5",
      link: "M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500",
      left: "M15 5l-7 7 7 7",
      right: "M9 5l7 7-7 7",
      filter: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5",
      cards: "M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z",
      table: "M3 5h18v14H3ZM3 10h18M3 14.500h18M9 5v14",
      gallery: "M3 4h18v16H3ZM3 17l5-5 4 4 3-3 6 5M15.500 8.500h.01",
      timeline: "M6 3v18M6 6h13M6 12h9M6 18h12",
    }[name];
    return raw(`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`);
  };

  /** Puts names into a sentence. They may hold any sign, "$&" too, which a plain replacement would read as an order. */
  const fill = (sentence: string, names: Record<string, string>) => sentence.replace(/\{(\w+)\}/g, (whole, name: string) => names[name] ?? whole);
  const plurals = new Intl.PluralRules(data.lang);
  const counting = (label: string) => {
    const forms = new Map(label.split("||").map((form) => [form.slice(0, form.indexOf("=")), form.slice(form.indexOf("=") + 1)]));
    return (count: number) => fill(forms.get(plurals.select(count)) ?? forms.get("other") ?? "{count}", { count: portal.amount(count) });
  };
  const counted = counting(labels.count);
  const showing = counting(labels.show);

  const titleOf = (row: number) => rows[row][portal.title] || fill(labels.untitled, { number: String(row + 1) });
  const cell = (column: PortalColumn, row: number) => rows[row][columns.indexOf(column)];
  /** How a value is set: a text that runs on is a paragraph, a few words stand beside their heading. */
  const kinds = columns.map(({ long, role }, at) => (long || (role === "text" && rows.some((row) => row[at].length > 32)) ? "text" : role === "text" ? "short" : role));
  const kindOf = (column: PortalColumn) => kinds[columns.indexOf(column)];
  const pictureOf = (row: number): string => {
    const value = portal.picture < 0 ? "" : rows[row][portal.picture];
    if (/^#\d+$/.test(value)) return data.pictures[Number(value.slice(1))] ?? "";
    return /^(https?:\/\/|data:image\/)/i.test(value) ? value : "";
  };
  /** On a screen pictures may come when they are needed. On paper they have to be there. */
  let coming = raw('loading="lazy" decoding="async"');
  const picture = (row: number, name: string, alt = "") => {
    const address = pictureOf(row);
    return address ? html`<img class="${name}" src="${address}" alt="${alt}" ${coming} referrerpolicy="no-referrer">` : html`<span class="${name} none"></span>`;
  };

  /** A text with the searched words marked. */
  const marked = (text: string, words: readonly string[]): Piece => {
    const found = portal.find(text, words);
    if (!found.length) return text;
    let from = 0;
    const out: Piece[] = [];
    for (const [start, end] of found) {
      out.push(text.slice(from, start), html`<mark>${text.slice(start, end)}</mark>`);
      from = end;
    }
    return [out, text.slice(from)];
  };
  /** Addresses in a text become links, and nothing else does. Most texts have none and are not searched for them. */
  const linked = (text: string, words: readonly string[]): Piece => {
    if (!/@|:\/\/|www\./i.test(text)) return marked(text, words);
    return text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]|www\.[^\s<>"]+\.[^\s<>"]*[^\s<>".,;:!?)\]]|(?:mailto:)?[^\s@<>":]{1,64}@[^\s@<>"]+\.[a-z]{2,})/gi).map((part, at, all) => {
      // "awww.so" is a word and no address.
      if (at % 2 === 0 || (/^www/i.test(part) && /[\p{L}\p{N}.@/-]$/u.test(all[at - 1]))) return marked(part, words);
      const web = /^(https?:|www\.)/i.test(part);
      const mail = part.replace(/^mailto:/i, "");
      const short = web ? part.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "") : mail;
      return html`<a class="out" href="${web ? part.replace(/^www\./i, "https://www.") : `mailto:${mail}`}"${raw(web ? ' target="_blank" rel="noopener noreferrer"' : "")}>${short.length > 46 ? `${short.slice(0, 44)}…` : short}</a>`;
    });
  };

  const page = (state: State): string => {
    const { query, kept } = state;
    coming = raw(state.paper ? 'loading="eager" decoding="sync"' : 'loading="lazy" decoding="async"');
    const words = portal.wordsOf(query.words);
    const view = query.view && options.views.includes(query.view) ? query.view : (options.views[0] ?? "cards");
    const to = (change: Partial<Query>) => portal.address({ ...query, ...change }) || "#";
    const time = portal.time?.column;
    const survey = portal.survey(query, view === "timeline");
    const wanted = Object.values(query.picks).flat().length + Object.keys(query.ranges).length;

    const keep = (row: number) => {
      if (!options.shortlist) return null;
      const on = kept.includes(row);
      return html`<button type="button" class="keep" data-act="keep" data-row="${row}" aria-pressed="${String(on)}" aria-label="${fill(on ? labels.dropName : labels.keepName, { name: titleOf(row) })}">${icon("keep")}<span>${on ? labels.kept : labels.keep}</span></button>`;
    };
    const fresh = (row: number) => (data.fresh?.includes(row) ? html`<span class="new">${labels.fresh}</span>` : null);

    /** One or several values of a category. On the page of an entry they lead to their fellows. */
    const values = (column: PortalColumn, row: number, links: boolean): Piece => {
      const facet = portal.facets.find((one) => one.column === column);
      if (!facet) return linked(cell(column, row), words);
      return facet.of[row].map((value, at) => {
        const { text } = facet.values[value];
        const chosen = { ...portal.blank(), view: query.view, picks: { [column.key]: [text] } };
        return [at ? ", " : "", links ? html`<a href="${portal.address(chosen)}" data-go="new">${marked(text, words)}</a>` : marked(text, words)];
      });
    };
    const fields = (row: number, list: readonly PortalColumn[], links: boolean) => {
      const filled = list.filter((column) => cell(column, row));
      return filled.length ? html`<dl>${filled.map((column) => html`<div data-as="${kindOf(column)}"><dt data-c="${column.source ?? ""}">${column.name}</dt><dd>${values(column, row, links)}</dd></div>`)}</dl>` : null;
    };

    /* Filters */

    const choices = ({ column, values: all, ranked }: Facet) => {
      const chosen = query.picks[column.key] ?? [];
      const every = state.more.includes(column.key) || ranked.length <= 8;
      const shown = every ? ranked : ranked.filter((value, at) => at < 7 || chosen.includes(all[value].text));
      return html`<fieldset data-key="f-${column.key}" data-c="${column.source ?? ""}"><legend>${column.name}</legend><div class="${every && ranked.length > 12 ? "values long" : "values"}">${shown.map((value) => {
        const { text } = all[value];
        const count = survey.counts[column.key][value];
        const on = chosen.includes(text);
        return html`<label data-key="${value}" class="${on ? "value on" : count ? "value" : "value off"}"><input type="checkbox" data-pick="${column.key}" value="${text}"${raw(on ? " checked" : "")}><span>${text}</span><b>${portal.amount(count)}</b></label>`;
      })}</div>${ranked.length > 8 ? html`<button type="button" class="plain" data-act="more" data-of="${column.key}" aria-expanded="${String(every)}">${every ? labels.less : fill(labels.more, { count: portal.amount(ranked.length) })}</button>` : null}</fieldset>`;
    };
    const between = (extent: Extent) => {
      const { column, low, high, step } = extent;
      const [from, until] = query.ranges[column.key] ?? [null, null];
      const start = from ?? low;
      const end = until ?? high;
      const list = survey.bins[column.key];
      const most = Math.max(1, ...list);
      const place = (value: number) => (high > low ? ((value - low) / (high - low)) * 100 : 0);
      const type = column.role === "date" ? "date" : "number";
      // On the right half the lower handle lies on top. Where both meet at the end, it is the one that can still move.
      const slider = (end: "low" | "high", value: number, name: string) => html`<input type="range" min="${low}" max="${high}" step="${step}" value="${value}" data-range="${column.key}" data-end="${end}" aria-label="${`${column.name}, ${name}`}" aria-valuetext="${portal.inWords(value, column)}"${raw(end === "low" && place(value) > 50 ? ' style="z-index:1"' : "")}>`;
      const field = (end: "low" | "high", value: number, name: string) => html`<label><span>${name}</span><input type="${type}" min="${portal.written(low, column)}" max="${portal.written(high, column)}"${raw(type === "number" ? ` step="${step === 1 ? 1 : "any"}" inputmode="decimal"` : "")} value="${portal.written(value, column)}" data-limit="${column.key}" data-end="${end}"></label>`;
      return html`<fieldset class="range" data-key="r-${column.key}" data-c="${column.source ?? ""}"><legend>${column.name}</legend>${
        high > low
          ? html`<div class="scale"><svg viewBox="0 0 ${list.length * 10} 40" preserveAspectRatio="none" aria-hidden="true">${list.map((count, at) => {
              const tall = count ? Math.max(3, (count / most) * 40) : 0.8;
              const value = low + ((at + 0.5) / list.length) * (high - low);
              return html`<rect x="${at * 10 + 0.8}" y="${(40 - tall).toFixed(1)}" width="8.4" height="${tall.toFixed(1)}"${raw(value >= start && value <= end ? "" : ' class="off"')}/>`;
            })}</svg><div class="track" style="--a:${place(start).toFixed(2)};--b:${place(end).toFixed(2)}">${slider("low", start, labels.from)}${slider("high", end, labels.to)}</div></div><div class="ends">${field("low", start, labels.from)}${field("high", end, labels.to)}</div>`
          : html`<p>${portal.inWords(low, column)}</p>`
      }</fieldset>`;
    };
    const panel = () => {
      const groups = columns.flatMap((column) => {
        const facet = portal.facets.find((one) => one.column === column);
        const extent = portal.extents.find((one) => one.column === column);
        return facet?.values.length ? [choices(facet)] : extent ? [between(extent)] : [];
      });
      if (!groups.length) return null;
      return html`<aside class="filters" data-key="filters" aria-label="${labels.filter}"><button type="button" class="unfold" data-act="open" aria-expanded="${String(state.open)}">${icon("filter")}<span>${labels.filter}</span>${wanted ? html`<b>${wanted}</b>` : null}</button><div class="${state.open ? "groups open" : "groups"}">${groups}<p class="fold" data-key="fold"><button type="button" data-act="fold">${showing(survey.rows.length)}</button></p></div></aside>`;
    };

    /* What is set at the moment, each to be taken off by itself */

    const tags = () => {
      if (!portal.narrowed(query)) return null;
      const list: Piece[] = [];
      const tag = (name: string, change: Partial<Query>) => list.push(html`<li><a href="${to({ ...change, page: 1 })}" data-go aria-label="${fill(labels.remove, { name })}">${name}${icon("close")}</a></li>`);
      if (query.words.trim()) tag(query.words.trim(), { words: "" });
      for (const { column } of portal.facets) for (const value of query.picks[column.key] ?? []) tag(`${column.name}: ${value}`, { picks: portal.pick(query, column.key, value).picks });
      for (const { column, low, high } of portal.extents) {
        const range = query.ranges[column.key];
        if (range) tag(`${column.name}: ${portal.inWords(range[0] ?? low, column)} – ${portal.inWords(range[1] ?? high, column)}`, { ranges: portal.limit(query, column.key, null, null).ranges });
      }
      return html`<div class="set" data-key="set"><ul>${list}</ul><a class="plain" href="${to({ words: "", picks: {}, ranges: {}, page: 1 })}" data-go>${labels.clear}</a></div>`;
    };

    /* The entries */

    const shownTab = portal.facets[0]?.column;
    const onCard = columns.filter((column) => column.card && column !== shownTab && column.role !== "title" && column.role !== "picture");
    const link = (row: number, rank: number) => heading(rank, "title", html`<a href="${to({ entry: row })}" data-go data-row="${row}">${marked(titleOf(row), words)}</a>`);

    const cards = (list: readonly number[]) =>
      html`<ul class="cards">${list.map(
        (row) =>
          html`<li class="card" data-key="${row}">${shownTab && cell(shownTab, row) ? html`<p class="tab" data-c="${shownTab.source ?? ""}">${values(shownTab, row, false)}</p>` : null}${portal.picture >= 0 ? picture(row, "picture") : null}<div class="words">${fresh(row)}${link(row, 1)}${fields(row, onCard, false)}</div>${keep(row)}</li>`,
      )}</ul>`;
    const gallery = (list: readonly number[]) =>
      html`<ul class="gallery">${list.map((row) => {
        const line = [shownTab ? cell(shownTab, row) : "", time ? cell(time, row) : ""].filter(Boolean).join(", ");
        return html`<li data-key="${row}">${picture(row, "picture")}<div class="words">${fresh(row)}${link(row, 1)}${line ? html`<p>${line}</p>` : null}</div>${keep(row)}</li>`;
      })}</ul>`;
    const table = (list: readonly number[]) => {
      const shown = columns.filter((column) => column.role !== "picture" && column.role !== "title");
      const head = (column: PortalColumn | undefined, name: string) => {
        const key = column?.key ?? "";
        const now = query.sort === key ? "ascending" : query.sort === `-${key}` ? "descending" : "none";
        return html`<th scope="col" data-c="${column?.source ?? ""}" aria-sort="${now}"><a href="${to({ sort: now === "ascending" ? `-${key}` : now === "descending" ? "" : key, page: 1 })}" data-go="stay">${name}<i></i></a></th>`;
      };
      const named = columns[portal.title];
      return html`<div class="frame" tabindex="0" role="group" aria-label="${labels.table}"><table><thead><tr>${named ? head(named, named.name) : html`<th scope="col">${labels.results}</th>`}${shown.map((column) => head(column, column.name))}${options.shortlist ? html`<td></td>` : null}</tr></thead><tbody>${list.map(
        (row) =>
          html`<tr data-key="${row}"><th scope="row"><a href="${to({ entry: row })}" data-go data-row="${row}">${portal.picture >= 0 ? picture(row, "thumb") : null}<span>${marked(titleOf(row), words)}${fresh(row)}</span></a></th>${shown.map((column) => html`<td data-as="${kindOf(column)}"><span>${values(column, row, false)}</span></td>`)}${options.shortlist ? html`<td data-as="keep">${keep(row)}</td>` : null}</tr>`,
      )}</tbody></table></div>`;
    };
    const timeline = (list: readonly number[]) =>
      html`<ol class="timeline">${portal.periods(list).map(
        (period) =>
          html`<li data-key="${period.name}">${heading(1, /\d–/.test(period.name) ? "period years" : "period", period.name || labels.undated)}<ul>${period.rows.map(
            (row) =>
              html`<li data-key="${row}">${portal.picture >= 0 ? picture(row, "thumb") : null}<div class="words">${fresh(row)}${link(row, 2)}<p>${[time ? cell(time, row) : "", shownTab ? cell(shownTab, row) : ""].filter(Boolean).join(", ")}</p></div>${keep(row)}</li>`,
          )}</ul></li>`,
      )}</ol>`;

    const results = () => {
      // Everything that was found goes onto paper, up to what makes a list and not a pile. Then a sentence says so.
      const most = 1000;
      const size = state.paper ? most : options.pageSize;
      const pages = state.paper ? 1 : Math.max(1, Math.ceil(survey.rows.length / size));
      const now = Math.min(query.page, pages);
      const list = survey.rows.slice((now - 1) * size, now * size);
      const turned = fill(labels.page, { page: String(now), pages: String(pages) });
      const sorting = columns.filter((column) => column.role !== "picture" && !column.long);
      return html`<section class="results" data-key="results" aria-label="${labels.results}"><div class="bar" data-key="bar"><p class="count" tabindex="-1"><strong>${portal.amount(survey.rows.length)}</strong><span aria-hidden="true"> / ${portal.amount(rows.length)}</span></p><label class="sort"><span>${labels.sort}</span><select data-act="sort"><option value=""${raw(query.sort ? "" : " selected")}>${labels.original}</option>${sorting.flatMap((column) => [
        html`<option value="${column.key}"${raw(query.sort === column.key ? " selected" : "")}>${fill(labels.ascending, { name: column.name })}</option>`,
        html`<option value="-${column.key}"${raw(query.sort === `-${column.key}` ? " selected" : "")}>${fill(labels.descending, { name: column.name })}</option>`,
      ])}</select></label>${
        options.views.length > 1
          ? html`<div class="views" role="group" aria-label="${labels.layout}">${options.views.map((one) => html`<a href="${to({ view: one === options.views[0] ? "" : one, page: 1 })}" data-go="stay" title="${labels[one]}"${raw(one === view ? ' aria-current="true"' : "")}>${icon(one)}<span>${labels[one]}</span></a>`)}</div>`
          : null
      }</div>${tags()}${state.paper && survey.rows.length > most ? html`<p class="cut">${fill(labels.cut, { count: portal.amount(most) })}</p>` : null}${
        list.length
          ? { cards, gallery, table, timeline }[view](list)
          : html`<div class="nothing" data-key="nothing"><svg viewBox="0 0 120 70" width="120" height="70" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 34h104v30H8ZM16 34l6-20h76l6 20M50 48h20"/></svg><p>${labels.nothing}</p><a class="button" href="${to({ words: "", picks: {}, ranges: {}, page: 1 })}" data-go>${labels.clear}</a></div>`
      }${
        pages > 1
          ? html`<nav class="pages" data-key="pages" aria-label="${turned}">${now > 1 ? html`<a class="button" rel="prev" href="${to({ page: now - 1 })}" data-go="top">${icon("left")}${labels.previous}</a>` : html`<span></span>`}<p aria-hidden="true">${turned}</p>${now < pages ? html`<a class="button" rel="next" href="${to({ page: now + 1 })}" data-go="top">${labels.next}${icon("right")}</a>` : html`<span></span>`}</nav>`
          : null
      }</section>`;
    };

    /* The page of one entry */

    const copyLink = state.local ? null : html`<button type="button" data-act="link">${icon("link")}<span>${labels.copyLink}</span></button>`;
    const entry = (row: number) => {
      // Leafs through what the search has found, or through everything when this entry is not part of it.
      const list = survey.rows.includes(row) ? survey.rows : portal.ordered(query.sort);
      const at = list.indexOf(row);
      const step = (target: number | undefined, name: string, rel: "prev" | "next") =>
        target === undefined ? html`<span></span>` : html`<a rel="${rel}" href="${to({ entry: target })}" data-go="entry">${rel === "prev" ? icon("left") : null}<span><small>${name}</small>${titleOf(target)}</span>${rel === "next" ? icon("right") : null}</a>`;
      const has = Boolean(pictureOf(row));
      return html`<article class="${has ? "entry pictured" : "entry"}" data-key="entry-${row}"><nav class="way" aria-label="${fill(labels.page, { page: String(at + 1), pages: String(list.length) })}"><a href="${to({ entry: -1 })}" data-go="back">${icon("back")}${labels.back}</a><p aria-hidden="true">${portal.amount(at + 1)} / ${portal.amount(list.length)}</p></nav><div class="sheet">${has ? html`<div class="stage">${picture(row, "picture", titleOf(row))}</div>` : null}<div class="words">${shownTab && cell(shownTab, row) ? html`<p class="tab" data-c="${shownTab.source ?? ""}">${values(shownTab, row, true)}</p>` : null}${fresh(row)}${heading(1, "title", marked(titleOf(row), words), ' tabindex="-1" data-focus')}${fields(
        row,
        columns.filter((column) => column !== shownTab && column.role !== "title" && column.role !== "picture"),
        true,
      )}<div class="does">${keep(row)}${copyLink}<button type="button" data-act="print">${icon("print")}<span>${labels.print}</span></button></div></div></div><nav class="steps">${step(list[at - 1], labels.previous, "prev")}${step(list[at + 1], labels.next, "next")}</nav></article>`;
    };

    const shortlist = (list: readonly number[]) => {
      const mine = list.length === kept.length && list.every((row) => kept.includes(row));
      return html`<section class="listed" data-key="list"><nav class="way"><a href="${to({ list: null })}" data-go="back">${icon("back")}${labels.back}</a></nav><div class="top">${heading(1, "title", labels.shortlist, ' tabindex="-1" data-focus')}${
        list.length
          ? html`<div class="does"><button type="button" data-act="print">${icon("print")}<span>${labels.print}</span></button><button type="button" data-act="text">${icon("copy")}<span>${labels.copyText}</span></button>${copyLink}${mine ? html`<button type="button" data-act="empty">${icon("close")}<span>${labels.empty}</span></button>` : html`<button type="button" data-act="keepall">${icon("keep")}<span>${labels.keepAll}</span></button>`}</div>`
          : null
      }</div>${
        list.length
          ? html`<ul>${list.map((row) => html`<li data-key="${row}">${portal.picture >= 0 ? picture(row, "thumb") : null}<div class="words">${heading(2, "title", html`<a href="${to({ entry: row, list: null })}" data-go data-row="${row}">${titleOf(row)}</a>`)}${fields(row, columns.filter((column) => column.card && column.role !== "title" && column.role !== "picture"), false)}</div>${keep(row)}</li>`)}</ul>`
          : html`<p class="nothing">${labels.emptyList}</p>`
      }</section>`;
    };

    const single = query.entry >= 0;
    const listed = !single && query.list !== null;
    return flat(
      html`<header class="${single || listed ? "head slim" : "head"}" data-key="head"><div class="name">${raw(`<h${level} class="site">`)}<a href="#" data-go="new">${options.title}</a>${raw(`</h${level}>`)}${options.summary && !single && !listed ? html`<p>${options.summary}</p>` : null}</div><div class="find"><label for="q">${labels.search}</label>${icon("search")}<input id="q" type="search" data-act="words" value="${query.words}" placeholder="${labels.searchAll}" autocomplete="off" spellcheck="false" enterkeyhint="search"></div>${
        options.shortlist ? html`<a class="mine" href="${to({ entry: -1, list: [...kept] })}" data-go="entry">${icon("keep")}<span>${labels.shortlist}</span><b>${kept.length}</b></a>` : null
      }</header>${single ? entry(query.entry) : listed ? shortlist(query.list ?? []) : html`<div class="body" data-key="body">${panel()}${results()}</div>`}<p class="say" role="status">${single || listed ? "" : counted(survey.rows.length)}</p>`,
    );
  };

  /** The shortlist as plain text, for a letter or a message. */
  const text = (list: readonly number[]): string =>
    list
      .map((row) =>
        [
          titleOf(row),
          ...columns.filter((column) => column.role !== "title" && column.role !== "picture" && cell(column, row)).map((column) => `${column.name}: ${cell(column, row)}`),
        ].join("\n"),
      )
      .join("\n\n");

  return { page, text, titleOf, pictureOf };
}

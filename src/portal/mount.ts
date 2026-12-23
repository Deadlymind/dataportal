// The part of the page that listens. It keeps the state, draws after every
// change and touches only what differs, so nobody loses the field they are in.
// Again one function each, with nothing borrowed from outside.
import type { createPortal, Portal } from "./core";
import type { PortalPage, Query } from "./types";
import type { createViews, State, Views } from "./views";

/** What the page needs from the place it runs in: a file of its own, or the editor. */
export type Port = {
  /** The address of the view: "#…" or nothing. */
  read: () => string;
  write: (address: string, push: boolean) => void;
  /** Tells when the visitor goes back or forward. Returns the way to stop. */
  listen: (change: () => void) => () => void;
  /** The shortlist, as addresses of entries. */
  kept: () => string[];
  keep: (slugs: string[]) => void;
  /** A link others can open. null: nobody else can get here, because the page lies on a disk. */
  link: ((address: string) => string) | null;
  /** Where the page is scrolled to, and going there. */
  scroll: (to?: number) => number;
  copy: (text: string) => void;
  print: () => void;
  /** 1 in a file of its own, 2 inside another page. */
  level: 1 | 2;
};
export type Mounted = {
  update: (page: PortalPage) => void;
  go: (address: string) => void;
  address: () => string;
  /** Before a print and after it. */
  paper: (on: boolean) => void;
  destroy: () => void;
};
export type Parts = { createPortal: typeof createPortal; createViews: typeof createViews };

export function mountPortal(make: Parts, host: HTMLElement, first: PortalPage, port: Port): Mounted {
  let page = first;
  let portal: Portal = make.createPortal(page.data);
  let views: Views = make.createViews(portal, page.labels, page.options, port.level);
  const rowsOf = (slugs: readonly string[]) => slugs.map((slug) => portal.slugs.indexOf(slug)).filter((row) => row >= 0);
  let state: State = { query: portal.parse(port.read()), kept: rowsOf(port.kept()), open: false, more: [], local: !port.link };
  const places = new Map<string, number>();
  let left = -1;
  let waiting = 0;
  let resting: ReturnType<typeof setTimeout> | undefined;

  /* Drawing */

  const keyOf = (node: Node | null) => (node instanceof Element ? node.getAttribute("data-key") : null);
  const active = () => (host.getRootNode() as Document | ShadowRoot).activeElement;
  /** Makes the live nodes look like the new ones. */
  const adapt = (live: Element | DocumentFragment, next: Element | DocumentFragment) => {
    const keyed = new Map([...live.childNodes].flatMap((node) => (keyOf(node) ? [[keyOf(node), node] as const] : [])));
    let cursor = live.firstChild;
    for (const child of [...next.childNodes]) {
      const key = keyOf(child);
      const match = key ? keyed.get(key) : cursor && !keyOf(cursor) && cursor.nodeName === child.nodeName ? cursor : undefined;
      if (!match || match.nodeName !== child.nodeName) {
        live.insertBefore(child, cursor);
        continue;
      }
      if (match === cursor) cursor = cursor.nextSibling;
      else live.insertBefore(match, cursor);
      if (match instanceof Element && child instanceof Element) dress(match, child);
      else if (match.nodeValue !== child.nodeValue) match.nodeValue = child.nodeValue;
    }
    while (cursor) {
      const rest = cursor.nextSibling;
      cursor.remove();
      cursor = rest;
    }
  };
  const dress = (live: Element, next: Element) => {
    for (const { name, value } of [...next.attributes]) if (live.getAttribute(name) !== value) live.setAttribute(name, value);
    for (const { name } of [...live.attributes]) if (!next.hasAttribute(name)) live.removeAttribute(name);
    if (live instanceof HTMLInputElement) {
      live.checked = next.hasAttribute("checked");
      const value = next.getAttribute("value") ?? "";
      if (live.value !== value && (live !== active() || live.type === "range")) live.value = value;
    }
    adapt(live, next);
    if (live instanceof HTMLSelectElement) live.value = next.querySelector("option[selected]")?.getAttribute("value") ?? "";
  };
  const draw = () => {
    waiting = 0;
    const had = active();
    const mine = had instanceof HTMLElement && had !== host && host.contains(had) ? had : null;
    // A template never loads the pictures in it, so nothing is fetched twice.
    const next = document.createElement("template");
    next.innerHTML = views.page(state);
    adapt(host, next.content);
    // What was pressed may have moved or be gone, like a filter that was taken off. Then the keyboard goes on at the results.
    if (mine && active() !== mine) (host.contains(mine) ? mine : host.querySelector<HTMLElement>("[data-focus], .count"))?.focus({ preventScroll: true });
    edge();
    if (port.level === 1) document.title = name();
  };
  /** A table that goes on behind its edge says so there. */
  const edge = () => {
    for (const frame of host.querySelectorAll<HTMLElement>(".frame")) frame.toggleAttribute("data-more", frame.scrollWidth - frame.clientWidth - Math.abs(frame.scrollLeft) > 3);
  };
  /** What stands in the tab, in the history and on a bookmark: the open entry first. */
  const name = () => {
    const { entry, list } = state.query;
    const { title } = page.options;
    return entry >= 0 ? `${views.titleOf(entry)} | ${title}` : list ? `${page.labels.shortlist} | ${title}` : title;
  };
  const dressHost = () => {
    const { look, scheme } = page.options;
    host.lang = page.data.lang;
    host.dir = page.data.rtl ? "rtl" : "ltr";
    host.dataset.look = look;
    host.dataset.scheme = scheme;
  };

  /* Moving around */

  /** Whether another page is open: an entry, the shortlist or the results. */
  const turned = (before: Query, query: Query) => query.entry !== before.entry || (query.list === null) !== (before.list === null);
  /** `push` makes it a step that "Back" undoes. A tick, an order and a layout are steps, typing and dragging are none. */
  const show = (query: Query, push: boolean) => {
    const before = state.query;
    const away = turned(before, query);
    const address = portal.address(query);
    if (away) {
      places.set(portal.address(before), port.scroll());
      if (before.entry >= 0) left = before.entry;
    }
    state = { ...state, query, open: away ? false : state.open };
    port.write(address, (push || away) && address !== portal.address(before));
    if (away) arrive();
    else waiting ||= requestAnimationFrame(draw);
  };
  /** After a change of page: the right place on it, and the keyboard where the eye is. */
  const arrive = () => {
    draw();
    const { entry, list } = state.query;
    const back = entry < 0 && list === null;
    port.scroll(back ? (places.get(portal.address(state.query)) ?? 0) : 0);
    const focus = back ? host.querySelector<HTMLElement>(`a[data-row="${left}"]`) : host.querySelector<HTMLElement>("[data-focus]");
    focus?.focus({ preventScroll: true });
  };
  const keep = (rows: number[]) => {
    const own = state.query.list !== null && state.query.list.length === state.kept.length && state.query.list.every((row) => state.kept.includes(row));
    state = { ...state, kept: rows, query: own ? { ...state.query, list: rows } : state.query };
    port.keep(rows.map((row) => portal.slugs[row]));
    if (own) port.write(portal.address(state.query), false);
    draw();
  };
  /** Where the results begin, for the eye and for the keyboard. */
  const top = () => {
    // Not the bar around the number: on a phone that is only a name, without a place on the page.
    const count = host.querySelector<HTMLElement>(".count");
    if (!count) return;
    port.scroll(count.getBoundingClientRect().top - host.getBoundingClientRect().top - 12);
    count.focus({ preventScroll: true });
  };
  /** A button says for a moment that it has done its work. */
  const done = (button: Element) => {
    const words = button.querySelector("span");
    if (words) words.textContent = page.labels.copied;
    button.setAttribute("data-done", "");
    clearTimeout(resting);
    resting = setTimeout(draw, 1800);
  };

  /* Listening */

  const click = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>("a[data-go]");
    if (link) {
      if (port.level === 1 && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
      event.preventDefault();
      const how = link.dataset.go;
      show(portal.parse(link.getAttribute("href") ?? ""), true);
      if (how === "top") {
        draw();
        top();
      }
      return;
    }
    const button = event.target.closest<HTMLElement>("button[data-act]");
    if (!button) return;
    const { query, kept } = state;
    const listed = query.entry >= 0 ? [query.entry] : (query.list ?? []);
    const row = Number(button.dataset.row);
    switch (button.dataset.act) {
      case "keep":
        return keep(kept.includes(row) ? kept.filter((one) => one !== row) : [...kept, row]);
      case "keepall":
        return keep([...new Set([...kept, ...listed])]);
      case "empty":
        return keep([]);
      case "open":
        state = { ...state, open: !state.open };
        return draw();
      case "fold":
        state = { ...state, open: false };
        draw();
        return top();
      case "more": {
        const key = button.dataset.of ?? "";
        state = { ...state, more: state.more.includes(key) ? state.more.filter((one) => one !== key) : [...state.more, key] };
        return draw();
      }
      case "print":
        return port.print();
      case "text":
        port.copy(views.text(listed));
        return done(button);
      case "link":
        if (port.link) port.copy(port.link(portal.address(query.entry >= 0 ? { ...portal.blank(), entry: query.entry } : query)));
        return done(button);
    }
  };
  /** Any change of a filter leads back to the results. */
  const results = (query: Query): Query => ({ ...query, entry: -1, list: null, page: 1 });
  const setLimit = (field: HTMLInputElement, key: string) => {
    const extent = portal.extents.find(({ column }) => column.key === key);
    if (!extent) return;
    // A handle gives a number, a field what is written in it.
    const value = field.type === "range" ? Number(field.value) : portal.read(field.value, extent.column);
    const [low, high] = state.query.ranges[key] ?? [null, null];
    if (field.dataset.end === "low") {
      const next = value === null ? null : Math.min(value, high ?? extent.high);
      show(portal.limit(results(state.query), key, next, high), false);
    } else {
      const next = value === null ? null : Math.max(value, low ?? extent.low);
      show(portal.limit(results(state.query), key, low, next), false);
    }
  };
  const input = (event: Event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement)) return;
    const { act, pick, range, limit } = field.dataset;
    if (act === "words") show({ ...results(state.query), words: field.value }, false);
    else if (pick) show(portal.pick(state.query, pick, field.value), true);
    else if (range) setLimit(field, range);
    // A date is one with the first digit of its year already. So its field is left alone until it is finished.
    else if (limit && field.type === "date") setLimit(field, limit);
  };
  const change = (event: Event) => {
    const field = event.target;
    if (field instanceof HTMLSelectElement) show({ ...state.query, sort: field.value, page: 1 }, true);
    if (field instanceof HTMLInputElement && field.type === "number" && field.dataset.limit) {
      setLimit(field, field.dataset.limit);
      cancelAnimationFrame(waiting);
      draw();
      // The field shows what counts, also when more was asked than there is.
      field.value = field.getAttribute("value") ?? "";
    }
  };
  /** A date does so as soon as its field is left. */
  const leave = (event: Event) => {
    if (event.target instanceof HTMLInputElement && event.target.type === "date") waiting ||= requestAnimationFrame(draw);
  };
  const press = (event: KeyboardEvent) => {
    const target = event.composedPath()[0];
    const writing = target instanceof Element && target.matches("input:not([type=checkbox], [type=range]), select, textarea");
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    const { query } = state;
    if (event.key === "/" && !writing) host.querySelector<HTMLElement>("#q")?.focus();
    else if (event.key === "Escape" && (query.entry >= 0 || query.list) && !writing) show({ ...query, entry: -1, list: null }, false);
    else if (/^Arrow(Left|Right)$/.test(event.key) && query.entry >= 0 && !writing) {
      const ahead = (event.key === "ArrowRight") !== page.data.rtl;
      host.querySelector<HTMLElement>(`.steps a[rel="${ahead ? "next" : "prev"}"]`)?.click();
    } else return;
    event.preventDefault();
  };
  const travel = () => {
    const before = state.query;
    if (before.entry >= 0) left = before.entry;
    state = { ...state, query: portal.parse(port.read()) };
    // A filter that is taken back changes the results in front of the visitor. Eye and keyboard stay where they are.
    if (turned(before, state.query)) arrive();
    else draw();
  };

  dressHost();
  draw();
  const keys = port.level === 1 ? document : host;
  host.addEventListener("click", click);
  host.addEventListener("input", input);
  host.addEventListener("change", change);
  host.addEventListener("focusout", leave);
  host.addEventListener("scroll", edge, true);
  keys.addEventListener("keydown", press as EventListener);
  const stop = port.listen(travel);
  const watcher = new ResizeObserver(edge);
  watcher.observe(host);

  return {
    update(next) {
      const address = portal.address(state.query);
      const slugs = port.kept();
      page = next;
      portal = make.createPortal(page.data);
      views = make.createViews(portal, page.labels, page.options, port.level);
      state = { ...state, query: portal.parse(address), kept: rowsOf(slugs) };
      dressHost();
      draw();
      port.write(portal.address(state.query), false);
    },
    go(address) {
      show(portal.parse(address), false);
    },
    address: () => portal.address(state.query),
    paper(on) {
      state = { ...state, paper: on };
      draw();
    },
    destroy() {
      stop();
      watcher.disconnect();
      cancelAnimationFrame(waiting);
      clearTimeout(resting);
      host.removeEventListener("click", click);
      host.removeEventListener("input", input);
      host.removeEventListener("change", change);
      host.removeEventListener("focusout", leave);
      host.removeEventListener("scroll", edge, true);
      keys.removeEventListener("keydown", press as EventListener);
    },
  };
}

/** Starts the page in its own file. */
export function startPortal(make: Parts & { mountPortal: typeof mountPortal }, page: PortalPage): void {
  const host = document.getElementById("portal");
  if (!host) return;
  const shelf = `portal ${page.data.id}`;
  // Some browsers keep nothing for files opened from a disk. Then it lasts as long as the page.
  let memory: string[] = [];
  let here = location.hash;
  // While a handle is dragged the address changes many times a second, and after some hundred times
  // browsers do not listen any more. So it is written at once, and then four times a second at most.
  let late: ReturnType<typeof setTimeout> | undefined;
  let last = 0;
  const post = (push: boolean) => {
    clearTimeout(late);
    late = undefined;
    last = Date.now();
    const address = here || location.pathname + location.search;
    try {
      if (push) history.pushState(null, "", address);
      else history.replaceState(null, "", address);
    } catch {}
  };
  const mounted = make.mountPortal(make, host, page, {
    read: () => here,
    write(address, push) {
      // What still waits belongs to the view that is left now.
      if (push && late) post(false);
      here = address;
      if (push || (!late && Date.now() - last > 250)) post(push);
      else late ??= setTimeout(() => post(false), 250);
    },
    listen(change) {
      const back = () => {
        clearTimeout(late);
        late = undefined;
        here = location.hash;
        change();
      };
      addEventListener("popstate", back);
      return () => removeEventListener("popstate", back);
    },
    kept() {
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(shelf) ?? "null");
        if (Array.isArray(stored)) memory = stored.map(String);
      } catch {}
      return memory;
    },
    keep(slugs) {
      memory = slugs;
      try {
        localStorage.setItem(shelf, JSON.stringify(slugs));
      } catch {}
    },
    link: /^http/.test(location.protocol) ? (address) => location.href.replace(/#.*$/, "") + address : null,
    scroll(to) {
      if (to !== undefined) window.scrollTo(0, to);
      return window.scrollY;
    },
    copy(text) {
      const byHand = () => {
        const before = document.activeElement;
        const field = document.createElement("textarea");
        field.value = text;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.append(field);
        field.select();
        document.execCommand("copy");
        field.remove();
        if (before instanceof HTMLElement) before.focus({ preventScroll: true });
      };
      if (navigator.clipboard) navigator.clipboard.writeText(text).catch(byHand);
      else byHand();
    },
    print: () => window.print(),
    level: 1,
  });
  // The same page in another tab has one shortlist with this one.
  addEventListener("storage", ({ key }) => {
    if (key === shelf) mounted.update(page);
  });
  addEventListener("beforeprint", () => mounted.paper(true));
  addEventListener("afterprint", () => mounted.paper(false));
}

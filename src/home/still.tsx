"use client";
// The first view of the finished page, drawn by its own functions. It is in the
// markup already, so there is something to see before the file has been written
// and whenever the frame that runs it is out of sight.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "@/portal/core";
import { colours, sheetFor } from "@/portal/style";
import type { PortalPage } from "@/portal/types";
import { createViews } from "@/portal/views";

function draw({ data, labels, options }: PortalPage): string {
  const portal = createPortal(data);
  const views = createViews(portal, labels, { ...options, pageSize: 6 }, 2);
  const page = views.page({ query: portal.blank(), kept: [], open: false, more: [] });
  return `<style>${colours(options, data.lang)}${sheetFor(options.look)}</style><div class="dp" lang="${data.lang}" dir="${data.rtl ? "rtl" : "ltr"}" data-look="${options.look}" data-scheme="${options.scheme}">${page}</div>`;
}

export function Still({ page }: { page: PortalPage }) {
  const markup = useMemo(() => draw(page), [page]);
  const [first] = useState(markup);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = box.current?.firstElementChild;
    if (host) (host.shadowRoot ?? host.attachShadow({ mode: "open" })).innerHTML = markup;
  }, [markup]);
  // A shadow root, so the style of the finished page stays inside it.
  // biome-ignore lint/security/noDangerouslySetInnerHtml: our own page, and everything a table puts into it has been made harmless
  return <div ref={box} className="finished-still" inert suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `<div><template shadowrootmode="open">${first}</template></div>` }} />;
}

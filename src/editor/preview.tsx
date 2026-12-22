"use client";
// The page as visitors will get it. It is the finished program itself, running
// in a shadow root, so neither side can spoil the style of the other.
import { Maximize2, Monitor, Smartphone, Tablet, X } from "lucide-react";
import { useTheme } from "next-themes";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { copy, fileName, isWriting, toast } from "@/kit";
import { createPortal } from "@/portal/core";
import { type Mounted, mountPortal } from "@/portal/mount";
import { colours, sheetFor } from "@/portal/style";
import type { PortalPage } from "@/portal/types";
import { createViews } from "@/portal/views";
import { printPage } from "./print";
import type { Bench } from "./use-project";
import "./preview.css";

export type Device = "desktop" | "tablet" | "phone";
const devices = [
  { id: "desktop", name: "Desktop preview", Icon: Monitor },
  { id: "tablet", name: "Tablet preview", Icon: Tablet },
  { id: "phone", name: "Mobile preview", Icon: Smartphone },
] as const;

export type Screen = {
  /** Puts the keyboard into the search field of the page. */
  search: () => void;
};
type Props = {
  bench: Bench;
  /** The column whose places light up. */
  lit: number | null;
  device: Device;
  onDevice: (device: Device) => void;
  whole: boolean;
  onWhole: (whole: boolean) => void;
  screen: RefObject<Screen | null>;
};

export function Preview({ bench, lit, device, onDevice, whole, onWhole, screen }: Props) {
  const { page, start, write } = bench;
  const { resolvedTheme } = useTheme();
  const [address, setAddress] = useState("");
  const seat = useRef<HTMLDivElement>(null);
  const large = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const live = useRef<{ mounted: Mounted; host: HTMLElement; style: HTMLStyleElement; glow: HTMLStyleElement; root: ShadowRoot } | null>(null);
  const name = fileName(page.options.title, "html");

  // "Follow the device" follows the switch of this app here, so both themes can be tried.
  const shown = useMemo<PortalPage>(() => (page.options.scheme === "auto" ? { ...page, options: { ...page.options, scheme: resolvedTheme === "dark" ? "dark" : "light" } } : page), [page, resolvedTheme]);
  const now = useRef({ shown, name, write });
  useEffect(() => {
    now.current = { shown, name, write };
  });

  useEffect(() => {
    const place = seat.current;
    if (!place) return;
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    const glow = document.createElement("style");
    const sheet = document.createElement("div");
    sheet.className = "dp";
    root.append(style, glow, sheet);
    place.append(host);
    const { data, options } = now.current.shown;
    style.textContent = colours(options, data.lang) + sheetFor(options.look);
    // Letters typed into the page are no shortcuts of the editor.
    host.addEventListener("keydown", (event) => {
      if (isWriting(event.composedPath()[0]) && !event.ctrlKey && !event.metaKey) event.stopPropagation();
    });
    let here = "";
    let kept: string[] = [];
    const mounted = mountPortal({ createPortal, createViews }, sheet, now.current.shown, {
      read: () => here,
      write(next) {
        here = next;
        setAddress(next);
      },
      listen: () => () => undefined,
      kept: () => kept,
      keep(slugs) {
        kept = slugs;
      },
      link: (next) => now.current.name + next,
      scroll(to) {
        const box = host.parentElement;
        if (!box) return 0;
        if (to !== undefined) box.scrollTop = to;
        return box.scrollTop;
      },
      copy: (text) => void copy(text),
      print() {
        now.current
          .write()
          .then(({ html }) => printPage(html, here))
          .catch(() => toast.error(t("This page could not be printed here. Download it and print it from there.")));
      },
      level: 2,
    });
    live.current = { mounted, host, style, glow, root };
    screen.current = {
      search() {
        root.querySelector<HTMLInputElement>("#q")?.focus();
      },
    };
    return () => {
      mounted.destroy();
      host.remove();
      live.current = null;
      screen.current = null;
    };
  }, [screen]);

  useEffect(() => {
    if (!live.current) return;
    live.current.style.textContent = colours(shown.options, shown.data.lang) + sheetFor(shown.options.look);
    live.current.mounted.update(shown);
  }, [shown]);
  useEffect(() => {
    if (start) live.current?.mounted.go(start);
  }, [start]);
  useEffect(() => {
    if (live.current) live.current.glow.textContent = lit === null ? "" : `.dp [data-c="${lit}"]{outline:3px solid var(--tab);outline-offset:3px;background-color:var(--mark);color:var(--ink)}`;
  }, [lit]);

  // The same page moves over into the large window and back, with everything typed into it.
  useEffect(() => {
    const { host } = live.current ?? {};
    if (!host) return;
    if (whole) {
      if (!dialog.current?.open) dialog.current?.showModal();
      large.current?.append(host);
    } else {
      seat.current?.append(host);
      if (dialog.current?.open) dialog.current.close();
    }
  }, [whole]);

  return (
    <div className="stage" data-user-content="">
      <div className="stage-bar">
        <p className="stage-address" translate="no" title={name + address}>
          {name}
          <b>{address}</b>
        </p>
        <fieldset className="stage-sizes" aria-label={t("Width of the preview")}>
          {devices.map(({ id, name: label, Icon }) => (
            <button key={id} type="button" aria-label={t(label)} title={t(label)} aria-pressed={device === id} onClick={() => onDevice(id)}>
              <Icon size={19} aria-hidden="true" />
            </button>
          ))}
        </fieldset>
        <button type="button" className="stage-whole" aria-label={t("Preview site")} title={t("Preview site")} onClick={() => onWhole(true)}>
          <Maximize2 size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="stage-floor">
        <div className="stage-seat" ref={seat} data-device={device} />
      </div>
      <dialog className="whole" ref={dialog} aria-label={t("Preview site")} onClose={() => onWhole(false)}>
        <div className="whole-bar">
          <p className="stage-address" translate="no">
            {name}
            <b>{address}</b>
          </p>
          <button type="button" onClick={() => onWhole(false)}>
            <X size={19} aria-hidden="true" />
            {t("Close preview")}
          </button>
        </div>
        <div className="whole-seat" ref={large} />
      </dialog>
    </div>
  );
}

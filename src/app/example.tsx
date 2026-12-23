"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "../use-locale";
import { defaults, generate, sample } from "../tool/catalog";

// Use the same localized directory as the editor instead of showing English
// inside the static screenshot. The surrounding link handles all interaction.
export function Example({ children, title }: { children: React.ReactNode; title: string }) {
  const lang = useLocale();
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const preview = frame.current;
    const stage = preview?.parentElement;
    if (!preview || !stage) return;
    const resize = new ResizeObserver(() => {
      const factor = Math.min(stage.clientWidth / 1154, stage.clientHeight / 974);
      preview.style.transform = `translate(-50%, -50%) scale(${factor * 0.84})`;
    });
    resize.observe(stage);
    return () => resize.disconnect();
  }, [lang]);
  if (lang === "en") return children;
  return (
    <iframe
      ref={frame}
      width={1154}
      height={974}
      title={title}
      inert
      sandbox="allow-scripts"
      srcDoc={generate(sample, defaults(sample))}
    />
  );
}

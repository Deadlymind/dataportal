// Some buttons go away with what they did, like "Use sample data". A browser
// then starts again at the top of the page. Here the keyboard goes on at the
// next thing to press in the same part of the page.
import { useEffect, useRef } from "react";

/** No fields for text: on a phone they would bring up the keys. */
const pressed = "a[href], button:not(:disabled), select, summary, input:is([type=checkbox], [type=radio]):not(:disabled)";

export function useHeldPlace(): void {
  /** What had the keyboard last, and everything around it. */
  const path = useRef<Element[]>([]);
  useEffect(() => {
    const come = ({ target }: FocusEvent) => {
      path.current = [];
      for (let one = target instanceof Element ? target : null; one; one = one.parentElement) path.current.push(one);
    };
    // Whoever leaves by himself, for example with a click into the empty, is not brought back.
    const leave = () =>
      requestAnimationFrame(() => {
        if (path.current[0]?.isConnected && document.activeElement === document.body) path.current = [];
      });
    document.addEventListener("focusin", come);
    document.addEventListener("focusout", leave);
    return () => {
      document.removeEventListener("focusin", come);
      document.removeEventListener("focusout", leave);
    };
  }, []);
  // After every change of the page.
  useEffect(() => {
    const [last, ...around] = path.current;
    if (!last || last.isConnected || document.activeElement !== document.body) return;
    const part = around.find((one) => one.isConnected && one !== document.body && one.querySelector(pressed));
    part?.querySelector<HTMLElement>(pressed)?.focus({ preventScroll: true });
  });
}

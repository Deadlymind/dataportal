import type { Portal } from "@/portal/core";

/** A text with the searched words marked, as in the finished page. */
export function Marked({ text, words, portal }: { text: string; words: readonly string[]; portal: Portal }) {
  const found = portal.find(text, words);
  if (!found.length) return text;
  return (
    <>
      {found.map(([from, to], at) => (
        <span key={from}>
          {text.slice(at ? found[at - 1][1] : 0, from)}
          <mark>{text.slice(from, to)}</mark>
        </span>
      ))}
      {text.slice(found[found.length - 1][1])}
    </>
  );
}

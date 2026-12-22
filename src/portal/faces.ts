// Which letters a page is set in. The two typefaces of this site have the Latin
// alphabet, so every other script gets a companion that was drawn for it and
// nothing is left to what a device happens to have. Only Chinese, Japanese and
// Korean come from the device: their files are too heavy to travel along.

export type Face = {
  name: string;
  /** Where the app keeps its own copy. In the finished file the name is enough. */
  variable?: string;
};
const slab: Face = { name: "Montagu Slab", variable: "--face-slab" };
const canada: Face = { name: "Radio Canada Big", variable: "--face-canada" };
const bitter: Face = { name: "Bitter", variable: "--font-bitter" };
const onest: Face = { name: "Onest", variable: "--font-onest" };
/** Arabic, Bengali and Devanagari. */
const script: Face = { name: "Loadout Script" };

/** The typefaces for a page in this language. A letter comes from the first one that has it. */
export function facesFor(lang: string): { headings: readonly Face[]; text: readonly Face[] } {
  const cyrillic = /^(ru|uk)\b/.test(lang);
  return {
    headings: cyrillic ? [bitter, script] : [slab, bitter, script],
    text: cyrillic || /^vi\b/.test(lang) ? [onest, script] : [canada, onest, script],
  };
}

const installed: Record<string, string> = {
  ja: '"Hiragino Kaku Gothic ProN","Yu Gothic UI",Meiryo,"Noto Sans JP",sans-serif',
  ko: '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif',
  zh: '"PingFang SC","Microsoft YaHei UI","Noto Sans SC",sans-serif',
};

/** The same as lists for a style sheet. `own` is false when the page goes without our typefaces. */
export function stacks(lang: string, own: boolean): { serif: string; sans: string } {
  const { headings, text } = facesFor(lang);
  const list = (faces: readonly Face[]) => (own ? faces.map(({ name, variable }) => `${variable ? `var(${variable},"${name}")` : `"${name}"`},`).join("") : "");
  const last = installed[lang.slice(0, 2)];
  return {
    serif: `${list(headings)}Rockwell,"Roboto Slab","Bookman Old Style",Georgia,${last ?? "serif"}`,
    sans: `${list(text)}"Segoe UI",system-ui,-apple-system,${last ?? "sans-serif"}`,
  };
}

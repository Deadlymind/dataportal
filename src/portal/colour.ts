// Colours that stay readable, whichever ones somebody picks.
type Rgb = [number, number, number];

export const isColour = (text: string): boolean => /^#[0-9a-f]{6}$/i.test(text);
const read = (hex: string): Rgb => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const write = (parts: readonly number[]) => `#${parts.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;

export const mix = (one: string, two: string, share: number): string => {
  const other = read(two);
  return write(read(one).map((part, at) => part + (other[at] - part) * share));
};
const light = (hex: string): number => {
  const [r, g, b] = read(hex).map((part) => {
    const value = part / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Contrast as WCAG counts it, from 1 to 21. */
export const contrast = (one: string, two: string): number => {
  const [low, high] = [light(one), light(two)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
};
/** The colour itself, or the nearest shade of it that can be read on all these grounds. */
export function readable(colour: string, grounds: readonly string[], want = 4.5): string {
  const good = (shade: string) => grounds.every((ground) => contrast(shade, ground) >= want);
  for (let share = 0; share <= 1; share += 0.04) {
    for (const end of light(grounds[0]) > 0.3 ? ["#000000", "#ffffff"] : ["#ffffff", "#000000"]) {
      const shade = mix(colour, end, share);
      if (good(shade)) return shade;
    }
  }
  return light(grounds[0]) > 0.3 ? "#000000" : "#ffffff";
}
/** Dark or light writing for a coloured area, tinted with it. */
export const inkOn = (ground: string): string => {
  const pale = mix(ground, "#ffffff", 0.95);
  const deep = mix(ground, "#000000", 0.85);
  return contrast(pale, ground) >= contrast(deep, ground) ? pale : deep;
};

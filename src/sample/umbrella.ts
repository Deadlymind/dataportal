// Draws the umbrellas of the sample museum. Every drawing is made from what the
// row says: the kind, one or two colours, the pattern and the damage.

export type Kind = "stick" | "folding" | "parasol" | "storm" | "child" | "cane" | "dome" | "paper";
export type Damage = "whole" | "rib" | "inside" | "holes";
export type Pattern = "plain" | "panels" | "dots" | "band" | "edge" | "daisies" | "crane" | "frog" | "duck" | "dragon" | "ladybird" | "whale" | "cat" | "fox" | "leaf";
export type Art = {
  kind: Kind;
  /** Colour of the paper behind it. */
  ground: string;
  a: string;
  b: string;
  pattern: Pattern;
  damage: Damage;
  /** Degrees it leans. */
  lean: number;
};
type Point = [x: number, y: number];

const wood = "#8c5a33";
const steel = "#38424a";
const round = (value: number) => Math.round(value * 10) / 10;
const at = ([x, y]: Point) => `${round(x)} ${round(y)}`;

/** Mixes a colour with white (positive) or a dark teal (negative). */
export function tone(hex: string, amount: number): string {
  const target = amount > 0 ? [255, 255, 255] : [6, 26, 30];
  const share = Math.min(1, Math.abs(amount));
  const parts = [1, 3, 5].map((from, index) => {
    const value = Number.parseInt(hex.slice(from, from + 2), 16);
    return Math.round(value + (target[index] - value) * share)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${parts.join("")}`;
}

type Shape = { cx: number; top: number; wide: number; high: number; dip: number; panels: number; sag: number };

/** A point on the cloth: `turn` runs from -90 (left) to 90 (right), `down` from 0 (tip) to 90 (rim). */
function cloth({ cx, top, wide, high, dip }: Shape, turn: number, down: number): Point {
  const t = (turn * Math.PI) / 180;
  const d = (down * Math.PI) / 180;
  return [cx + wide * Math.sin(t) * Math.sin(d), top + high * (1 - Math.cos(d)) + dip * Math.cos(t) * Math.sin(d)];
}
/** The curve of a rib from the tip to the rim, without its start. */
function rib(shape: Shape, turn: number, back = false): string {
  const t = (turn * Math.PI) / 180;
  const k = 0.5523;
  const tip: Point = [shape.cx, shape.top];
  const rim = cloth(shape, turn, 90);
  const first: Point = [tip[0] + k * shape.wide * Math.sin(t), tip[1] + k * shape.dip * Math.cos(t)];
  const second: Point = [rim[0], rim[1] - k * shape.high];
  return back ? `C${at(second)} ${at(first)} ${at(tip)}` : `C${at(first)} ${at(second)} ${at(rim)}`;
}
const turns = (panels: number) => Array.from({ length: panels + 1 }, (_, index) => -90 + (180 / panels) * index);

/** The hem between two ribs, drawn up a little as cloth under tension is. */
function hem(shape: Shape, from: number, to: number, down = 90): string {
  const a = cloth(shape, from, down);
  const b = cloth(shape, to, down);
  const middle = cloth(shape, (from + to) / 2, down);
  const pull = shape.sag * (0.35 + 0.65 * Math.cos((((from + to) / 2) * Math.PI) / 180));
  return `Q${at([(a[0] + b[0]) / 2, middle[1] - pull])} ${at(b)}`;
}

function spots(shape: Shape, colour: string, size: number, daisies = false): string {
  const rows: [down: number, turns: number[]][] = [
    [30, [-50, 40]],
    [52, [-72, -24, 18, 62]],
    [72, [-60, -30, 2, 34, 64]],
  ];
  return rows
    .flatMap(([down, list]) =>
      list.map((turn) => {
        const [x, y] = cloth(shape, turn, down);
        const flat = 0.45 + 0.55 * Math.cos((turn * Math.PI) / 180);
        if (!daisies) return `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(size * flat)}" ry="${size}" fill="${colour}"/>`;
        const petals = Array.from({ length: 6 }, (_, index) => {
          const angle = (index * Math.PI) / 3;
          return `<circle cx="${round(x + Math.cos(angle) * size * 0.72 * flat)}" cy="${round(y + Math.sin(angle) * size * 0.72)}" r="${round(size * 0.44)}" fill="${colour}"/>`;
        });
        return `${petals.join("")}<circle cx="${round(x)}" cy="${round(y)}" r="${round(size * 0.42)}" fill="#d99a1c"/>`;
      }),
    )
    .join("");
}

/** A ring of colour around the cloth, between two heights. */
function ring(shape: Shape, from: number, to: number, colour: string, scalloped = false): string {
  const list = turns(shape.panels);
  const steps = Array.from({ length: 19 }, (_, index) => -90 + index * 10);
  const upper = steps.map((turn) => at(cloth(shape, turn, from)));
  if (!scalloped) return `<path d="M${upper.join("L")}L${steps.map((turn) => at(cloth(shape, turn, to))).reverse().join("L")}Z" fill="${colour}"/>`;
  const lower = list.slice(1).map((turn, index) => hem(shape, list[index], turn));
  const inner = list.slice(1).map((turn, index) => hem(shape, turn, list[index], from)).reverse();
  return `<path d="M${at(cloth(shape, -90, 90))}${lower.join("")}L${at(cloth(shape, 90, from))}${inner.join("")}Z" fill="${colour}"/>`;
}

function holes(shape: Shape, ground: string): string {
  const places: [turn: number, down: number, size: number][] = [
    [-34, 58, 8],
    [26, 40, 5.5],
    [44, 70, 7],
  ];
  return places
    .map(([turn, down, size]) => {
      const [x, y] = cloth(shape, turn, down);
      const corners = [0, 1, 2, 3, 4, 5, 6].map((step) => {
        const angle = (step / 7) * Math.PI * 2;
        const reach = size * (step % 2 ? 0.72 : 1.12);
        return at([x + Math.cos(angle) * reach, y + Math.sin(angle) * reach]);
      });
      return `<path d="M${corners.join("L")}Z" fill="${ground}"/>`;
    })
    .join("");
}

/** The open cloth with its panels, pattern and damage. */
function canopy(shape: Shape, art: Art, clear = false): string {
  const list = turns(shape.panels);
  const parts: string[] = [];
  const broken = art.damage === "rib";
  for (let index = 0; index < shape.panels; index += 1) {
    const middle = (list[index] + list[index + 1]) / 2;
    const own = art.pattern === "panels" && index % 2 ? art.b : art.a;
    const light = -Math.sin((middle * Math.PI) / 180) * 0.17 - (index % 2 ? 0.035 : 0);
    const fill = clear ? `fill="#ffffff" fill-opacity="${round((index % 2 ? 0.42 : 0.62) * 100) / 100}"` : `fill="${tone(own, light)}"`;
    if (broken && index === shape.panels - 1) {
      // The last rib has snapped: its cloth hangs down and the bare wire sticks out.
      const start = cloth(shape, list[index], 90);
      const end = cloth(shape, list[index + 1], 90);
      const hang: Point = [end[0] - 10, end[1] + 27];
      parts.push(`<path d="M${at([shape.cx, shape.top])}${rib(shape, list[index])}Q${at([(start[0] + hang[0]) / 2 + 2, start[1] + 2])} ${at(hang)}C${at([end[0] + 5, end[1] - 14])} ${at([shape.cx + shape.wide * 0.56, shape.top + 3])} ${at([shape.cx, shape.top])}Z" ${fill}/>`);
      parts.push(`<path d="M${at([end[0] - 15, end[1] - 26])}L${at([end[0] + 9, end[1] - 8])}" stroke="${steel}" stroke-width="2.4" stroke-linecap="round"/>`);
      continue;
    }
    parts.push(`<path d="M${at([shape.cx, shape.top])}${rib(shape, list[index])}${hem(shape, list[index], list[index + 1])}${rib(shape, list[index + 1], true)}Z" ${fill}/>`);
  }
  if (art.pattern === "dots" || art.pattern === "ladybird") parts.push(spots(shape, art.b, art.pattern === "ladybird" ? 9 : 5.5));
  if (art.pattern === "daisies") parts.push(spots(shape, art.b, 8, true));
  if (art.pattern === "band") parts.push(ring(shape, 56, 72, art.b));
  if (art.pattern === "edge" || clear) parts.push(ring(shape, clear ? 82 : 78, 90, art.b, true));
  if (!clear) {
    for (const turn of list.slice(1, broken ? -2 : -1)) parts.push(`<path d="M${at([shape.cx, shape.top])}${rib(shape, turn)}" fill="none" stroke="${tone(art.a, -0.32)}" stroke-width="1.1" stroke-opacity=".55"/>`);
  } else {
    for (const turn of list) parts.push(`<path d="M${at([shape.cx, shape.top])}${rib(shape, turn)}" fill="none" stroke="#7f959b" stroke-width="1.5"/>`);
  }
  // Small caps on the ends of the ribs.
  for (const turn of broken ? list.slice(0, -1) : list) {
    const [x, y] = cloth(shape, turn, 90);
    parts.push(`<circle cx="${round(x)}" cy="${round(y + 1)}" r="2" fill="${steel}"/>`);
  }
  if (art.damage === "holes") parts.push(holes(shape, clear ? tone(art.ground, -0.12) : art.ground));
  return parts.join("");
}

/** Blown inside out: the cloth is a bowl and the ribs point up. */
function inverted(shape: Shape, art: Art): string {
  const bowl: Shape = { ...shape, top: shape.top + shape.high * 0.98, high: -shape.high * 0.86, dip: 12, sag: -shape.sag * 0.8 };
  const list = turns(shape.panels);
  const rim = (turn: number, back: boolean) => {
    const [x, y] = cloth(bowl, turn, 90);
    return [x, back ? y - 2 * bowl.dip * Math.cos((turn * Math.PI) / 180) : y] as Point;
  };
  const inside = `<path d="M${list.map((turn) => at(rim(turn, true))).join("L")}L${list.map((turn) => at(rim(turn, false))).reverse().join("L")}Z" fill="${tone(art.a, -0.42)}"/>`;
  const wires = list.map((turn) => {
    const [x, y] = rim(turn, false);
    return `<path d="M${at([x, y + 4])}L${at([x + Math.sin((turn * Math.PI) / 180) * 5, y - 9])}" stroke="${steel}" stroke-width="2.2" stroke-linecap="round"/>`;
  });
  return `${inside}${canopy(bowl, { ...art, damage: "whole" })}${wires.join("")}`;
}

const line = (path: string, colour: string, width: number) => `<path d="${path}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const crook = (x: number, from: number, to: number, reach: number, colour: string, width: number) => line(`M${x} ${from}V${to}a${reach} ${reach} 0 0 1-${2 * reach} 0v-5`, colour, width);

/** Eyes, ears and beaks of the children's umbrellas, before and after the cloth. */
function animal(shape: Shape, art: Art): [behind: string, front: string] {
  const { cx, top } = shape;
  const eye = (x: number, y: number, size: number) => `<circle cx="${x}" cy="${y}" r="${size}" fill="#fff"/><circle cx="${x + 1}" cy="${y + 1}" r="${round(size * 0.5)}" fill="#10292c"/>`;
  switch (art.pattern) {
    case "frog":
      return [`<circle cx="${cx - 32}" cy="${top + 6}" r="17" fill="${tone(art.a, 0.1)}"/><circle cx="${cx + 32}" cy="${top + 6}" r="17" fill="${tone(art.a, -0.1)}"/>`, `${eye(cx - 32, top + 5, 9)}${eye(cx + 32, top + 5, 9)}${line(`M${cx - 27} ${top + 46}q27 17 54 0`, tone(art.a, -0.5), 4)}`];
    case "duck":
      return ["", `${eye(cx - 23, top + 34, 7)}${eye(cx + 23, top + 34, 7)}<path d="M${cx - 21} ${top + 52}q21-13 42 0q-21 17-42 0Z" fill="${art.b}"/>`];
    case "dragon":
      return [
        [-64, -39, -13, 13, 39, 64]
          .map((angle) => {
            const d = (angle * Math.PI) / 180;
            const x = cx + shape.wide * Math.sin(d);
            const y = top + shape.high * (1 - Math.cos(d));
            const out: Point = [Math.sin(d) * 0.9, -Math.cos(d)];
            const along: Point = [Math.cos(d), Math.sin(d) * 0.9];
            const corner = (side: number, reach: number) => at([x + along[0] * side + out[0] * reach, y + along[1] * side + out[1] * reach]);
            return `<path d="M${corner(-12, -6)}L${corner(0, 19)}L${corner(12, -6)}Z" fill="${art.b}"/>`;
          })
          .join(""),
        `${eye(cx - 24, top + 38, 7)}${eye(cx + 24, top + 38, 7)}${line(`M${cx - 22} ${top + 56}l9 5l9-5l9 5l9-5l8 5`, tone(art.a, -0.5), 3)}`,
      ];
    case "ladybird":
      return [`${line(`M${cx - 6} ${top + 4}q-8-22-21-23M${cx + 6} ${top + 4}q8-22 21-23`, art.b, 3.5)}<circle cx="${cx - 28}" cy="${top - 19}" r="4.5" fill="${art.b}"/><circle cx="${cx + 28}" cy="${top - 19}" r="4.5" fill="${art.b}"/>`, ""];
    case "whale":
      return [`<path d="M${cx} ${top + 5}q-4-19-29-23q6 17 29 23q23-6 29-23q-25 4-29 23Z" fill="${tone(art.a, -0.12)}"/>`, `${eye(cx - 36, top + 46, 6)}<path d="M${at(cloth(shape, -62, 72))}Q${cx} ${top + 88} ${at(cloth(shape, 62, 72))}Q${cx} ${top + 62} ${at(cloth(shape, -62, 72))}Z" fill="${art.b}"/>`];
    case "cat":
      return [`<path d="M${cx - 53} ${top + 27}l-3-39l33 21ZM${cx + 53} ${top + 27}l3-39l-33 21Z" fill="${tone(art.a, -0.05)}"/><path d="M${cx - 48} ${top + 17}l-1-19l17 11ZM${cx + 48} ${top + 17}l1-19l-17 11Z" fill="${art.b}"/>`, `${eye(cx - 24, top + 34, 7)}${eye(cx + 24, top + 34, 7)}<path d="M${cx - 6} ${top + 49}h12l-6 7Z" fill="${art.b}"/>${line(`M${cx - 15} ${top + 54}l-28-4M${cx - 15} ${top + 59}l-27 4M${cx + 15} ${top + 54}l28-4M${cx + 15} ${top + 59}l27 4`, tone(art.a, -0.5), 1.8)}`];
    default:
      return ["", ""];
  }
}

function drawing(art: Art): string {
  const cx = 120;
  const inside = art.damage === "inside";
  switch (art.kind) {
    case "folding": {
      const shape: Shape = { cx, top: 58, wide: 80, high: 56, dip: 11, panels: 6, sag: 13 };
      return `${line(`M${cx} 72V168`, "#9aa8ad", 4.5)}${line(`M${cx} 172V196`, "#20292d", 13)}${line(`M${cx} 202q-3 17 11 19q12 1 8-11q-3-9-15-10`, art.a, 3)}${line(`M${cx} 58v-7`, steel, 5)}${inside ? inverted(shape, art) : canopy(shape, art)}`;
    }
    case "parasol": {
      const shape: Shape = { cx, top: 52, wide: 86, high: 54, dip: 16, panels: 8, sag: 9 };
      const fringe = Array.from({ length: 29 }, (_, index) => cloth(shape, -87 + index * 6.2, 89)).map(([x, y]) => `M${round(x)} ${round(y - 3)}v11`);
      return `${line(`M${cx} 60V214`, tone(art.b, -0.2), 3.6)}<circle cx="${cx}" cy="217" r="6" fill="${art.b}"/>${line(`M${cx} 52v-13`, tone(art.b, -0.2), 4)}<circle cx="${cx}" cy="37" r="4.5" fill="${art.b}"/><path d="${fringe.join("")}" stroke="${art.pattern === "plain" ? tone(art.a, -0.18) : art.b}" stroke-width="2.6" stroke-linecap="round"/>${inside ? inverted(shape, art) : canopy(shape, art)}`;
    }
    case "storm": {
      const shape: Shape = { cx, top: 50, wide: 101, high: 62, dip: 13, panels: 7, sag: 12 };
      const cap: Shape = { ...shape, top: 42, wide: 50, high: 27, dip: 6, sag: 5 };
      return `${line(`M${cx} 60V186`, "#59666c", 5)}${line(`M${cx} 180V214`, "#1d2529", 12)}${line(`M${cx} 42v-8`, steel, 5)}${inside ? inverted(shape, art) : `${canopy(shape, art)}${canopy(cap, { ...art, damage: "whole", pattern: art.pattern === "panels" ? "panels" : "plain" })}`}`;
    }
    case "child": {
      const shape: Shape = { cx, top: 56, wide: 78, high: 72, dip: 12, panels: 6, sag: 13 };
      const [behind, front] = animal(shape, art);
      return `${line(`M${cx} 90V186`, "#e9eef0", 5)}${crook(cx, 184, 200, 12, art.b, 8)}${behind}${canopy(shape, art.pattern === "ladybird" ? art : { ...art, pattern: "plain" })}${front}`;
    }
    case "dome": {
      const shape: Shape = { cx, top: 40, wide: 72, high: 104, dip: 13, panels: 6, sag: 9 };
      return `${line(`M${cx} 42V186`, "#8fa2a8", 4)}${canopy(shape, art, true)}${line(`M${cx} 40v-9`, "#5d7077", 4.5)}${crook(cx, 184, 200, 12, art.b, 7)}<path d="M${at(cloth(shape, -58, 34))}Q${at(cloth(shape, -66, 52))} ${at(cloth(shape, -66, 70))}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-opacity=".9"/>`;
    }
    case "paper": {
      // Seen from above at a slant: a disc with bamboo ribs.
      const wide = 98;
      const high = 64;
      const count = 20;
      const edge = (index: number, share = 1): Point => {
        const angle = (index / count) * Math.PI * 2;
        return [cx + Math.cos(angle) * wide * share, 98 + Math.sin(angle) * high * share];
      };
      const hub: Point = [cx, 82];
      const sectors = Array.from({ length: count }, (_, index) => {
        const middle = ((index + 0.5) / count) * Math.PI * 2;
        const light = (-Math.cos(middle) * 0.6 - Math.sin(middle) * 0.4) * 0.15 - (index % 2 ? 0.04 : 0);
        return `<path d="M${at(hub)}L${at(edge(index))}L${at(edge(index + 1))}Z" fill="${tone(art.a, light)}"/>`;
      });
      const circle = (share: number, colour: string, width: number) => `<ellipse cx="${cx}" cy="${round(98 - (1 - share) * 16)}" rx="${round(wide * share)}" ry="${round(high * share)}" fill="none" stroke="${colour}" stroke-width="${width}"/>`;
      const blossom = [-62, 44, 8].map((x, index) => {
        const y = [92, 74, 128][index];
        return Array.from({ length: 5 }, (_, petal) => {
          const angle = (petal / 5) * Math.PI * 2 - 1.5;
          return `<circle cx="${round(cx + x + Math.cos(angle) * 8)}" cy="${round(y + Math.sin(angle) * 6)}" r="5" fill="${art.b}"/>`;
        }).join("");
      });
      const crane = `<path d="M${cx - 66} 104q28-31 60-17q14-26 48-26q-20 13-24 33q14 2 27-6q-10 21-38 20q-9 12-29 11q10-7 9-15q-22-9-53 0Z" fill="${art.b}"/><path d="M${cx + 36} 90l17-9" stroke="${art.b}" stroke-width="2.6" stroke-linecap="round"/><circle cx="${cx + 31}" cy="91" r="3.4" fill="#c6421a"/>`;
      const tear = art.damage === "holes" ? `<path d="M${cx - 54} 70l15-6l5 12l-13 9ZM${cx + 26} 120l18-3l1 13l-15 5Z" fill="${art.ground}"/>` : art.damage === "rib" ? `<path d="M${at(edge(18.4))}L${at(edge(19.7, 0.62))}L${at(edge(20.7))}Z" fill="${art.ground}"/>` : "";
      return `${line(`M${cx} 112V216`, "#b98d4f", 5)}${line(`M${cx - 2} 214h4`, tone("#b98d4f", -0.3), 9)}${sectors.join("")}${circle(0.62, tone(art.a, -0.22), 1.4)}${circle(0.94, art.b, 4)}${art.pattern === "crane" ? crane : blossom.join("")}${tear}<circle cx="${hub[0]}" cy="${hub[1]}" r="7" fill="${tone(art.b, -0.25)}"/>${line(`M${cx} 82v-13`, "#b98d4f", 5)}`;
    }
    case "cane": {
      // Closed, as a gentleman carries it.
      const body = (left: number, right: number, fill: string) => `<path d="M${cx + left} 74Q${cx + left * 1.2} 128 ${cx} 198Q${cx + right * 1.2} 128 ${cx + right} 74Q${cx + (left + right) / 2} 66 ${cx + left} 74Z" fill="${fill}"/>`;
      const head =
        art.pattern === "fox"
          ? `<path d="M${cx - 6} 54q-27-1-41-17q14-3 20-9l-2-14l13 9q10-5 20 5q8 11 3 26Z" fill="${tone(art.b, 0.02)}"/><circle cx="${cx - 15}" cy="33" r="2.6" fill="#10292c"/><circle cx="${cx - 45}" cy="37" r="3" fill="#10292c"/>`
          : art.pattern === "leaf"
            ? `<circle cx="${cx}" cy="38" r="15" fill="${art.b}"/><path d="M${cx - 6} 45q-2-14 12-15q1 14-12 15Z" fill="${tone(art.b, 0.42)}"/>`
            : crook(cx, 62, 38, 0, art.b, 0) + line(`M${cx} 64V40a15 15 0 0 0-30 0v7`, art.b, 9);
      const worn = art.damage === "holes" ? `<path d="M${cx - 8} 108l9-4l4 9l-9 5ZM${cx + 1} 141l7-2l1 8l-7 3Z" fill="${art.ground}"/>` : "";
      const wire = art.damage === "rib" ? line(`M${cx + 15} 80l23-15`, steel, 2.6) : "";
      return `${line(`M${cx} 60V206`, wood, 6)}${line(`M${cx} 198V214`, "#c79a3f", 4)}${wire}${body(-19, -6, tone(art.a, 0.1))}${body(6, 19, tone(art.a, -0.2))}${body(-9, 9, art.a)}${line(`M${cx - 17} 112q17 7 33-1`, tone(art.a, -0.45), 4)}<circle cx="${cx + 13}" cy="112" r="3.2" fill="#d9b15e"/>${worn}${head}`;
    }
    default: {
      const shape: Shape = { cx, top: 44, wide: 92, high: 72, dip: 13, panels: 6, sag: 14 };
      return `${line(`M${cx} 60V192`, wood, 5)}${crook(cx, 176, 200, 13, wood, 8)}${line(`M${cx} 44v-10`, "#c79a3f", 5)}${inside ? inverted(shape, art) : canopy(shape, art)}`;
    }
  }
}

/** The picture of one umbrella. Without `paper` it stands on nothing, for small places. */
export function umbrella(art: Art, paper = true): string {
  const box = paper ? "0 0 240 240" : "12 16 216 216";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${paper ? `<path fill="${art.ground}" d="M0 0h240v240H0z"/>` : ""}<g transform="rotate(${art.lean} 120 120)">${drawing(art)}</g></svg>`;
}

/** The same drawing as an address, small enough to stand in the page itself. */
export const asAddress = (svg: string): string => `data:image/svg+xml,${svg.replace(/[%#"<>?&\s]/g, (sign) => (sign === '"' ? "'" : sign === "<" || sign === ">" || /\s/.test(sign) ? (sign === " " ? " " : encodeURIComponent(sign)) : encodeURIComponent(sign)))}`;

/** Closed and hung by its handle: part of the long rail. The hook is at 0 0, `long` runs down. */
export function hanging(art: Art, long: number): string {
  const wide = { stick: 13, folding: 12, parasol: 12, storm: 16, child: 15, cane: 9, dome: 13, paper: 11 }[art.kind];
  const neck = art.kind === "folding" ? long * 0.3 : Math.max(16, long * 0.17);
  const half = wide / 2;
  const colour = art.kind === "dome" ? "#d5e4e6" : art.a;
  const second = art.pattern === "plain" ? tone(colour, -0.2) : art.b;
  const handle = art.kind === "folding" || art.kind === "storm" ? line(`M0 -1c-6 5-6 11 0 13c6-2 6-8 0-13`, second, 1.6) + line(`M0 13V${round(neck)}`, "#1d2529", 5) : line(`M-9 9v-6a4.5 4.5 0 0 1 9 0V${round(neck)}`, art.kind === "child" ? art.b : art.kind === "cane" ? art.b : wood, 3.6);
  const fold = (from: number, to: number, fill: string) => `<path d="M${round(from)} ${round(neck)}L${round((from + to) / 2)} ${round(neck - 5)}L${round(to)} ${round(neck)}Q${round(to * 0.8)} ${round(neck + (long - neck) * 0.6)} 0 ${round(long)}Q${round(from * 0.8)} ${round(neck + (long - neck) * 0.6)} ${round(from)} ${round(neck)}Z" fill="${fill}"/>`;
  return `${handle}${fold(-half, half, colour)}${fold(-half, -half / 3, tone(colour, 0.16))}${fold(half / 3, half, second)}${line(`M0 ${round(long - 2)}v5`, "#8a6420", 2)}`;
}

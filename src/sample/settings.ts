// How the museum shows its table: the settings everyone starts with.
import { t } from "../i18n";
import { colourPairs } from "../portal/detect";
import type { Settings } from "../portal/types";
import { at } from "./museum";

export const sampleTitle = () => t("Museum of Lost Umbrellas");
export const sampleSummary = () => t("Sixty umbrellas that nobody came back for, and what the finder wrote on the label.");

export const sampleSettings = (): Settings => ({
  title: sampleTitle(),
  summary: sampleSummary(),
  look: "index",
  scheme: "auto",
  ...colourPairs[0],
  views: ["cards", "table", "gallery", "timeline"],
  pageSize: 24,
  shortlist: true,
  letters: true,
  publish: null,
  slots: [
    { source: at.name, role: "title", card: true },
    { source: at.picture, role: "picture", card: true },
    { source: at.type, role: "category", card: true },
    { source: at.found, role: "category", card: true },
    { source: at.state, role: "category", card: true },
    { source: at.colour, role: "category", card: false, split: "," },
    { source: at.year, role: "range", card: true },
    { source: at.length, role: "range", card: false },
    { source: at.note, role: "text", card: false },
    { source: at.finder, role: "hidden", card: true, because: "private" },
  ],
});

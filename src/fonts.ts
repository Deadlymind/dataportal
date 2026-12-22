import { Montagu_Slab, Radio_Canada_Big } from "next/font/google";

// The slab cuts of Montagu change with their size: sturdy on a small label, fine in a headline.
const slab = Montagu_Slab({ subsets: ["latin"], axes: ["opsz"], variable: "--font-slab", display: "swap", fallback: ["Rockwell", "Roboto Slab", "Georgia", "serif"] });
const canada = Radio_Canada_Big({ subsets: ["latin"], variable: "--font-canada", display: "swap", fallback: ["Segoe UI", "system-ui", "sans-serif"] });

export const fontClasses = `${slab.variable} ${canada.variable}`;

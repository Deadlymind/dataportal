import { Bitter, Montagu_Slab, Onest, Radio_Canada_Big } from "next/font/google";

// The slab cuts of Montagu change with their size: sturdy on a small label, fine in a headline.
// What stands in for them while they load is in globals.css, for the Latin letters only.
const slab = Montagu_Slab({ subsets: ["latin"], axes: ["opsz"], variable: "--font-slab", display: "swap", adjustFontFallback: false });
const canada = Radio_Canada_Big({ subsets: ["latin"], variable: "--font-canada", display: "swap", adjustFontFallback: false });
// Their companions for Cyrillic, and for Vietnamese text. No page asks for them in advance.
const bitter = Bitter({ subsets: ["cyrillic"], variable: "--font-bitter", display: "swap", preload: false, adjustFontFallback: false });
const onest = Onest({ subsets: ["cyrillic"], variable: "--font-onest", display: "swap", preload: false, adjustFontFallback: false });

export const fontClasses = `${slab.variable} ${canada.variable} ${bitter.variable} ${onest.variable}`;

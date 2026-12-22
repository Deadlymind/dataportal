export const product = {
  name: "DataPortal",
  id: "dataportal",
  headline: "Make a searchable catalogue from a spreadsheet.",
  guide: "Open a CSV or Excel file, choose the columns to show and save an interactive HTML page.",
  url: "https://dataportal.deadlymind.com",
  source: "https://github.com/Deadlymind/dataportal",
} as const;

/** The pages in the order of the menu. */
export const pages = [
  { href: "/editor/", title: "Editor" },
  { href: "/guide/", title: "How it works" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;

export const card = { url: "/social/en.png", width: 1200, height: 630, alt: product.headline };

export function pageMetadata(path: string, label: string) {
  const title = `${label} · ${product.name}`;
  return {
    title,
    description: product.guide,
    alternates: { canonical: path },
    openGraph: { title, description: product.guide, url: path, siteName: product.name, images: [card] },
    twitter: { card: "summary_large_image" as const, images: [card.url] },
  };
}

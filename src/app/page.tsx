import { Home } from "@/home/home";
import { product } from "@/site/product";

export default function Page() {
  return (
    <>
      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: product.name,
          url: product.url,
          description: product.headline,
          applicationCategory: "UtilitiesApplication",
          operatingSystem: "Any",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        })}
      </script>
      <Home />
    </>
  );
}

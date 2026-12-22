import { appManifest } from "@/kit/manifest";
import { product } from "@/site/product";

export const dynamic = "force-static";
export default () =>
  appManifest(product.id, {
    description: product.headline,
    themeColor: "#0d4a4d",
    backgroundColor: "#dfe4e1",
  });

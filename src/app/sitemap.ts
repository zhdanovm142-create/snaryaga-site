import type { MetadataRoute } from "next";
import { cards } from "@/storefront/model";
import { site } from "@/storefront/config";
export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/catalog/",
    "/compare/",
    "/contact/",
    ...cards.map((item) => item.url),
  ].map((path) => ({ url: site + path }));
}

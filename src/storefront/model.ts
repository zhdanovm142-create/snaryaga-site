import type { Metadata } from "next";
import { PRODUCTS, type Product } from "@/data/products";
import { productUrl, site, type Card } from "./config";

export function card(p: Product): Card {
  const field = (key: string) =>
    p.specs?.find((s) => s.label === key)?.value || "";
  return {
    id: p.id,
    name: p.name,
    group: p.group || "Другое",
    image: p.images.main,
    alt: p.alt.main,
    summary: p.summary || "",
    price: p.price,
    url: productUrl(p.id),
    sizes: p.sizes || [],
    description: p.description,
    term: p.leadTime || "",
    weight: field("Вес"),
    fabric: field("Материал"),
    parts: field("Состав") || field("Покрытие") || field("Комплект"),
  };
}
export const cards = PRODUCTS.map(card);
export const featured = PRODUCTS.filter((p) => p.featured)
  .sort((a, b) => a.featured! - b.featured!)
  .map(card);
export function meta(
  path: string,
  title: string,
  description: string,
  src = featured[0].image,
): Metadata {
  const images = [{ url: new URL(src, site).href, alt: title }];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      siteName: "Снаряга36",
      locale: "ru_RU",
      type: "website",
      url: path,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
export function crumbs(rows: string[][]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [["Главная", "/"], ...rows].map(([name, href], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: site + href,
    })),
  };
}

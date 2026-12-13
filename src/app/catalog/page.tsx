import { Catalog } from "@/storefront/Shop";
import { cards, crumbs, meta } from "@/storefront/model";
import { site } from "@/storefront/config";
import { Trail, JsonLd, Contact } from "@/storefront/Sections";
export const metadata = meta(
  "/catalog/",
  "Каталог костюмов и снаряжения — Снаряга36",
  "Все модели Снаряга36, комплекты, рюкзаки и аксессуары с фото, характеристиками и сроками изготовления. Найдите нужную модель и уточните стоимость.",
);
export default function Page() {
  return (
    <>
      <JsonLd
        items={[
          crumbs([["Каталог", "/catalog/"]]),
          {
            "@type": "ItemList",
            itemListElement: cards.map((p, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: p.name,
              url: site + p.url,
            })),
          },
        ]}
      />
      <Trail name="Каталог" />
      <Catalog standalone />
      <Contact />
    </>
  );
}

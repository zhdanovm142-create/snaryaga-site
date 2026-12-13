import {
  About,
  Contact,
  Faq,
  JsonLd,
  organization,
} from "@/storefront/Sections";
import { Intro, Catalog } from "@/storefront/Shop";
import { cards, featured, meta } from "@/storefront/model";
import { faq, site } from "@/storefront/config";

export const metadata = meta(
  "/",
  "Снаряга36 — костюмы «Бугор» от производителя в Воронеже",
  "ИК-защитная экипировка Снаряга36. Сравните костюмы, комплектацию и сроки пошива. Заказ поштучно и партиями с доставкой по России.",
);
export default function Home() {
  return (
    <>
      <JsonLd
        items={[
          organization,
          {
            "@type": "WebSite",
            name: "Снаряга36",
            alternateName: "Снаряга 36",
            url: site + "/",
          },
          {
            "@type": "FAQPage",
            mainEntity: faq.map(([name, text]) => ({
              "@type": "Question",
              name,
              acceptedAnswer: { "@type": "Answer", text },
            })),
          },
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
      <Intro slides={featured} />
      <Catalog />
      <About />
      <Faq />
      <Contact />
    </>
  );
}

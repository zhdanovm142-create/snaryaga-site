import { Trail, Contact, JsonLd, organization } from "@/storefront/Sections";
import { crumbs, meta } from "@/storefront/model";
import { site, phone, hours, office } from "@/storefront/config";
export const metadata = meta(
  "/contact/",
  "Контакты Снаряга36 — телефон и пункт выдачи в Воронеже",
  "Связаться с менеджером Снаряга36. Телефон " +
    phone +
    ". Самовывоз — " +
    office +
    ". " +
    hours +
    ".",
);
export default function Page() {
  return (
    <>
      <JsonLd
        items={[
          organization,
          crumbs([["Контакты", "/contact/"]]),
          {
            "@type": "ContactPage",
            name: "Контакты Снаряга36",
            url: site + "/contact/",
            mainEntity: { "@id": organization["@id"] },
          },
        ]}
      />
      <Trail name="Контакты" />
      <Contact full />
    </>
  );
}

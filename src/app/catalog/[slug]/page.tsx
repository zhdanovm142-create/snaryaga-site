import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PRODUCTS } from "@/data/products";
import { card, cards, crumbs, meta } from "@/storefront/model";
import { site, productUrl } from "@/storefront/config";
import { Trail, JsonLd } from "@/storefront/Sections";
import { Gallery, Request, CardTile } from "@/storefront/Shop";

export const dynamicParams = false;
export const generateStaticParams = () => PRODUCTS.map((p) => ({ slug: p.id }));
type Props = { params: Promise<{ slug: string }> };
async function find({ params }: Props) {
  const { slug } = await params;
  return PRODUCTS.find((p) => p.id === slug) ?? notFound();
}
export async function generateMetadata(props: Props) {
  const p = await find(props);
  return meta(
    productUrl(p.id),
    p.name + " — фото и характеристики | Снаряга36",
    p.description + " Подробнее о модели и заказе у производителя в Воронеже.",
    p.images.main,
  );
}
export default async function ProductPage(props: Props) {
  const p = await find(props),
    item = card(p);
  const photos = [
    { src: p.images.main, alt: p.alt.main },
    ...(p.images.hover === p.images.main
      ? []
      : [{ src: p.images.hover, alt: p.alt.hover }]),
    ...(p.gallery ?? []),
  ];
  const more = [
    ...new Set([
      ...(p.boughtTogether ?? []),
      ...cards.filter((x) => x.group === item.group).map((x) => x.id),
      ...cards.map((x) => x.id),
    ]),
  ]
    .filter((id) => id !== p.id)
    .slice(0, 4);
  const specs = [
    ...(p.specs || []),
    ...(p.sizes?.length
      ? [{ label: "Размеры", value: p.sizes.join(", ") }]
      : []),
    ...(p.leadTime ? [{ label: "Срок изготовления", value: p.leadTime }] : []),
  ];
  return (
    <>
      <JsonLd
        items={[
          crumbs([
            ["Каталог", "/catalog/"],
            [p.name, item.url],
          ]),
          {
            "@type": "Product",
            name: p.name,
            sku: p.id,
            description: p.description,
            category: p.group,
            url: site + item.url,
            image: photos.map((x) => site + x.src),
            brand: { "@type": "Brand", name: "Снаряга36" },
          },
        ]}
      />
      <Trail catalog name={p.name} />
      <section className="product wrap">
        <Gallery shots={photos} caption={p.imageCaption} />
        <div className="product-info">
          <div className="eyebrow">
            {p.group}
            {p.summary && <span> / {p.summary}</span>}
          </div>
          <h1>{p.name}</h1>
          <p>{p.description}</p>
          <Request item={item} />
          <h2>Характеристики</h2>
          <dl className="specs">
            {specs.map((x) => (
              <div key={x.label}>
                <dt>{x.label}</dt>
                <dd>{x.value}</dd>
              </div>
            ))}
          </dl>
          <p className="fine">
            Срок пошива партии согласуем отдельно. Доставим по России или
            подготовим заказ к самовывозу в Воронеже.
          </p>
          <div className="split links">
            <a className="back" href="/#products">
              <ArrowLeft />В каталог
            </a>
            <a className="back" href={"/compare/?model=" + item.id}>
              Сравнение <ArrowRight />
            </a>
          </div>
        </div>
      </section>
      <section className="section wrap related">
        <h2>Смотрите также</h2>
        <div className="tiles">
          {more.map((id) => (
            <CardTile key={id} item={cards.find((x) => x.id === id)!} />
          ))}
        </div>
      </section>
    </>
  );
}

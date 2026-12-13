import { Trail, Contact, JsonLd } from "@/storefront/Sections";
import { Compare } from "@/storefront/Shop";
import { crumbs, meta } from "@/storefront/model";
export const metadata = meta(
  "/compare/",
  "Сравнить модели костюмов «Бугор» — Снаряга36",
  "Сопоставьте вес, материалы, комплектацию и сроки пошива моделей Снаряга36. Посмотрите фото и свяжитесь с производителем.",
);
export default function Page() {
  return (
    <>
      <JsonLd items={[crumbs([["Сравнение", "/compare/"]])]} />
      <Trail name="Сравнение" />
      <div className="wrap section compare-title">
        <h1>Сравнение моделей</h1>
        <p className="enhance">Выберите модели в списках над фото.</p>
        <small className="swipe-hint">
          Проведите по таблице влево, чтобы увидеть третью модель →
        </small>
        <Compare />
      </div>
      <Contact />
    </>
  );
}

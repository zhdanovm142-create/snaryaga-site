import { ArrowRight, ArrowUpRight, ChevronRight, Plus } from "lucide-react";
import { faq, office, hours, email, phone, tel, site, socials } from "./config";
import { Call, Socials, LeadForm } from "./Frame";
export function JsonLd({ items }: { items: unknown[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": items,
        }).replace(/</g, "\\u003c"),
      }}
    />
  );
}
export const organization = {
  "@type": "Organization",
  "@id": site + "/#organization",
  name: "Снаряга36",
  alternateName: "Снаряга 36",
  url: site + "/",
  telephone: tel.slice(4),
  email,
  sameAs: socials.map((x) => x.url),
  address: {
    "@type": "PostalAddress",
    addressLocality: "Воронеж",
    streetAddress: "Купянский переулок, 11",
    addressCountry: "RU",
  },
};
export function Trail({
  name,
  catalog = false,
}: {
  name: string;
  catalog?: boolean;
}) {
  return (
    <nav className="trail wrap" aria-label="Хлебные крошки">
      <a href="/">Главная</a>
      <ChevronRight />
      {catalog && (
        <>
          <a href="/catalog/">Каталог</a>
          <ChevronRight />
        </>
      )}
      <span aria-current="page">{name}</span>
    </nav>
  );
}
export function About() {
  return (
    <section className="about section" id="about">
      <div className="wrap duo">
        <div>
          <div className="eyebrow">Производство</div>
          <h2>
            Сделано
            <br />в Воронеже
          </h2>
          <p>
            Снаряга36 — производитель костюмов, рюкзаков и аксессуаров. Мы
            разрабатываем лекала, подбираем ткани и шьём изделия в собственной
            мастерской.
          </p>
          <p>
            У каждой модели свой крой и комплектация. Сравните вес, материалы и
            сроки пошива перед заказом.
          </p>
          <a className="back" href="/compare/">
            Сравнить модели <ArrowRight />
          </a>
        </div>
        <div className="album" id="tech">
          <img
            src="/derived/suit-classic-3.webp-720.webp"
            alt="Детали пошива костюма"
            loading="lazy"
            width="720"
            height="960"
          />
          <img
            src="/derived/suit-classic-5.webp-720.webp"
            alt="Крой капюшона модели «Классический»"
            loading="lazy"
            width="720"
            height="960"
          />
        </div>
      </div>
      <div className="wrap benefits" id="guarantees">
        <div>
          <h3>Индивидуальный пошив</h3>
          <p>Согласуем размеры и комплектацию до запуска в производство.</p>
        </div>
        <div>
          <h3>Контроль качества</h3>
          <p>
            Проверяем каждое изделие. Заменим товар при производственном
            дефекте.
          </p>
        </div>
        <div>
          <h3>Доставка по России</h3>
          <p>
            Отправим СДЭК или Почтой России. Заказ можно забрать в Воронеже.
          </p>
        </div>
      </div>
      <div className="wrap extra">
        <details id="media">
          <summary>
            Видео о продукции
            <Plus />
          </summary>
          <div className="videos">
            <video
              controls
              preload="none"
              playsInline
              poster="/hero-poster.svg"
              aria-label="Обзор экипировки"
              src="/hero.mp4"
            />
            <video
              controls
              preload="none"
              playsInline
              poster="/derived/video-poster.webp"
              aria-label="Материалы производителя"
              src="/tech-ir.mp4"
            />
          </div>
        </details>
        <details id="charity">
          <summary>
            Помощь и сотрудничество
            <Plus />
          </summary>
          <p>
            Участвуем в благотворительных сборах и передаче экипировки. Для
            обсуждения сотрудничества <a href="/contact/">свяжитесь с нами</a>.
          </p>
        </details>
      </div>
    </section>
  );
}
export function Faq() {
  return (
    <section className="wrap duo section faq" id="faq">
      <div>
        <div className="eyebrow">Заказ и доставка</div>
        <h2>Частые вопросы</h2>
      </div>
      <div>
        {faq.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <Plus />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
export function Contact({ full = false }: { full?: boolean }) {
  const Sub = full ? "h2" : "h3";
  return (
    <section className={"section contact" + (full ? " full" : "")} id="contact">
      <div className="wrap duo">
        <div>
          <div className="eyebrow">Связь с менеджером</div>
          {full ? <h1>Контакты</h1> : <h2>Обсудить заказ</h2>}
          <p>
            Позвоните или напишите нам. Поможем выбрать модель и рассчитаем
            стоимость партии.
          </p>
          <Call label={phone} />
          <Socials />
          {full && (
            <p>
              <a href={"mailto:" + email}>{email}</a>
            </p>
          )}
        </div>
        <div className="contact-box">
          <Sub>Пункт выдачи</Sub>
          <p>{office}</p>
          <Sub>Часы работы</Sub>
          <p>{hours}</p>
          {full ? (
            <LeadForm />
          ) : (
            <>
              <a className="back" href="/contact/">
                Все контакты <ArrowUpRight />
              </a>
              <details className="enhance">
                <summary>
                  Заказать обратный звонок
                  <Plus />
                </summary>
                <LeadForm />
              </details>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

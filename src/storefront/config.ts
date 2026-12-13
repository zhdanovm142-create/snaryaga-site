export const site = "https://xn--36-6kcao2dwaf3k.xn--p1ai";
export const phone = "+7 (951) 559-66-22";
export const tel = "tel:" + phone.replace(/[^+0-9]/g, "");
export const socials = [
  { label: "Telegram", url: "https://t.me/snaryaga36" },
  { label: "ВКонтакте", url: "https://vk.ru/club240233552" },
  { label: "WhatsApp", url: "https://wa.me/79515596622" },
];
export const email = "info@снаряга36.рф";
export const office = "Воронеж, Купянский переулок, 11";
export const hours = "Пн–Пт 9:00–18:00 · Сб 10:00–14:00";
export const productUrl = (id: string) => "/catalog/" + id + "/";
export const thumb = (src: string, width = 360) =>
  "/derived/" + src.split("/").pop() + "-" + width + ".webp";
export const nav = [
  ["Каталог", "/#products"],
  ["Сравнение", "/compare/"],
  ["О нас", "/#about"],
  ["Вопросы", "/#faq"],
  ["Контакты", "/contact/"],
];
export const faq = [
  [
    "Как узнать стоимость партии?",
    "Назовите менеджеру модель, количество изделий и нужные размеры. Стоимость и срок пошива зависят от объёма и комплектации. Если размеры пока неизвестны, обсудите их позже.",
  ],
  [
    "Можно заказать один костюм?",
    "Да, принимаем и единичные заказы. Свяжитесь с менеджером, чтобы уточнить наличие и стоимость выбранной модели.",
  ],
  [
    "Есть ли индивидуальный пошив?",
    "Да. Расскажите о своих требованиях и согласуйте размер, комплектацию и срок с менеджером.",
  ],
  [
    "Как получить заказ?",
    "Отправляем по России через СДЭК и Почту России. Стоимость доставки рассчитывается отдельно. Самовывоз — " +
      office +
      ".",
  ],
  [
    "Что делать при производственном дефекте?",
    "Свяжитесь с нами по телефону или в мессенджере. При подтверждении производственного дефекта заменим изделие.",
  ],
  [
    "Как ухаживать за костюмом?",
    "Используйте деликатную стирку при 30 °C без отбеливателя и машинной сушки. Учитывайте указания на ярлыке изделия.",
  ],
];
export type Card = {
  id: string;
  name: string;
  group: string;
  image: string;
  alt: string;
  summary: string;
  price: string;
  url: string;
  sizes: string[];
  description: string;
  term: string;
  weight: string;
  fabric: string;
  parts: string;
};
export type Line = { id: string; size: string; qty: number };

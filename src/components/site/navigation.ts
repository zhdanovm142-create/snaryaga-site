import { useEffect } from "react";

// Section order is shared by both menus and the desktop index.
// Aliases inside the catalog and contact form have no extra block height.
export const SECTIONS = [
  { id: "categories", label: "Направления" },
  { id: "products", label: "Продукция" },
  { id: "poncho", label: "Накидки" },
  { id: "suits", label: "Костюмы" },
  { id: "burger-chooser", label: "Подбор костюма" },
  { id: "tech", label: "Технологии" },
  { id: "compare", label: "Сравнение" },
  { id: "compare-products", label: "Характеристики" },
  { id: "ir-compare", label: "Камера/Тепловизор" },
  { id: "guarantees", label: "Гарантии" },
  { id: "faq", label: "Частые вопросы" },
  { id: "about", label: "О компании" },
  { id: "charity", label: "Благотворительность" },
  { id: "reviews", label: "Видео-отзывы" },
  { id: "contact", label: "Контакты" },
];

export const MAIN_LINKS = SECTIONS.filter(({ id }) =>
  ["categories", "products", "tech", "compare-products", "faq", "about", "contact"].includes(id)
);
export const PRODUCT_LINKS = [
  { id: "products", label: "Весь каталог" },
  { id: "backpacks", label: "Рюкзаки" },
  ...SECTIONS.filter(({id}) => ["poncho", "suits", "burger-chooser"].includes(id)),
  { id: "tailoring", label: "Индивидуальный пошив" },
];

// Handle direct links, history traversal and a repeated click on the current hash.
export function useSectionAction(action: (hash: string) => void) {
  useEffect(() => {
    function sync() { action(window.location.hash); }
    function repeat(event: MouseEvent) {
      const anchor = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
      if (!(anchor instanceof HTMLAnchorElement) || event.defaultPrevented ||
          event.button || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      if (anchor.hash === location.hash) sync();
    }
    sync();
    window.addEventListener("hashchange", sync);
    document.addEventListener("click", repeat);
    return () => {
      window.removeEventListener("hashchange", sync);
      document.removeEventListener("click", repeat);
    };
  }, [action]);
}

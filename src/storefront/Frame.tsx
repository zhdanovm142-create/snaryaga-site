"use client";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Heart,
  Menu,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  X,
  Copy,
  Check,
  Clock3,
  MapPin,
} from "lucide-react";
import {
  email,
  hours,
  nav,
  office,
  phone,
  socials,
  tel,
  thumb,
  type Card,
  type Line,
} from "./config";

const fallback = new Map<string, string>();
function read(key: string) {
  if (fallback.has(key)) return fallback.get(key)!;
  try {
    return localStorage.getItem(key) || "[]";
  } catch {
    return "[]";
  }
}
function write(key: string, items: unknown[]) {
  const value = JSON.stringify(items);
  try {
    localStorage.setItem(key, value);
    fallback.delete(key);
  } catch {
    fallback.set(key, value);
  }
  window.dispatchEvent(new Event("sn36update"));
}
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("sn36update", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("sn36update", fn);
  };
}
function useStored(key: string): unknown[] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => "[]",
  );
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
const favKey = "sn36-favorites",
  cartKey = "sn36-cart",
  recentKey = "sn36-recently-viewed";
type Panel = "menu" | "favorites" | "bag" | "history" | null;
type Store = {
  items: Card[];
  saved: string[];
  recent: string[];
  lines: Line[];
  open: (name: Panel) => void;
  toggle: (id: string) => void;
  add: (id: string, size: string, qty: number) => void;
};
const StoreContext = createContext<Store | null>(null);
export const useStore = () => useContext(StoreContext)!;
export function Logo() {
  return (
    <a className="logo" href="/" aria-label="Снаряга36 — главная">
      <svg
        width="41"
        height="36"
        viewBox="0 0 46 38"
        aria-hidden="true"
        fill="currentColor"
      >
        <path d="M0 32 17 3l5.2 8.9-4.6 7.6-.8-1.4L8.7 32zm14.6 0L30 5.5 46 32h-9L30 20l-7 12z" />
        <path d="M26 32l4-7 4 7z" />
      </svg>
      <span>
        СНАРЯГА<b>36</b>
      </span>
    </a>
  );
}
export function Call({
  label = "Позвонить менеджеру",
  className = "btn solid",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <a className={className} href={tel}>
      <Phone size={18} />
      {label}
    </a>
  );
}
export function Socials() {
  return (
    <div className="socials">
      {socials.map(({ label, url }) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          {label}
          <ArrowUpRight size={16} />
        </a>
      ))}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
  mode = "",
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  mode?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const d = ref.current!;
    const prev = document.activeElement as HTMLElement | null;
    d.showModal();
    d.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      d.close();
      prev?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={mode}
      aria-labelledby={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-in">
        <div className="dialog-head">
          <h2 id={label}>{title}</h2>
          <button aria-label="Закрыть" className="square" onClick={close}>
            <X />
          </button>
        </div>
        <div className="dialog-scroll">{children}</div>
      </div>
    </dialog>
  );
}
export function CopyText({
  value,
  label = "Скопировать",
}: {
  value: string;
  label?: string;
}) {
  const [state, status] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === "ok") {
      const timer = setTimeout(() => status(""), 2300);
      return () => clearTimeout(timer);
    }
  }, [state]);
  return (
    <>
      <button
        className="btn stroke"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            status("ok");
          } catch {
            status("select");
            setTimeout(() => ref.current?.select(), 40);
          }
        }}
      >
        {state === "ok" ? <Check /> : <Copy />}
        <span aria-live="polite">{state === "ok" ? "Скопировано" : label}</span>
      </button>
      {state === "select" && (
        <label className="wide">
          Скопируйте выделенный текст
          <textarea ref={ref} readOnly value={value} />
        </label>
      )}
    </>
  );
}
export function Favorite({ item }: { item: Card }) {
  const { saved, toggle } = useStore();
  const on = saved.includes(item.id);
  return (
    <button
      type="button"
      className="enhance favorite square"
      onClick={() => toggle(item.id)}
      aria-label={
        (on ? "Убрать из избранного — " : "В избранное — ") + item.name
      }
      aria-pressed={on}
    >
      <Heart size={20} fill={on ? "currentColor" : "none"} />
    </button>
  );
}
export function LeadForm({
  message = "",
  signup = false,
}: {
  message?: string;
  signup?: boolean;
}) {
  const { items } = useStore();
  const [state, set] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "sending") return;
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const abort = new AbortController();
    controller.current = abort;
    const timer = setTimeout(() => abort.abort(), 15000);
    set("sending");
    try {
      const r = await fetch("https://formsubmit.co/ajax/snaryaga36@mail.ru", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          ...body,
          ...(message ? { product: message } : {}),
          _subject: signup ? "Подписка Снаряга36" : "Запрос с сайта Снаряга36",
          _template: "table",
        }),
        signal: abort.signal,
      });
      const result = await r.json();
      if (!r.ok || ![true, "true"].includes(result.success)) throw new Error();
      form.reset();
      set("sent");
    } catch {
      set("error");
    } finally {
      clearTimeout(timer);
    }
  }
  return (
    <form
      className="lead enhance"
      onSubmit={send}
      onInput={() => {
        if (state !== "sending") set("idle");
      }}
      method="post"
    >
      {signup ? (
        <label>
          Почта для новостей
          <input type="email" required name="email" autoComplete="email" />
        </label>
      ) : (
        <>
          <label>
            Имя
            <input
              name="name"
              autoComplete="name"
              required
              maxLength={80}
              pattern=".*\S.*"
              minLength={2}
            />
          </label>
          <label>
            Телефон
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              placeholder="+7 900 000-00-00"
              required
              autoComplete="tel"
              maxLength={24}
              onInput={(e) => {
                const t = e.currentTarget;
                t.setCustomValidity(
                  /^(?:[78]\d{10}|\d{10})$/.test(
                    t.value.replace(/[^\d]/g, ""),
                  ) && !/[^0-9+() -]/.test(t.value)
                    ? ""
                    : "Укажите номер из 10 цифр или номер с кодом +7.",
                );
              }}
            />
          </label>
          {!message && (
            <label>
              Интересует
              <select name="product">
                <option>Нужна консультация</option>
                {items.map((x) => (
                  <option key={x.id}>{x.name}</option>
                ))}
                <option>Индивидуальный пошив</option>
              </select>
            </label>
          )}
          <label>
            Комментарий
            <textarea
              name="message"
              rows={3}
              maxLength={1800}
              placeholder="Количество, размеры или вопрос"
            />
          </label>
        </>
      )}
      <small>
        Для отправки используем FormSubmit. Данные из формы будут переданы этому
        сервису.
      </small>
      <button className="btn solid" disabled={state === "sending"}>
        {state === "sending"
          ? "Отправляем…"
          : signup
            ? "Подписаться"
            : "Отправить запрос"}
        <ArrowRight />
      </button>
      <div role="status">
        {state === "sent"
          ? "Сервис принял запрос."
          : state === "error"
            ? "Не удалось отправить. Проверьте сеть или позвоните менеджеру."
            : ""}
      </div>
    </form>
  );
}
function Selection({ panel }: { panel: Panel }) {
  const { items, saved, lines, recent, open } = useStore();
  const bag = panel === "bag";
  const rows = bag
    ? lines
    : (panel === "favorites" ? saved : recent).map((id) => ({
        id,
        size: "",
        qty: 1,
      }));
  const summary = rows
    .map(
      (row) =>
        items.find((p) => p.id === row.id)!.name +
        (row.size ? " · " + row.size : "") +
        " × " +
        row.qty,
    )
    .join("\n");
  const change = (i: number, n: number) =>
    write(
      cartKey,
      lines
        .map((l, j) => (j === i ? { ...l, qty: n } : l))
        .filter((l) => l.qty > 0),
    );
  if (panel === "menu")
    return (
      <div className="menu-list">
        {nav.map(([title, url]) => (
          <a key={url} onClick={() => open(null)} href={url}>
            {title}
            <ChevronRight />
          </a>
        ))}
        {recent.length > 0 && (
          <button onClick={() => open("history")}>
            Недавние просмотры <ChevronRight />
          </button>
        )}
        <Call label={phone} />
        <Socials />
      </div>
    );
  return (
    <div className="selection">
      {!rows.length && (
        <p>
          {bag
            ? "Подборка пока пуста. Добавьте модель и нужные размеры со страницы товара."
            : panel === "favorites"
              ? "Нажмите на сердечко в каталоге, чтобы сохранить модель."
              : "Здесь появятся недавно открытые товары."}
        </p>
      )}
      {rows.map((row, i) => {
        const x = items.find((p) => p.id === row.id)!;
        return (
          <div className="chosen" key={row.id + ":" + row.size}>
            <a href={x.url} aria-label={x.name}>
              <img src={thumb(x.image)} alt="" width="74" height="96" />
            </a>
            <div>
              <a href={x.url}>{x.name}</a>
              {bag && (
                <>
                  <small>
                    {row.size
                      ? "Размер " + row.size
                      : x.sizes.length
                        ? "Размер уточню"
                        : "По запросу"}
                  </small>
                  <div className="count">
                    <button
                      aria-label="Уменьшить"
                      onClick={() => change(i, row.qty - 1)}
                      disabled={row.qty <= 1}
                    >
                      <Minus />
                    </button>
                    <span>{row.qty}</span>
                    <button
                      aria-label="Увеличить"
                      disabled={row.qty >= 9999}
                      onClick={() => change(i, row.qty + 1)}
                    >
                      <Plus />
                    </button>
                  </div>
                </>
              )}
            </div>
            {bag ? (
              <button
                className="square"
                aria-label={"Убрать " + x.name}
                onClick={() => change(i, 0)}
              >
                <Trash2 />
              </button>
            ) : (
              <Favorite item={x} />
            )}
          </div>
        );
      })}
      <a className="back" href="/#products" onClick={() => open(null)}>
        Перейти в каталог <ArrowRight />
      </a>
      {bag && rows.length > 0 && (
        <>
          <h3>Всего {rows.reduce((n, x) => n + x.qty, 0)} шт.</h3>
          <p>
            Менеджер уточнит стоимость и сроки. Можно позвонить или скопировать
            подборку и отправить её в сообщении.
          </p>
          <CopyText
            value={
              "Здравствуйте! Уточните, пожалуйста, стоимость и сроки.\n" +
              summary
            }
            label="Скопировать подборку"
          />
          <Call />
          <Socials />
          <details>
            <summary>Запросить обратный звонок</summary>
            <LeadForm message={summary} />
          </details>
        </>
      )}
    </div>
  );
}
export function Frame({
  items,
  children,
}: {
  items: Card[];
  children: ReactNode;
}) {
  const [panel, open] = useState<Panel>(null);
  const [notice, setNotice] = useState("");
  const ids = (raw: unknown[]) =>
    Array.from(
      new Set(
        raw.filter(
          (v): v is string =>
            typeof v === "string" && items.some((p) => p.id === v),
        ),
      ),
    );
  const saved = ids(useStored(favKey)),
    recent = ids(useStored(recentKey));
  const lines: Line[] = [];
  for (const v of useStored(cartKey)) {
    if (!v || typeof v !== "object") continue;
    const row = v as Line,
      item = items.find((p) => p.id === row.id);
    if (
      !item ||
      !Number.isSafeInteger(row.qty) ||
      row.qty < 1 ||
      row.qty > 9999
    )
      continue;
    lines.push({
      id: item.id,
      size: item.sizes.includes(row.size) ? row.size : "",
      qty: row.qty,
    });
  }
  useEffect(() => {
    const id = location.hash.match(/^#product-(.+)$/)?.[1];
    const target = items.find((p) => p.id === id);
    if (target) {
      location.replace(target.url + location.search);
      return;
    }
    const aliases: Record<string, string> = {
      "#suits": "/#products",
      "#poncho": "/catalog/poncho-ik/",
      "#categories": "/#products",
      "#burger-chooser": "/compare/",
      "#compare": "/compare/",
      "#ir-compare": "/#media",
    };
    if (aliases[location.hash]) location.replace(aliases[location.hash]);
    if (["#media", "#charity"].includes(location.hash))
      document.getElementById(location.hash.slice(1))?.setAttribute("open", "");
    const active = items.find((p) => p.url === location.pathname);
    if (active) {
      try {
        const raw = JSON.parse(read(recentKey));
        write(
          recentKey,
          [
            active.id,
            ...(Array.isArray(raw) ? raw : []).filter((x) => x !== active.id),
          ].slice(0, 4),
        );
      } catch {
        write(recentKey, [active.id]);
      }
    }
  }, [items]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 2200);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const toggle = (id: string) => {
    const remove = saved.includes(id);
    write(favKey, remove ? saved.filter((x) => x !== id) : [id, ...saved]);
    setNotice(remove ? "Удалено из избранного" : "В избранном");
  };
  const add = (id: string, size: string, qty: number) => {
    const existing = lines.find((p) => p.id === id && p.size === size);
    if (existing && existing.qty + qty > 9999) {
      setNotice("Максимум 9999 штук одного размера");
      return;
    }
    write(
      cartKey,
      existing
        ? lines.map((row) =>
            row === existing ? { ...row, qty: row.qty + qty } : row,
          )
        : [...lines, { id, size, qty }],
    );
    open("bag");
  };
  const count = lines.reduce((n, l) => n + l.qty, 0);
  return (
    <StoreContext.Provider
      value={{ items, saved, recent, lines, open, toggle, add }}
    >
      <a className="skip" href="#main">
        К содержанию
      </a>
      <header className="top" id="top">
        <div className="wrap bar">
          <Logo />
          <nav aria-label="Основное меню">
            {nav.map(([name, url]) => (
              <a href={url} key={url}>
                {name}
              </a>
            ))}
          </nav>
          <div className="controls">
            <button
              className="square enhance"
              aria-label="Избранное"
              onClick={() => open("favorites")}
            >
              <Heart />
              {saved.length > 0 && <b>{saved.length}</b>}
            </button>
            <button
              className="square enhance"
              aria-label="Подборка"
              onClick={() => open("bag")}
            >
              <ShoppingBag />
              {count > 0 && <b>{count > 99 ? "99+" : count}</b>}
            </button>
            <a className="topcall" href={tel} aria-label={"Позвонить " + phone}>
              <Phone size={17} />
              <span>{phone}</span>
            </a>
            <button
              aria-label="Открыть меню"
              className="square hamburger enhance"
              onClick={() => open("menu")}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <noscript>
        <nav aria-label="Разделы" className="plain-nav wrap">
          {nav.map(([title, url]) => (
            <a key={url} href={url}>
              {title}
            </a>
          ))}
        </nav>
      </noscript>
      <main id="main">{children}</main>
      <footer>
        <div className="wrap">
          <div className="bottom">
            <div>
              <Logo />
              <p>
                Производство экипировки
                <br />в Воронеже
              </p>
            </div>
            <nav aria-label="Навигация в подвале">
              {nav.map(([name, url]) => (
                <a key={url} href={url}>
                  {name}
                </a>
              ))}
            </nav>
            <div className="meta-list">
              <a href={tel}>{phone}</a>
              <a href={"mailto:" + email}>{email}</a>
              <span>
                <MapPin />
                {office}
              </span>
              <span>
                <Clock3 />
                {hours}
              </span>
            </div>
            <div>
              <Socials />
              <details className="enhance">
                <summary>Новости по почте</summary>
                <LeadForm signup />
              </details>
            </div>
          </div>
          <div className="legal">
            <span>© {new Date().getFullYear()} Снаряга36</span>
            <details className="enhance">
              <summary>Данные на устройстве</summary>
              <p>
                В этом браузере сохраняются избранное, подборка и четыре
                последних товара. Рекламных и аналитических счётчиков нет.
              </p>
              <button
                onClick={() => {
                  [favKey, cartKey, recentKey].forEach((k) => write(k, []));
                  setNotice("Данные очищены");
                }}
              >
                Очистить сохранённые товары
              </button>
            </details>
            <a href="#main">
              Наверх <ArrowUp />
            </a>
          </div>
        </div>
      </footer>
      {panel && (
        <Dialog
          key={panel}
          title={
            {
              menu: "Меню",
              favorites: "Избранное",
              bag: "Подборка",
              history: "Вы смотрели",
            }[panel]
          }
          close={() => open(null)}
        >
          <Selection panel={panel} />
        </Dialog>
      )}
      <div className="notice" role="status">
        {notice}
      </div>
    </StoreContext.Provider>
  );
}

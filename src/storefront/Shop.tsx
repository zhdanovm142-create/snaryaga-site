"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowUpDown,
  Columns2,
  Images,
  List,
  Maximize2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  X,
  LayoutGrid,
} from "lucide-react";
import { useStore, Call, Socials, Favorite, Dialog, CopyText } from "./Frame";
import { type Card, thumb, site } from "./config";

const short = (x: Card) => x.name.replace(/^Костюм /, "");
const num = (n: number) => String(n).padStart(2, "0");
export function Intro({ slides }: { slides: Card[] }) {
  const [i, move] = useState(0);
  const model = slides[i];
  const change = (d: number) =>
    move((n) => (n + d + slides.length) % slides.length);
  return (
    <section className="intro" aria-label="Линейка костюмов">
      <div className="wrap stage">
        <div className="intro-copy">
          <div className="eyebrow">
            Собственное производство <span> / </span> Воронеж
          </div>
          <h1>
            Костюмы
            <br />
            <em>«Бугор»</em>
          </h1>
          <p>
            ИК-защитная экипировка от производителя. Шьём поштучно и партиями.
          </p>
          <div className="actions">
            <a className="btn solid" href="#products">
              Смотреть каталог
              <ArrowDown />
            </a>
            <a className="btn stroke" href="/compare/">
              <Columns2 />
              Сравнить модели
            </a>
          </div>
        </div>
        <div className="hero-media">
          <a href={model.url} aria-label={"Открыть " + model.name}>
            <img
              key={model.id}
              fetchPriority="high"
              width="920"
              height="1049"
              alt={model.alt}
              src={"/derived/" + model.id + "-cover-920.webp"}
              srcSet={
                "/derived/" +
                model.id +
                "-cover-480.webp 480w, /derived/" +
                model.id +
                "-cover-920.webp 920w"
              }
              sizes="(max-width: 740px) 100vw, 55vw"
            />
          </a>
          <div className="slide-foot">
            <div className="model-title" aria-live="polite">
              <span className="mono">
                {num(i + 1)} / {num(slides.length)}
              </span>
              <a href={model.url}>
                {short(model)}
                <ArrowUpRight />
              </a>
            </div>
            <div className="arrows enhance">
              <button onClick={() => change(-1)} aria-label="Предыдущая модель">
                <ArrowLeft />
              </button>
              <button onClick={() => change(1)} aria-label="Следующая модель">
                <ArrowRight />
              </button>
            </div>
          </div>
          <div className="rail" aria-hidden="true">
            {slides.map((s, j) => (
              <i className={j === i ? "on" : ""} key={s.id} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function CardTile({
  item,
  quick,
  heading: Heading = "h3",
}: {
  item: Card;
  heading?: "h2" | "h3";
  quick?: (item: Card) => void;
}) {
  return (
    <article className="tile" id={"card-" + item.id}>
      <a href={item.url} className="tile-link">
        <div className="thumb">
          <img
            src={thumb(item.image, 720)}
            loading="lazy"
            decoding="async"
            width="480"
            height="620"
            alt={item.alt}
            srcSet={
              thumb(item.image) + " 360w, " + thumb(item.image, 720) + " 720w"
            }
            sizes="(max-width: 680px) 46vw,(max-width:1020px) 31vw, 23vw"
          />
        </div>
        <div className="tile-info">
          <span className="mono">
            {item.group}
            {item.summary ? " / " + item.summary : ""}
          </span>
          <Heading className="tile-title">{short(item)}</Heading>
          <p>{item.description}</p>
          <div className="tile-bottom">
            {item.price}
            <ArrowUpRight />
          </div>
        </div>
      </a>
      <Favorite item={item} />
      {quick && (
        <button
          className="quick enhance"
          onClick={() => quick(item)}
          aria-label={"Быстрый просмотр — " + item.name}
        >
          <Images />
          <span>Быстрый просмотр</span>
        </button>
      )}
    </article>
  );
}
export function Catalog({ standalone = false }: { standalone?: boolean }) {
  const { items, recent, open } = useStore();
  const [group, filter] = useState("Все"),
    [q, search] = useState(""),
    [sort, order] = useState("main"),
    [list, view] = useState(false);
  const [quick, select] = useState<Card | null>(null);
  const groups = ["Все", ...new Set(items.map((x) => x.group))];
  const input = useRef<HTMLInputElement>(null);
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^а-яa-z0-9]/g, "");
  useEffect(() => {
    try {
      const key = "sn36:list:" + location.pathname;
      const saved = sessionStorage.getItem(key);
      if (
        saved &&
        performance
          .getEntriesByType("navigation")
          .some(
            (x) => (x as PerformanceNavigationTiming).type === "back_forward",
          )
      ) {
        const state = JSON.parse(saved);
        requestAnimationFrame(() => {
          filter(state.group);
          search(state.q);
          order(state.sort);
          view(state.list);
          requestAnimationFrame(() => {
            const current = document.getElementById(state.tile);
            window.scrollTo({
              top: current
                ? current.getBoundingClientRect().top + scrollY - state.offset
                : state.y,
              behavior: "instant",
            });
          });
        });
      }
      sessionStorage.removeItem(key);
    } catch {}
    function key(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.altKey &&
        !document.querySelector("dialog[open]") &&
        !(e.target as HTMLElement)?.matches("input,textarea,select")
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const results = items.filter(
    (x) =>
      (group === "Все" || group === x.group) &&
      q
        .trim()
        .split(/\s+/)
        .every((word) =>
          clean(
            [x.name, x.description, x.summary, x.group, x.fabric].join(" "),
          ).includes(clean(word)),
        ),
  );
  if (sort === "name")
    results.sort((a, b) => a.name.localeCompare(b.name, "ru"));
  if (sort === "time")
    results.sort(
      (a, b) => (parseInt(a.term) || 999) - (parseInt(b.term) || 999),
    );
  if (sort === "volume")
    results.sort(
      (a, b) =>
        (a.group === "Рюкзаки" ? parseInt(a.summary) : 999) -
        (b.group === "Рюкзаки" ? parseInt(b.summary) : 999),
    );
  const clear = () => {
    search("");
    filter("Все");
    order("main");
  };
  const remember = (e: React.MouseEvent) => {
    const link = (e.target as HTMLElement).closest("a[href]");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const tile = link.closest(".tile");
    try {
      sessionStorage.setItem(
        "sn36:list:" + location.pathname,
        JSON.stringify({
          group,
          q,
          sort,
          list,
          y: scrollY,
          tile: tile?.id,
          offset: tile?.getBoundingClientRect().top,
        }),
      );
    } catch {}
  };
  const Heading = standalone ? "h1" : "h2";
  return (
    <section
      className="catalog section wrap"
      id="products"
      onClickCapture={remember}
    >
      <div className="split heading">
        <Heading>
          Каталог <sup>{results.length}</sup>
        </Heading>
        <div className="tools enhance">
          <label className="search">
            <Search />
            <input
              ref={input}
              aria-label="Поиск по каталогу"
              type="search"
              placeholder="Найти модель"
              value={q}
              onChange={(e) => search(e.target.value)}
              maxLength={100}
            />
            {!q && <kbd>/</kbd>}
          </label>
          <label className="sort">
            <ArrowUpDown />
            <select
              aria-label="Сортировка"
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              <option value="main">По умолчанию</option>
              <option value="name">По названию</option>
              <option value="time">По сроку</option>
              <option value="volume">По объёму</option>
            </select>
          </label>
          <button
            className="square"
            aria-label={list ? "Показать сеткой" : "Показать списком"}
            onClick={() => view(!list)}
          >
            {list ? <LayoutGrid /> : <List />}
          </button>
        </div>
      </div>
      <div className="filters enhance" aria-label="Категории" role="group">
        {groups.map((g) => (
          <button key={g} aria-pressed={group === g} onClick={() => filter(g)}>
            {g}
          </button>
        ))}
        {recent.length > 0 && (
          <button className="history" onClick={() => open("history")}>
            Вы смотрели
          </button>
        )}
      </div>
      <div className="sr" role="status">
        Найдено товаров — {results.length}
      </div>
      <div className={"tiles" + (list ? " rows" : "")}>
        {results.map((x) => (
          <CardTile
            key={x.id}
            item={x}
            quick={select}
            heading={standalone ? "h2" : "h3"}
          />
        ))}
      </div>
      {!results.length && (
        <div className="empty">
          <p>Ничего не найдено</p>
          <button className="btn stroke" onClick={clear}>
            Сбросить фильтры <X />
          </button>
        </div>
      )}
      {quick && (
        <Dialog
          title={quick.name}
          mode="wide-dialog"
          close={() => select(null)}
        >
          <div className="quick-grid">
            <img src={thumb(quick.image, 720)} alt={quick.alt} />
            <div>
              <p>{quick.description}</p>
              <p>{quick.parts}</p>
              <p>{quick.term ? "Срок изготовления — " + quick.term : ""}</p>
              <a className="btn solid" href={quick.url}>
                Открыть карточку <ArrowRight />
              </a>
              <Call className="btn stroke" />
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}

type Shot = { src: string; alt: string };
export function Gallery({
  shots,
  caption,
}: {
  shots: Shot[];
  caption?: string;
}) {
  const [i, move] = useState(0),
    [large, expand] = useState(false);
  const current = shots[i];
  const touch = useRef([0, 0]);
  const step = (d: number) =>
    move((n) => (n + d + shots.length) % shots.length);
  useEffect(() => {
    if (!large) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        step(e.key === "ArrowRight" ? 1 : -1);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [large, shots.length]);
  const largePhoto = (
    <img
      src={large ? current.src : thumb(current.src, 720)}
      alt={current.alt}
      width="720"
      height="1080"
      fetchPriority="high"
    />
  );
  function strip() {
    return (
      <div className="strip">
        {shots.map((shot, j) => (
          <a
            key={shot.src}
            href={shot.src}
            aria-label={"Фото " + (j + 1) + " — " + shot.alt}
            aria-current={i === j ? "true" : undefined}
            onClick={(e) => {
              e.preventDefault();
              move(j);
            }}
          >
            <img src={thumb(shot.src)} alt="" width="68" height="82" />
          </a>
        ))}
      </div>
    );
  }
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      touch.current = [e.touches[0].clientX, e.touches[0].clientY];
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const t = e.changedTouches[0],
        d = t.clientX - touch.current[0];
      if (
        Math.abs(d) > 55 &&
        Math.abs(d) > Math.abs(t.clientY - touch.current[1]) * 1.5
      )
        step(d < 0 ? 1 : -1);
    },
  };
  return (
    <div className="gallery">
      <a
        href={current.src}
        {...swipe}
        aria-label={"Увеличить фото — " + current.alt}
        className="picture"
        onClick={(e) => {
          e.preventDefault();
          expand(true);
        }}
      >
        {largePhoto}
        <Maximize2 />
      </a>
      {shots.length > 1 && strip()}
      {caption && <small>{caption}</small>}
      {large && (
        <Dialog
          title={"Фото " + (i + 1) + " из " + shots.length}
          close={() => expand(false)}
          mode="photo-dialog"
        >
          <div className="zoom" {...swipe}>
            {largePhoto}
            {shots.length > 1 && (
              <>
                <div className="arrows">
                  <button onClick={() => step(-1)} aria-label="Предыдущее фото">
                    <ArrowLeft />
                  </button>
                  <button onClick={() => step(1)} aria-label="Следующее фото">
                    <ArrowRight />
                  </button>
                </div>
                {strip()}
              </>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
export function Request({ item }: { item: Card }) {
  const [size, choose] = useState(""),
    [qty, count] = useState("1");
  const { add } = useStore();
  const n = Number(qty),
    valid = Number.isInteger(n) && n > 0 && n <= 9999;
  return (
    <div className="request">
      <div className="summary-line">
        <strong>Цена по запросу</strong>
        <span>Расчёт по количеству и комплектации</span>
      </div>
      <div className="product-actions">
        <Call />
        <Favorite item={item} />
      </div>
      <Socials />
      <div className="enhance">
        {item.sizes.length > 0 && (
          <fieldset>
            <legend>Размер</legend>
            <div className="sizes">
              {[...item.sizes, ""].map((s) => (
                <button
                  type="button"
                  onClick={() => choose(s)}
                  aria-pressed={s === size}
                  key={s}
                >
                  {s || "Уточню позже"}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div className="qty-add">
          <div className="count">
            <button
              aria-label="Уменьшить количество"
              disabled={!valid || n === 1}
              onClick={() => count(String(n - 1))}
            >
              <Minus />
            </button>
            <input
              aria-label="Количество"
              type="text"
              inputMode="numeric"
              value={qty}
              maxLength={4}
              onChange={(e) => count(e.target.value.replace(/\D/g, ""))}
              onBlur={() => {
                if (!valid) count("1");
              }}
            />
            <button
              aria-label="Увеличить количество"
              disabled={!valid || n === 9999}
              onClick={() => count(String(n + 1))}
            >
              <Plus />
            </button>
          </div>
          <button
            className="btn stroke"
            disabled={!valid}
            onClick={() => add(item.id, size, n)}
          >
            <ShoppingBag />В подборку
          </button>
        </div>
        <small>
          {item.sizes.length
            ? "Добавляйте разные размеры отдельными строками. "
            : ""}
          Подборку можно отправить менеджеру.
        </small>
        <CopyText value={site + item.url} label="Скопировать ссылку" />
      </div>
    </div>
  );
}
export function Compare() {
  const { items } = useStore(),
    [selected, pick] = useState(items.slice(0, 3).map((p) => p.id));
  const swap = (list: string[], i: number, id: string) =>
    list.map((value, j) => (j === i ? id : value === id ? list[i] : value));
  useEffect(() => {
    const current = new URLSearchParams(location.search).get("model");
    if (current && items.some((p) => p.id === current)) {
      const token = requestAnimationFrame(() =>
        pick((list) => swap(list, 0, current)),
      );
      return () => cancelAnimationFrame(token);
    }
  }, [items]);
  const fields = [
    ["weight", "Вес"],
    ["parts", "Комплектация"],
    ["fabric", "Материал"],
    ["term", "Срок пошива"],
  ] as const;
  return (
    <div className="compare">
      <div
        className="compare-grid"
        role="region"
        aria-label="Модели для сравнения"
        tabIndex={0}
      >
        {selected.map((id, i) => {
          const x = items.find((p) => p.id === id)!;
          return (
            <article key={i}>
              <label className="enhance">
                Модель {i + 1}
                <span className="model-select">
                  <span aria-hidden="true">
                    Сменить <ArrowUpDown />
                  </span>
                  <select
                    aria-label={"Выбрать модель " + (i + 1)}
                    value={id}
                    onChange={(e) => pick(swap(selected, i, e.target.value))}
                  >
                    {items.map((p) => (
                      <option key={p.id} value={p.id}>
                        {short(p)}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
              <a href={x.url}>
                <img src={thumb(x.image, 720)} alt={x.alt} />
                <h2>
                  {short(x)}
                  <ArrowUpRight />
                </h2>
              </a>
              <dl>
                {fields.map(([key, label]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{x[key] || "Уточните у менеджера"}</dd>
                  </div>
                ))}
              </dl>
              <a className="back" href={x.url}>
                Подробнее <ArrowRight />
              </a>
            </article>
          );
        })}
      </div>
    </div>
  );
}

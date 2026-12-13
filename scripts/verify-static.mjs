// Inspect the exported documents, not their client-side React payloads.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { gzipSync } from "node:zlib";
const dir = resolve(process.argv[2] || "out");
const read = (file) => readFileSync(join(dir, file), "utf8");
const data = JSON.parse(readFileSync("src/data/collection.json", "utf8"));
const site = "https://xn--36-6kcao2dwaf3k.xn--p1ai";
const pages = [
  "/",
  "/catalog/",
  "/compare/",
  "/contact/",
  ...data.map((p) => "/catalog/" + p.id + "/"),
];
const titles = new Set(),
  descriptions = new Set(),
  refs = new Set();
let count = 0;
const errors = [];
function check(ok, message) {
  count++;
  if (!ok) errors.push(message);
}
function target(url, base = "/") {
  const u = new URL(url.replaceAll("&amp;", "&"), site + base);
  if (u.origin !== site) return;
  const file =
    decodeURIComponent(u.pathname) +
    (u.pathname.endsWith("/") ? "index.html" : "");
  refs.add(file);
  if (u.hash && u.hash.length > 1 && existsSync(join(dir, file)))
    check(
      read(file).includes('id="' + decodeURIComponent(u.hash.slice(1)) + '"'),
      base + " missing anchor " + url,
    );
}
const locs = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(
  (m) => m[1],
);
check(
  locs.length === pages.length && pages.every((p) => locs.includes(site + p)),
  "sitemap should cover every public URL exactly once",
);
const robots = read("robots.txt");
check(
  robots.includes("Sitemap: " + site + "/sitemap.xml") &&
    !/^Disallow:\s*\/\s*$/im.test(robots),
  "robots.txt",
);
for (const file of [
  "favicon.ico",
  "favicon.svg",
  "apple-touch-icon.png",
  "404.html",
  "yandex_40b673b993338f11.html",
])
  target("/" + file);
for (const path of pages) {
  const source = read(path + "index.html");
  const html = source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const meta = (key) =>
    html.match(
      new RegExp('<meta (?:name|property)="' + key + '" content="([^"]*)"'),
    )?.[1];
  const title = html.match(/<title>(.+?)<\/title>/)?.[1],
    description = meta("description");
  const verify = (ok, label) => check(ok, path + " " + label);
  verify(
    title && title.length > 16 && !titles.has(title),
    "empty or duplicate title",
  );
  verify(
    description && description.length > 45 && !descriptions.has(description),
    "short or duplicate description",
  );
  titles.add(title);
  descriptions.add(description);
  verify(!/<meta\b[^>]*noindex/i.test(html), "noindex");
  verify((html.match(/<h1\b/g) || []).length === 1, "one H1");
  verify(html.includes('<html lang="ru"'), "document language");
  verify(
    html.includes('rel="canonical" href="' + site + path + '"'),
    "canonical",
  );
  verify(
    meta("og:url") === site + path &&
      meta("og:title") === title &&
      meta("og:description") === description,
    "Open Graph",
  );
  verify(
    meta("og:image")?.startsWith(site + "/") &&
      meta("twitter:card") === "summary_large_image",
    "social preview",
  );
  if (meta("og:image")) target(meta("og:image"));
  verify(
    meta("google-site-verification") ===
      "S247pV9rj4NrXLqqU0EscFlY73aGiRyO-bfPHkcgorM" &&
      meta("yandex-verification") === "40b673b993338f11",
    "site verification",
  );
  verify(
    [
      "tel:+79515596622",
      "https://t.me/snaryaga36",
      "https://vk.ru/club240233552",
      "https://wa.me/79515596622",
      "mailto:info@снаряга36.рф",
    ].every((u) => html.includes('href="' + u + '"')),
    "contact channels",
  );
  const graph = [
    ...source.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
    ),
  ].flatMap((m) => JSON.parse(m[1])["@graph"]);
  const schema = (type) => graph.find((node) => node["@type"] === type);
  verify(
    path === "/"
      ? schema("Organization") && schema("WebSite") && schema("FAQPage")
      : schema("BreadcrumbList") && !schema("FAQPage"),
    "structured data",
  );
  if (path === "/contact/")
    verify(schema("ContactPage") && schema("Organization"), "contact schema");
  if (path === "/" || path === "/catalog/") {
    const list = schema("ItemList")?.itemListElement;
    verify(
      list?.length === data.length &&
        data.every(
          ({ id }, i) =>
            html.includes('href="/catalog/' + id + '/"') &&
            list[i].url === site + "/catalog/" + id + "/",
        ),
      "static catalog and schema",
    );
  }
  const row = data.find((p) => path === "/catalog/" + p.id + "/");
  if (row) {
    const product = schema("Product");
    verify(
      product?.name === row.name &&
        product.sku === row.id &&
        product.url === site + path &&
        product.image[0] === site + row.images.main,
      "SKU and product metadata",
    );
    verify(
      !product?.offers && !product?.aggregateRating,
      "no unverified price or rating",
    );
    verify(
      html.includes('class="specs"') && html.includes("Цена по запросу"),
      "static details",
    );
  }
  for (const m of html.matchAll(/\b(?:src|href|poster)="([^"]+)"/gi))
    target(m[1], path);
  for (const m of html.matchAll(/\b(?:image)?srcset="([^"]+)"/gi))
    for (const s of m[1].split(",")) target(s.trim().split(/\s+/)[0], path);
  for (const tag of html.match(/<img\b[^>]*>/g) || [])
    verify(/\balt=/.test(tag), "image without alt");
  for (const tag of html.match(/<video\b[^>]*>/g) || [])
    verify(
      tag.includes('preload="none"') && !tag.includes("autoPlay"),
      "video preload",
    );
}
for (const p of data)
  for (const url of [
    p.images.main,
    p.images.hover,
    ...(p.gallery || []).map((x) => x.src),
  ]) {
    target(url);
    for (const width of [360, 720])
      target("/derived/" + basename(url) + "-" + width + ".webp");
  }
let bytes = 0;
for (const file of readdirSync(dir, { recursive: true })) {
  const info = statSync(join(dir, file));
  if (!info.isFile()) continue;
  bytes += info.size;
  if (file.endsWith(".css"))
    for (const m of read(file).matchAll(/url\(["']?(\/[^"')]+)["']?\)/g))
      target(m[1]);
}
for (const ref of refs)
  check(
    existsSync(join(dir, ref)) && statSync(join(dir, ref)).isFile(),
    "missing " + ref,
  );
console.log(
  pages.length +
    " pages, " +
    refs.size +
    " distinct paths, " +
    (bytes / 1048576).toFixed(2) +
    " MiB. Home: " +
    Buffer.byteLength(read("index.html")) +
    " bytes, gzip " +
    gzipSync(read("index.html")).length,
);
console.log(count + " checks, " + errors.length + " failed");
for (const message of errors) console.error(message);
if (errors.length) process.exitCode = 1;

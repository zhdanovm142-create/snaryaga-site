import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const out = resolve(process.env.AUDIT_REPORT_DIR || 'reports/site-audit');
mkdirSync(out, { recursive: true });
const config = JSON.parse(readFileSync('audit.config.json', 'utf8'));
const { PRODUCTS } = await import(pathToFileURL(join(root, 'src/data/products.ts')).href);
const findings = [];
const add = (id, severity, title, evidence, fix) => findings.push({ id, severity, title, evidence, fix });
const ids = new Set();
const names = new Set();
const imageOwners = new Map();
for (const product of PRODUCTS) {
  const { id, name, images, alt } = product;
  if (ids.has(id)) add(`catalog.id.${id}`, 'error', 'Повторяющийся ID товара', id, 'Назначить уникальный ID, обновить связи.');
  if (names.has(name)) add(`catalog.name.${id}`, 'warning', 'Повторяющееся название', name, 'Проверить, это дубль или вариант товара.');
  ids.add(id); names.add(name);
  const expected = config.approvedProductNames[id];
  if (expected && name !== expected) add(`catalog.approved-name.${id}`, 'error', 'Название расходится с уточнением владельца', { id, actual: name, expected }, 'Согласовать всю карточку: название, категорию, состав, фото и связанные подписи.');
  if (images.main === images.hover) add(`catalog.same-view.${id}`, 'warning', 'Два ракурса используют один файл', { id, image: images.main }, 'Показывать одну миниатюру либо добавить настоящий второй ракурс.');
  for (const [view, src] of Object.entries(images)) {
    if (!alt?.[view]?.trim()) add(`catalog.alt.${id}.${view}`, 'error', 'У изображения нет описания', { id, view, src }, 'Описать товар и фактический ракурс.');
    if (src.startsWith('/')) {
      const file = join(root, 'public', src);
      if (!existsSync(file)) add(`catalog.asset.${id}.${view}`, 'error', 'Нет файла изображения', { id, src }, 'Исправить путь или восстановить файл.');
    }
    if (!imageOwners.has(src)) imageOwners.set(src, new Set());
    imageOwners.get(src).add(id);
  }
  for (const related of product.boughtTogether || []) {
    if (!PRODUCTS.some(p => p.id === related)) add(`catalog.related.${id}.${related}`, 'error', 'Ссылка на отсутствующий товар', { id, related }, 'Обновить список сопутствующих товаров.');
  }
  if (product.features?.some(f => /выгоднее поштучно/i.test(f.title)) && /выгоднее, чем по отдельности|выгода относительно/i.test(`${product.description} ${product.longDescription}`)) {
    add(`catalog.contradiction.${id}`, 'warning', 'Противоречие в описании выгоды', { id, title: 'Выгоднее поштучно', description: product.description }, 'Согласовать заголовок преимущества с описанием покупки набора.');
  }
}
for (const [src, owners] of imageOwners) if (owners.size > 1) {
  add(`catalog.reused-image.${src}`, 'warning', 'Один файл используется у разных товаров', { src, products: [...owners] }, 'Визуально проверить соответствие; совпадение само по себе не доказывает ошибку.');
}
const sourceChecks = [
  ['src/components/site/ProductDetailModal.tsx', 'source.scroll-float', /setShowTop\(el\.scrollTop > 400\)/, /float-right/, 'Кнопка, зависящая от прокрутки, участвует в обтекании', 'Подтверждённый ранее скачок 913 → 857 px. Проверить тестом геометрии; вынести кнопку из потока.'],
  ['next.config.ts', 'source.ignored-types', /ignoreBuildErrors:\s*true/, null, 'Сборка игнорирует ошибки TypeScript', 'Обязательная отдельная проверка tsc --noEmit.'],
];
for (const [file, id, first, second, title, fix] of sourceChecks) {
  const source = readFileSync(file, 'utf8');
  if (first.test(source) && (!second || second.test(source))) add(id, 'warning', title, { file, kind: 'source-signal; requires runtime verification' }, fix);
}
const report = { generatedAt: new Date().toISOString(), products: PRODUCTS.length, findings, manualReview: config.manualReview };
writeFileSync(join(out, 'catalog.json'), JSON.stringify(report, null, 2));
writeFileSync(join(out, 'catalog-data.json'), JSON.stringify(PRODUCTS, null, 2));
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const cards = PRODUCTS.map(p => `<article><h2>${escape(p.name)}</h2><p>${escape(p.id)} · ${escape(p.category)}</p><div class="photos">${['main','hover'].map(k=>`<figure><img loading="lazy" src="${escape(new URL(p.images[k], config.siteUrl))}" alt="${escape(p.alt[k])}"><figcaption>${escape(k)}: ${escape(p.alt[k])}<br>${escape(p.images[k])}</figcaption></figure>`).join('')}</div><p>${escape(p.description)}</p></article>`).join('');
writeFileSync(join(out, 'catalog-review.html'), `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>СНАРЯГА36 — сверка каталога</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#eee;color:#111}.catalog{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px}article{background:white;padding:16px}h2{font-size:20px}.photos{display:flex;gap:8px}figure{margin:0;width:50%;min-width:0}img{width:100%;height:300px;object-fit:contain}figcaption{overflow-wrap:anywhere;font-size:13px}</style><h1>Визуальная сверка ${PRODUCTS.length} товаров</h1><p>Фотографии загружаются с живого сайта. Это лист проверки человеком, а не автоматическое подтверждение правильности товара.</p><main class="catalog">${cards}</main></html>`);
console.log(`Catalog: ${PRODUCTS.length} products; ${findings.filter(f=>f.severity==='error').length} errors, ${findings.filter(f=>f.severity==='warning').length} warnings → ${out}`);
process.exitCode = findings.some(f => f.severity === 'error') ? 1 : 0;

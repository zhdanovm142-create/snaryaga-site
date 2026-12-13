// Offline editor generator and conservative importer. No network or runtime database.
import { createHash, randomUUID } from "node:crypto";
import {
  readFile,
  writeFile,
  mkdir,
  stat,
  rename,
  rm,
  access,
} from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { validate } from "./catalog-data.mjs";
const catalog = "src/data/collection.json";
const products = JSON.parse(await readFile(catalog, "utf8"));
const files = validate(products);
const revision = createHash("sha256")
  .update(JSON.stringify(products))
  .digest("hex");
const [mode, pack] = process.argv.slice(2);
if (mode === "import") {
  if (!pack || (await stat(pack)).size > 90 * 1024 * 1024)
    throw Error("Укажите один файл изменений до 90 МБ.");
  const changes = JSON.parse(await readFile(pack, "utf8"));
  if (changes.format !== "sn36-1" || changes.revision !== revision)
    throw Error(
      "Другая версия каталога. Сверьте изменения с актуальным редактором.",
    );
  const incoming = changes.products;
  const requested = validate(incoming);
  if (products.some((p) => !incoming.some((x) => x.id === p.id)))
    throw Error("Импорт не поддерживает удаление или переименование адресов.");
  const prepared = [];
  for (const file of requested) {
    if (files.has(file)) {
      await access(join("public", file));
      continue;
    }
    const input = changes.images?.[file];
    if (
      !/^\/products-opt\/editor-[a-f0-9]{32}\.webp$/.test(file) ||
      typeof input !== "string" ||
      !/^data:image\/(?:jpeg|png|webp);base64,/.test(input)
    )
      throw Error("Неизвестный файл " + file);
    const bytes = Buffer.from(input.split(",")[1], "base64");
    const photo = sharp(bytes, { limitInputPixels: 48000000 });
    if (!["webp", "jpeg", "png"].includes((await photo.metadata()).format))
      throw Error("Формат фото не поддерживается");
    prepared.push([
      join("public", file),
      await photo
        .rotate()
        .resize({ width: 1440, withoutEnlargement: true })
        .webp({ quality: 87 })
        .toBuffer(),
    ]);
  }
  const made = [],
    tmp = catalog + "." + randomUUID() + ".tmp";
  try {
    for (const [file, bytes] of prepared) {
      await writeFile(file, bytes, { flag: "wx" });
      made.push(file);
    }
    await writeFile(tmp, JSON.stringify(incoming, null, 2) + "\n", {
      flag: "wx",
    });
    await rename(tmp, catalog);
  } catch (error) {
    await Promise.all([...made, tmp].map((file) => rm(file, { force: true })));
    throw error;
  }
  console.log(
    "Импорт завершён. Карточек " +
      incoming.length +
      ", новых фото " +
      prepared.length +
      ". Проверьте git diff, затем выполните bun run build и bun run verify.",
  );
} else {
  const preview = {};
  for (const file of files) {
    const bytes = await sharp(join("public", file))
      .rotate()
      .resize({ width: 360, withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer();
    preview[file] = "data:image/webp;base64," + bytes.toString("base64");
  }
  const template = await readFile("scripts/manager.html", "utf8");
  const payload = JSON.stringify({ products, revision, preview }).replaceAll(
    "<",
    "\\u003c",
  );
  await mkdir("reports", { recursive: true });
  const target = "reports/SN36_Editor.html";
  const font = await readFile("assets/fonts/oswald-ru.woff2");
  await writeFile(
    target,
    template
      .replace("/*CATALOG*/", () => payload)
      .replace("FONT_RU", () => font.toString("base64")),
  );
  console.log("Готов " + target + ". Открывается локально двойным щелчком.");
}

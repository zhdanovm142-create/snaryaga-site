// Build the responsive catalog without ever writing to an original.
import { readFile, mkdir, copyFile, rm } from "node:fs/promises";
import { join, basename } from "node:path";
import sharp from "sharp";
const products = JSON.parse(await readFile("src/data/collection.json", "utf8"));
import { validate } from "./catalog-data.mjs";
const files = validate(products);
const dest = "public/derived";
await rm(dest, { recursive: true, force: true });
await mkdir(dest, { recursive: true });
for (const file of files) {
  const source = await readFile(join("public", file));
  for (const width of [360, 720]) {
    await sharp(source)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 81 })
      .toFile(join(dest, basename(file) + "-" + width + ".webp"));
  }
}
// Crop only the hero derivative. The product gallery always keeps the original.
for (const p of products.filter((x) => x.featured)) {
  const input = await readFile(join("public", p.images.main));
  for (const width of [480, 920]) {
    const picture = sharp(input).rotate().resize({ width });
    const { data, info } = await picture
      .raw()
      .toBuffer({ resolveWithObject: true });
    const height = Math.min(info.height, Math.round(width * 1.14));
    const top = Math.round((info.height - height) * 0.11);
    await sharp(data, { raw: info })
      .extract({ top, left: 0, width, height })
      .webp({ quality: 69, effort: 5 })
      .toFile(join(dest, p.id + "-cover-" + width + ".webp"));
  }
}
await sharp("public/tech-ir-poster.jpg")
  .resize({ width: 540, withoutEnlargement: true })
  .webp({ quality: 66 })
  .toFile(join(dest, "video-poster.webp"));
for (const family of ["oswald", "inter"])
  for (const range of ["ru", "latin"]) {
    const name = family + "-" + range + ".woff2";
    await copyFile(join("assets/fonts", name), join(dest, name));
  }
console.log(
  products.length + " products · " + files.size + " source images validated",
);

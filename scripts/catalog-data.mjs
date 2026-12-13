import { basename } from "node:path";
export function validate(products) {
  const ids = new Set(),
    names = new Set(),
    files = new Set();

  if (!Array.isArray(products) || !products.length)
    throw Error("Empty catalog");
  for (const p of products) {
    if (!p || typeof p.id !== "string") throw Error("Invalid ID");
    if (p.id?.length > 90) throw Error("ID too long");
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id) || ids.has(p.id))
      throw Error("Invalid or duplicate id: " + p.id);
    ids.add(p.id);
    for (const key of ["name", "description", "group", "category", "price"])
      if (!p[key]?.trim()) throw Error(p.id + " missing " + key);
    if (names.has(p.name)) throw Error("Duplicate name " + p.name);
    if (p.price !== "По запросу")
      throw Error(p.id + " price must be По запросу");
    if (
      !p.specs?.length ||
      p.specs.some((x) => !x.label.trim() || !x.value.trim()) ||
      new Set(p.specs.map((x) => x.label)).size !== p.specs.length
    )
      throw Error(p.id + " needs unique, nonempty specs");
    if (
      p.gallery?.some((shot, i) =>
        [
          p.images.main,
          p.images.hover,
          ...p.gallery.slice(0, i).map((a) => a.src),
        ].includes(shot.src),
      )
    )
      throw Error(p.id + " duplicate photo in gallery");
    for (const key of ["leadTime", "summary", "imageCaption"])
      if (p[key] != null && typeof p[key] !== "string")
        throw Error(p.id + " invalid " + key);
    if (p.sizes && (!Array.isArray(p.sizes) || p.sizes.some((x) => !x.trim())))
      throw Error(p.id + " invalid sizes");
    if (p.boughtTogether && !Array.isArray(p.boughtTogether))
      throw Error(p.id + " invalid links");
    names.add(p.name);
    const photos = [
      ...["main", "hover"].map((k) => ({ src: p.images[k], alt: p.alt[k] })),
      ...(p.gallery || []),
    ];
    for (const { src, alt } of photos) {
      if (
        !/^\/products(-opt)?\/[a-zA-Z0-9_-]+\.(webp|jpg|jpeg|png)$/.test(src) ||
        !alt?.trim()
      )
        throw Error(p.id + " invalid photo " + src);
      files.add(src);
    }
    if (p.sizes && new Set(p.sizes).size !== p.sizes.length)
      throw Error("Duplicate sizes " + p.id);
  }
  const ranks = products.filter((p) => p.featured).map((p) => p.featured);
  if (
    !ranks.length ||
    ranks.some((n) => !Number.isInteger(n) || n < 1) ||
    new Set(ranks).size !== ranks.length
  )
    throw Error(
      "Set a distinct positive featured rank for each cover, at least one required",
    );
  if (new Set([...files].map((file) => basename(file))).size !== files.size)
    throw Error("Use unique image filenames across directories");
  for (const p of products)
    for (const id of p.boughtTogether || [])
      if (!ids.has(id) || id === p.id)
        throw Error("Invalid recommendation " + p.id);
  return files;
}

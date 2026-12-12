// Writes a lean, committable catalog and saves each product image as public/products/<id>.jpg.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "catalog", "products.json");
const out = join(root, "data", "catalog.json");
const images = join(root, "public", "products");

const raw = JSON.parse(readFileSync(src, "utf8"));
const seen = new Set();
const products = [];
let saved = 0;

rmSync(images, { recursive: true, force: true });
mkdirSync(images, { recursive: true });

for (const p of raw) {
  const id = Number(p.id);
  const price = Number(p.price_inr);
  if (!Number.isInteger(id) || seen.has(id) || !p.name || !Number.isFinite(price) || price <= 0) {
    console.warn(`skipping invalid product: ${JSON.stringify({ id: p.id, name: p.name })}`);
    continue;
  }
  seen.add(id);
  const jpeg = /^data:image\/jpeg;base64,(.+)$/.exec(String(p.image ?? ""));
  if (jpeg) {
    writeFileSync(join(images, `${id}.jpg`), Buffer.from(jpeg[1], "base64"));
    saved++;
  } else {
    console.warn(`no jpeg image for product ${id}`);
  }
  products.push({
    id,
    category: String(p.category ?? "").trim(),
    type: String(p.type ?? "").trim(),
    name: String(p.name).replace(/\s+/g, " ").trim(),
    price_inr: Math.round(price * 100) / 100,
    store: String(p.store ?? "").trim(),
    description: String(p.description ?? "").trim(),
    keywords: Array.isArray(p.keywords) ? p.keywords.map((k) => String(k).trim()).filter(Boolean) : [],
  });
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(products));
console.log(`wrote ${products.length} products to ${out}`);
console.log(`saved ${saved} images to ${images}`);

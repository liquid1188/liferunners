// The gear store's own product list, read when the site is built.
// Add or change a product in the store and it changes here at the next rebuild. Ordering still happens in the store.
import fs from "node:fs";
const STORE = "https://stores.inksoft.com/liferunners";
const SNAP = new URL("./gear-snapshot.json", import.meta.url);
const UA = "LIFERunnersSiteBuild/1.0 (static site build for liferunners.org by Lickity Split Web Design)";

async function get(path) {
  const r = await fetch(`${STORE}/Api2/${path}`, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) throw new Error(`store answered ${r.status}`);
  const j = await r.json();
  if (!j.OK) throw new Error("store answered not OK");
  return j.Data;
}
const nice = (s) => String(s || "").replace(/^LR-/i, "").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()).replace(/\bLr\b/g, "LR");

export default async function () {
  try {
    if (process.env.WP_CACHE && fs.existsSync(SNAP)) throw new Error("using the saved copy while working on the design");
    const [list, cats] = await Promise.all([get("GetProductBaseList?Format=JSON&ProductType=all&IncludePrices=true"), get("GetProductCategories?Format=JSON")]);
    // Jerseys first: men, ladies, youth. Then the rest in the store's order.
    const lead = ["Mens", "Ladies", "Youth", "Outerwear Gear", "Accessory Gear", "Vehicle Gear", "Sale"];
    cats.sort((a, b) => (lead.indexOf(nice(a.Name)) + 1 || 99) - (lead.indexOf(nice(b.Name)) + 1 || 99));
    const catOf = {};
    for (const c of cats) for (const id of c.ItemIds || []) (catOf[id] = catOf[id] || []).push(nice(c.Name));
    const products = list.filter((p) => p.Active !== false).map((p) => {
      const style = (p.Styles || []).find((s) => s.IsDefault) || (p.Styles || [])[0] || {};
      const img = style.ImageFilePath_Front || "";
      // The store puts a letter in front of each name to set its order ("C-Mens Performance Short Sleeve Jersey"). Keep the order, hide the letter.
      const raw = String(p.Name || "").trim(), m = raw.match(/^([A-Z])-\s*(.+)$/);
      return { id: p.ID, name: m ? m[2] : raw, sort: m ? m[1] : "ZZ", price: p.UnitPrice, sale: p.SalePrice, image: img ? "https://stores.inksoft.com" + img : "", url: `${STORE}/shop/product-detail/${p.ID}`, cats: catOf[p.ID] || [] };
    }).filter((p) => p.name && p.image);
    const rank = Object.fromEntries(cats.map((c, i) => [nice(c.Name), i]));
    products.sort((a, b) => (rank[a.cats[0]] ?? 99) - (rank[b.cats[0]] ?? 99) || a.sort.localeCompare(b.sort) || a.name.localeCompare(b.name));
    const categories = cats.map((c) => ({ name: nice(c.Name), count: products.filter((p) => p.cats.includes(nice(c.Name))).length })).filter((c) => c.count);
    const out = { ok: true, store: `${STORE}/shop/home`, products, categories };
    fs.writeFileSync(SNAP, JSON.stringify(out));
    return out;
  } catch (e) {
    // The store did not answer. Show the last list that worked instead of an empty page.
    if (fs.existsSync(SNAP)) return { ...JSON.parse(fs.readFileSync(SNAP, "utf8")), ok: false };
    return { ok: false, store: `${STORE}/shop/home`, products: [], categories: [] };
  }
}

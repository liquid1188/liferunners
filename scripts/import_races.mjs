// One-time import of the race pages from the current site: the 12 on his Races page (2012 to 2024),
// then five older pages that his Races page does not list (2008 to 2011 and the St. Pio Relay in Italy).
// These pages are not in WordPress's feed, so they are copied once and then edited in the site editor.
// Reads saved copies of the pages from a folder:  node scripts/import_races.mjs /path/to/saved/pages
import fs from "node:fs";
import { parse } from "node-html-parser";
import { makeCleaner, plain } from "../lib/wpclean.js";

const dir = process.argv[2];
const raw = JSON.parse(fs.readFileSync(".cache/wp-raw.json", "utf8"));
const moved = JSON.parse(fs.readFileSync("src/_data/moved.json", "utf8"));
const list = JSON.parse(fs.readFileSync(`${dir}/list.json`, "utf8"));
// Pages that exist on the new site: posts keep their address, plus the rebuilt pages. Anything else links back to WordPress.
const known = new Set(raw.posts.map((p) => `/${p.slug}/`).concat(["/", "/about/", "/relay/", "/join/", "/gear/", "/give/", "/chapters/", "/training/", "/media/", "/races/", "/photos/", "/leaders/", "/creed/", "/help/", "/facts/", "/heroes/", "/africa/", ...list.map((r) => new URL(r.href).pathname)]));
const { clean } = makeCleaner({ moved, known });
const out = [];
for (const r of list) {
  const slug = r.href.replace(/\/$/, "").split("/").pop();
  const root = parse(fs.readFileSync(`${dir}/${slug}.html`, "utf8"));
  const title = plain(r.title);
  out.push({ slug, title, year: Number((title.match(/\b(20\d\d)\b/) || [])[1]) || 0, image: r.img, body: clean(root.querySelector(".portfolio_single_text_holder").innerHTML) });
}
fs.writeFileSync("src/_data/races.json", JSON.stringify({ note: "National race weekends, newest first. Copied once from the current site. Edit them in the site editor. A race with no cover picture is listed under the grid.", items: out }, null, 1) + "\n");
console.log(out.map((o) => `${o.year} ${o.slug} ${o.body.length}`).join("\n"));

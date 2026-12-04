// Places each chapter on the map. Run by hand when the chapter list changes:
//   node scripts/geocode_chapters.mjs
// It reads the chapter list from the Join form snapshot and writes src/_data/chaptergeo.json.
// US chapters are placed at their city (from the zipcodes package, offline). Names that are not
// a city (a county, a region, a school) use the overrides below, else the state's center, marked approx.
import fs from "node:fs";
import zipcodes from "zipcodes";

const OVERRIDE = JSON.parse(fs.readFileSync(new URL("../src/_data/chaptergeo-overrides.json", import.meta.url)));
const list = JSON.parse(fs.readFileSync(new URL("../src/_data/forms-snapshot.json", import.meta.url))).chapters;
const all = Object.values(zipcodes.codes);
const byState = {};
for (const z of all) (byState[z.state] ||= []).push(z);
const center = (zs) => [zs.reduce((a, z) => a + z.latitude, 0) / zs.length, zs.reduce((a, z) => a + z.longitude, 0) / zs.length];
const out = {}, approx = [];
for (const c of list) {
  if (/^\*|no chaps/i.test(c)) continue;
  const ov = OVERRIDE[c];
  if (ov && ov.near) {
    const [city, st] = ov.near.split(", ");
    const zs = all.filter((z) => z.state === st && z.city.toLowerCase() === city.toLowerCase());
    if (zs.length) { const h = center(zs); out[c] = { lat: +h[0].toFixed(3), lng: +h[1].toFixed(3) }; continue; }
  } else if (ov) { out[c] = ov; continue; }
  const m = c.match(/^([A-Z]{2}) - (.+)$/);
  if (!m) { approx.push(c); continue; }
  const [, st, name] = m;
  const tries = [name, name.replace(/\b(County|Area|Metro|Region|Parish|Catholic|High School|School|University|College)\b.*$/i, "").trim(), name.split(/[\/,&]| and /)[0].trim()];
  let hit = null;
  for (const t of tries) {
    const zs = all.filter((z) => z.state === st && z.city.toLowerCase() === t.toLowerCase());
    if (zs.length) { hit = center(zs); break; }
  }
  if (hit) out[c] = { lat: +hit[0].toFixed(3), lng: +hit[1].toFixed(3) };
  else if (byState[st]) { const h = center(byState[st]); out[c] = { lat: +h[0].toFixed(3), lng: +h[1].toFixed(3), approx: true }; approx.push(c); }
  else approx.push(c);
}
fs.writeFileSync(new URL("../src/_data/chaptergeo.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(Object.keys(out).length, "placed;", approx.length, "need a look:\n" + approx.join("\n"));

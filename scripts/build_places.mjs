// Builds src/js/places.json, the offline lookup the team finder uses to turn a ZIP code or
// "City, ST" typed by a visitor into a point on the map. Nothing typed ever leaves the browser.
//   node scripts/build_places.mjs
import fs from "node:fs";
import zipcodes from "zipcodes";
const zips = {}, cities = {};
for (const z of Object.values(zipcodes.codes)) {
  if (!z.latitude || !z.longitude || z.country !== "US") continue;
  zips[z.zip] = [+z.latitude.toFixed(2), +z.longitude.toFixed(2)];
  const k = (z.city + "|" + z.state).toLowerCase();
  (cities[k] ||= []).push([z.latitude, z.longitude]);
}
const city = {};
for (const [k, pts] of Object.entries(cities)) city[k] = [+(pts.reduce((a, p) => a + p[0], 0) / pts.length).toFixed(2), +(pts.reduce((a, p) => a + p[1], 0) / pts.length).toFixed(2)];
fs.writeFileSync(new URL("../src/js/places.json", import.meta.url), JSON.stringify({ zip: zips, city }));
console.log(Object.keys(zips).length, "zips,", Object.keys(city).length, "cities");

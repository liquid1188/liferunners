// Saves a compressed copy of everything the site reads from WordPress into data/wp-snapshot.json.gz.
// The build uses it only when WordPress cannot be reached and no earlier download is on hand.
// Run from the project folder now and then:  node scripts/wp_snapshot.mjs
import fs from "node:fs";
import zlib from "node:zlib";
import { fetchWordPress } from "../lib/wpfetch.js";
const raw = await fetchWordPress();
if (raw.source !== "live" && !process.env.WP_CACHE) { console.error("WordPress did not answer, so the saved copy was left as it was."); process.exit(1); }
const { source, ...keep } = raw;
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/wp-snapshot.json.gz", zlib.gzipSync(JSON.stringify(keep), { level: 9 }));
console.log(`saved ${keep.posts.length} posts and ${keep.pages.length} pages (${(fs.statSync("data/wp-snapshot.json.gz").size / 1e6).toFixed(1)} MB)`);

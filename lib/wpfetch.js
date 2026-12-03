// Reads LIFE Runners' WordPress through its public REST API.
// The site is rebuilt from WordPress, so whatever is published there shows up here.
import fs from "node:fs";
import zlib from "node:zlib";

export const BASE = (process.env.WP_BASE || "https://www.liferunners.org").replace(/\/$/, "");
const API = BASE + "/wp-json/wp/v2";
const CACHE = ".cache/wp-raw.json";            // the last download that worked, kept between builds
const SNAPSHOT = "data/wp-snapshot.json.gz";   // a copy saved in the project, so the very first build can never come up empty

const UA = "LIFERunnersSiteBuild/1.0 (static site build for liferunners.org by Lickity Split Web Design)";
const pause = (ms) => new Promise((s) => setTimeout(s, ms));

async function getJSON(url, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
      const type = r.headers.get("content-type") || "";
      // The host sometimes answers with a browser check instead of data. We do not try to get around it: the build stops and the live site stays as it was.
      if (!type.includes("json")) throw new Error(`WordPress did not answer with data (${r.status}, ${type || "no type"}) for ${url}`);
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      return { data: await r.json(), pages: Number(r.headers.get("x-wp-totalpages") || 1) };
    } catch (e) {
      if (i >= tries - 1) throw e;
      await pause(8000 * (i + 1));
    }
  }
}

// Every page of a list, one request at a time with a short rest, so the WordPress host is never hammered.
async function all(pathAndQuery) {
  const url = (n) => `${API}${pathAndQuery}${pathAndQuery.includes("?") ? "&" : "?"}per_page=100&page=${n}`;
  const first = await getJSON(url(1));
  const out = [...first.data];
  for (let n = 2; n <= first.pages; n++) {
    await pause(250);
    out.push(...(await getJSON(url(n))).data);
  }
  return out;
}

// One download per build, however many parts of the site ask for it.
let memo;
export function fetchWordPress() { return (memo = memo || download()); }

async function download() {
  // WP_CACHE=1 reuses the last download while working on the design. The live build always asks WordPress first.
  if (process.env.WP_CACHE && fs.existsSync(CACHE)) return { ...JSON.parse(fs.readFileSync(CACHE, "utf8")), source: "cache" };
  try {
    const raw = await live();
    fs.mkdirSync(".cache", { recursive: true });
    fs.writeFileSync(CACHE, JSON.stringify(raw));
    return { ...raw, source: "live" };
  } catch (e) {
    // WordPress did not answer (its host sometimes holds automated visitors at a browser check).
    // Build from the last good copy instead, so the site stays up and simply catches up on the next build.
    console.warn(`[wordpress] ${e.message}`);
    if (fs.existsSync(CACHE)) { console.warn("[wordpress] building from the last download that worked"); return { ...JSON.parse(fs.readFileSync(CACHE, "utf8")), source: "cache" }; }
    if (fs.existsSync(SNAPSHOT)) { console.warn("[wordpress] building from the copy saved in the project"); return { ...JSON.parse(zlib.gunzipSync(fs.readFileSync(SNAPSHOT)).toString("utf8")), source: "snapshot" }; }
    throw e;
  }
}

async function live() {
  const categories = await all("/categories?_fields=id,slug,name");
  const pages = await all("/pages?_fields=id,slug,date,modified,title,content,link,parent");
  const posts = await all("/posts?_fields=id,slug,date,modified,title,content,excerpt,categories,link");
  const wall = pages.find((p) => p.slug === "prayers");
  const prayers = wall ? await all(`/comments?post=${wall.id}&order=desc&_fields=id,parent,author_name,date,content`) : [];
  // The Relay page is a kind of page WordPress leaves out of its feed, so its own web page is read instead.
  let relayHtml = "";
  try {
    await pause(250);
    const r = await fetch(BASE + "/race/across/", { headers: { "User-Agent": UA } });
    const t = await r.text();
    if (r.ok && !/sgcaptcha/.test(t)) relayHtml = t;
  } catch { relayHtml = ""; }
  return { fetched: new Date().toISOString(), posts, pages, categories, prayers, relayHtml };
}

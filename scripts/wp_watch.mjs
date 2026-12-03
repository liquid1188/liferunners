// Most of the site follows WordPress on its own. A few pages were rebuilt by hand (Home, About, Chapters, Creed, Give, Facts,
// Help, Leaders, Contact, Join, Photos), and only parts of them follow WordPress. When Pat edits one of those pages, this opens
// a note (a GitHub issue) in the project, once per edit, so the new page can be brought level. Run by the build; it never fails the build.
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const NAMES = { "home-2": ["Home", "/"], about: ["About", "/about/"], "chapters-2": ["Chapters", "/chapters/"], creed: ["Creed", "/creed/"], donate: ["Give", "/give/"], facts: ["Facts of Life", "/facts/"],
  help: ["Help and Healing", "/help/"], jersey: ["About, the jersey", "/about/#jersey"], leaders: ["Leaders", "/leaders/"], represent: ["Chapters, Represent", "/chapters/#represent"], contact: ["Contact", "/contact/"],
  "join-now-2": ["Join", "/join/"], photos: ["Photos", "/photos/"] };
// Pages left off the new site because they were empty or over (see src/_data/wpskip.json). If Pat puts words on one again, say so.
const LEFT = (() => { try { return new Set(JSON.parse(fs.readFileSync("src/_data/wpskip.json", "utf8")).map((s) => s.slug)); } catch { return new Set(); } })();
const watched = (p) => NAMES[p.slug] || (LEFT.has(p.slug) && !p.content.protected);
const AUTO = "These update on their own and need nothing: team updates, devotions, the Prayer Wall, the Media and Dr. Pat lists, team numbers, chapter counts and champion chapters, bishops and their quotes, the history list, the impact list, the Banquet, Lives Saved, Training, the Relay dates, kickoffs, steps, sponsors and map, the Join and photo forms, and every page carried over as written.";

// The words of a page with numbers left out, so a new teammate count or date (which the site picks up on its own) does not raise a note
import crypto from "node:crypto";
export const print = (html) => crypto.createHash("sha1").update(String(html || "").replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/\[\/?[a-z_]+[^\]]*\]/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/[\d,.]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase()).digest("hex").slice(0, 12);

if (process.argv[2] === "--baseline") {                      // node scripts/wp_watch.mjs --baseline   (after bringing pages level)
  const raw = JSON.parse(fs.readFileSync(".cache/wp-raw.json", "utf8")), file = JSON.parse(fs.readFileSync("src/_data/wpseen.json", "utf8"));
  file.pages = Object.fromEntries(raw.pages.filter(watched).map((p) => [p.slug, { changed: p.modified.slice(0, 10), print: print(p.content.rendered) }]));
  fs.writeFileSync("src/_data/wpseen.json", JSON.stringify(file, null, 1) + "\n");
  console.log("Baseline set for", Object.keys(file.pages).length, "pages."); process.exit(0);
}

let raw, seen;
try { raw = JSON.parse(fs.readFileSync(".cache/wp-raw.json", "utf8")); seen = JSON.parse(fs.readFileSync("src/_data/wpseen.json", "utf8")).pages; } catch { console.log("Nothing to compare."); process.exit(0); }
const changed = raw.pages.filter((p) => watched(p) && seen[p.slug] && print(p.content.rendered) !== seen[p.slug].print);
if (!changed.length) { console.log("No hand-rebuilt page has changed in WordPress."); process.exit(0); }
for (const p of changed) {
  const left = !NAMES[p.slug];
  const [name, path] = NAMES[p.slug] || [p.title.rendered.replace(/<[^>]+>/g, "").replace(/&#8220;|&#8221;/g, '"').replace(/&amp;/g, "&"), ""], day = p.modified.slice(0, 10);
  const title = left ? `A page left off the new site has changed: ${name} (${day})` : `WordPress page changed: ${name} (${day})`;
  console.log(title);
  if (!process.env.GH_TOKEN) continue;                       // outside the build, only report
  try {
    const have = execFileSync("gh", ["issue", "list", "--state", "all", "--search", `"${title}" in:title`, "--json", "number", "--jq", "length"], { encoding: "utf8" }).trim();
    if (have !== "0") continue;                               // already noted
    const body = left ? [`Pat changed "${name}" in WordPress on ${day}.`, "", "This page was left off the new site because it was empty or its event was over. If it has real content again (the banquet sign-up page fills up each winter), it needs a home on the new site.", "",
      `1. Open his page: ${p.link}`, "2. If it should be on the new site, take it out of src/_data/wpskip.json. It is then copied over as written on the next build.", '3. Run "node scripts/wp_watch.mjs --baseline" in the project and commit.'].join("\n")
      : [`Pat changed the ${name} page in WordPress on ${day}.`, "", `This page was rebuilt by hand for the new site, so not all of that change shows up on its own.`, "",
      `1. Open his page: ${p.link}`, `2. Open the new page: ${path}`, `3. Bring the new page level in the site editor (/admin). Then run "node scripts/wp_watch.mjs --baseline" in the project and commit, so this page counts as level again.`, "", AUTO].join("\n");
    execFileSync("gh", ["issue", "create", "--title", title, "--body", body], { stdio: "inherit" });
  } catch (e) { console.log("Could not open the note:", String(e.message || e).split("\n")[0]); }
}

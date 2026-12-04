// Everything that comes from LIFE Runners' WordPress: team updates, devotions, the Prayer Wall,
// pages that are carried over as written, and the Media and Dr. Pat lists.
// The site is rebuilt when WordPress changes, so an edit there shows up here with no other step.
import fs from "node:fs";
import { parse } from "node-html-parser";
import { fetchWordPress } from "../../lib/wpfetch.js";
import { makeCleaner, plain } from "../../lib/wpclean.js";
import { buildLists } from "../../lib/lists.js";

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));

// Pages of the new site that were rebuilt by hand. WordPress pages with these addresses are not copied again.
const ROUTES = ["/", "/about/", "/relay/", "/chapters/", "/leaders/", "/dr-pat/", "/media/", "/give/", "/join/", "/contact/", "/creed/", "/banquet/", "/help/",
  "/facts/", "/lives-saved/", "/training/", "/updates/", "/devotions/", "/prayers/", "/gear/", "/races/", "/videos/", "/photos/"];
// WordPress pages whose content now lives on a rebuilt page.
const REBUILT = new Set(["elitechapter", "home-2", "home", "about", "banquet", "bishops", "chapters-2", "contact", "creed", "donate", "facts", "giveform", "help", "history", "impact", "jersey",
  "join-now-2", "leaders", "media", "prayers", "represent", "saves", "speaking", "training", "races", "videos", "photos", "guest-author-form"]);
// WordPress pages that keep their words but get a clearer address.
const PLACE = { elitechapter: "/chapters/elite/", guidelines: null, "guest-authors": "/devotions/authors/", noncashassets: "/give/non-cash/", supporters: "/give/supporters/",
  historyrelay: "/relay/history/", "join-now-confirmation-2": "/join/welcome/" };
const GROUP = { elitechapter: "Chapters", "guest-authors": "Faith", noncashassets: "Give", supporters: "Give", historyrelay: "Events", "join-now-confirmation-2": "Join the Team",
  heroes: "About", africa: "About", mountainmatch: "About", stpio: "Faith" };


let built;
export default function () { return (built = built || build()); }

async function build() {
  const raw = await fetchWordPress();
  const moved = read("./moved.json");
  const skip = new Set(read("./wpskip.json").map((s) => s.slug));
  const catOf = Object.fromEntries(raw.categories.map((c) => [c.id, c.slug]));
  const idToSlug = Object.fromEntries(raw.pages.map((p) => [p.id, p.slug]));

  // Where each carried page lives
  const carried = raw.pages.filter((p) => !skip.has(p.slug) && !REBUILT.has(p.slug) && PLACE[p.slug] !== null && !p.content.protected);
  const pathOf = (p) => PLACE[p.slug] || (p.parent && idToSlug[p.parent] ? `/${idToSlug[p.parent]}/${p.slug}/` : `/${p.slug}/`);
  const races = read("./races.json").items.map((r) => `/race/${r.slug}/`);
  const taken = new Set([...ROUTES, ...races, ...Object.keys(moved), ...Object.values(moved).map((v) => v.split("#")[0]), ...carried.map(pathOf)]);
  const postPath = {};
  for (const p of raw.posts) { const plainPath = `/${p.slug}/`; postPath[p.id] = taken.has(plainPath) ? `/${p.slug}-update/` : plainPath; }
  const known = new Set([...taken, ...Object.values(postPath)].map((s) => s.toLowerCase()));
  const pics = read("./pictures.json");   // captions and notes for some of the pictures
  const { clean, mapHref } = makeCleaner({ moved, known, pics });
  // Devotions and team updates: links and pictures that are gone for good are dropped (data/deadlinks.json, from scripts/check_links.py).
  const deadFile = new URL("../../data/deadlinks.json", import.meta.url);
  const dead = new Set(fs.existsSync(deadFile) ? JSON.parse(fs.readFileSync(deadFile, "utf8")).urls : []);
  const { clean: cleanPost } = makeCleaner({ moved, known, dead, pics });

  // Posts. A post that is password-protected in WordPress (board minutes, for one) stays there: the feed gives only its title, and it is not public.
  const posts = raw.posts.filter((p) => !p.content.protected).map((p) => {
    const cats = p.categories.map((id) => catOf[id]);
    const kind = cats.includes("devotions") ? "devotion" : cats.includes("updates") ? "update" : cats.includes("podcast") ? "podcast" : cats.includes("admin") ? "admin" : "other";
    const title = plain(p.title.rendered);
    const by = kind === "devotion" ? (title.match(/\)\s+by\s+(.+)$/i) || title.match(/\sby\s+([^()]+)$/i) || [])[1] || "" : "";
    return { id: p.id, slug: p.slug, path: postPath[p.id], kind, date: p.date.slice(0, 10), year: Number(p.date.slice(0, 4)), title, by: by.trim(),
      excerpt: plain(p.excerpt.rendered).replace(/\s*(?:\[…\]|…|\[&hellip;\])\s*$/, "…"), html: cleanPost(p.content.rendered) };
  }).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
  const of = (k) => posts.filter((p) => p.kind === k);
  // Newer and older neighbours within the same kind, for the links at the foot of a post
  for (const k of ["update", "devotion", "podcast", "admin", "other"]) {
    const list = of(k);
    list.forEach((p, i) => { p.newer = i > 0 ? { title: list[i - 1].title, path: list[i - 1].path } : null; p.older = i < list.length - 1 ? { title: list[i + 1].title, path: list[i + 1].path } : null; });
  }

  // Pages carried over as written
  const pages = carried.map((p) => ({ slug: p.slug, path: pathOf(p), group: GROUP[p.slug] || (p.parent && idToSlug[p.parent] === "videos" ? "Media" : ""), title: plain(p.title.rendered),
    html: clean(p.content.rendered), modified: p.modified.slice(0, 10) }));
  const page = Object.fromEntries(raw.pages.map((p) => [p.slug, { title: plain(p.title.rendered), html: clean(p.content.rendered), modified: p.modified.slice(0, 10) }]));

  // Prayer Wall
  const prayers = raw.prayers.filter((c) => !c.parent).map((c) => ({ id: c.id, name: c.author_name, date: c.date.slice(0, 10), html: clean(c.content.rendered) }));

  // Media and talks, read from the two long lists Pat keeps in WordPress (see lib/lists.js)
  const html = (slug) => (raw.pages.find((p) => p.slug === slug) || {}).content?.rendered || "";
  const { media, talks } = buildLists({ speakingHtml: html("speaking"), mediaHtml: html("media"), rules: read("./listrules.json") });
  // A line that links to one of his own posts or pages opens that page on the new site
  const here = (u) => { const m = u && mapHref(u); return m ? m.href : u; };
  for (const i of [...media, ...talks]) { i.url = here(i.url); for (const l of i.more) l.url = here(l.url); }

  // Relay: dates and kickoffs as written on the Relay page in WordPress. Used only when every part is found.
  let relay = null;
  try {
    const root = parse(raw.relayHtml || "");
    const holder = root.querySelector(".portfolio_single_text_holder");
    const head = plain((root.querySelector("title") || {}).innerHTML || "");
    const tm = head.match(/^(\d{4})\s+(.*?)\s*\(([^)]+)\)/);
    if (holder && tm) {
      const text = holder.innerHTML.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ");
      const dec = (t) => plain(t);
      const kick = [];
      for (const leg of ["WEST", "EAST", "SOUTH", "NORTH"]) {
        const m = text.match(new RegExp(`\\*\\s*${leg} kickoff\\s*\\(([^)]+)\\):\\s*([^\\n]+)`, "i"));
        if (m) kick.push({ leg: leg[0] + leg.slice(1).toLowerCase(), when: dec(m[1]), text: dec(m[2]).replace(/\s+/g, " ").trim() });
      }
      const fin = text.match(/\*\s*FINISH LINE\s*\(([^)]+)\):\s*([^\n]+)/i);
      const miles = (text.match(/covering\s+([\d,]+)\s+miles/i) || [])[1];
      if (kick.length === 4 && fin) {
        const [a, b] = tm[3].split(/\s*[-–]\s*/);
        relay = { title: `${tm[1]} ${tm[2]}`, dates: b ? `${a} to ${b}, ${tm[1]}` : `${tm[3]}, ${tm[1]}`, miles: miles || "", kickoffs: kick, finish: { when: dec(fin[1]), text: dec(fin[2]).replace(/\s+/g, " ").trim() } };
        // The rest of what changes each season: the opening lines, news links, the five steps, sponsors, and the course map
        const hc = clean(holder.innerHTML);
        const KEEP = new Set(["LIFE", "LIFER", "NYC", "USA", "FAQ", "REMEMBER"]);
        const calm = (h) => h.replace(/(^|>)([^<]+)/g, (all, lead, t) => lead + t.replace(/\b[A-Z][A-Z]{2,}\b/g, (w) => (KEEP.has(w) ? w : w.toLowerCase())))
          .replace(/LIFE runners creed/g, "LIFE Runners Creed").replace(/LIFE runners/g, "LIFE Runners").replace(/(^(?:<[^>]+>)*|[.!?]\s+(?:<[^>]+>)*)([a-z])/g, (all, lead, c) => lead + c.toUpperCase());
        const opening = plain((hc.match(/<p>((?:(?!<\/p>)[\s\S])*largest spanning[\s\S]*?)<\/p>/) || [])[1] || "");
        const upTo = opening.match(/^[\s\S]*?\(?\b20\d\d\)?\./);
        if (upTo) relay.intro = upTo[0].trim();
        const firstList = hc.slice(0, hc.search(/COURSE/) > -1 ? hc.search(/COURSE/) : 0).match(/<ul>([\s\S]*?)<\/ul>/);
        const press = firstList ? [...firstList[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1].match(/^(.*?)\s*\(([^()]*\d{4})\)\s*:\s*<a href="([^"]+)"[^>]*>([^<]+)<\/a>/)).filter(Boolean)
          .map((m) => ({ outlet: plain(m[1]), date: m[2].trim(), title: plain(m[4]).replace(/[.!]+$/, ""), url: m[3].replace(/&amp;/g, "&") })) : [];
        if (press.length) relay.press = press;
        const steps = [1, 2, 3, 4, 5].map((n) => (hc.match(new RegExp(`<strong>STEP\\s*${n}\\s*:?<\\/strong>\\s*:?\\s*([\\s\\S]*?)(?:<br>|<\\/p>)`)) || [])[1]).map((h) => (h ? calm(h.trim()) : ""));
        if (steps.every(Boolean)) {
          relay.steps = steps;
          relay.registerUrl = (steps[1].match(/^(?:<strong>)?<a href="([^"]+)"/) || [])[1] || "";
          const opens = plain(steps[1]).match(/\(opens ([^)]+)\)/i);
          relay.registerNote = opens ? `Registration for 5K legs opens ${opens[1]}.` : "";
        }
        const sp = hc.match(/<strong>(\d{4}) SPONSORS<\/strong>\s*:?\s*([^<]+?)\.?\s*<\/p>/i);
        if (sp) { relay.sponsorsLabel = `${sp[1]} Sponsors`; relay.sponsors = plain(sp[2]).split(/\s*,\s*/).filter(Boolean); }
        const map = hc.match(/<a href="([^"]+\.(?:jpe?g|png|webp))"[^>]*>\s*<img src="([^"]+)"/i);
        if (map) relay.map = { full: map[1], src: map[2] };
      }
    }
  } catch { relay = null; }

  // Old addresses that now point somewhere else
  const stubs = Object.entries(moved).filter(([from]) => !ROUTES.includes(from)).map(([from, to]) => ({ from, to }));

  return { fetched: raw.fetched, relay, posts, updates: posts.filter((p) => p.kind === "update" || p.kind === "podcast"), devotions: of("devotion"), podcasts: of("podcast"), pages, page, prayers, media, talks, stubs,
    counts: { posts: posts.length, pages: pages.length, media: media.length, talks: talks.length } };
}

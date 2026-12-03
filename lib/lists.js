// Pat keeps two long lists in WordPress: the Dr. Pat page (every talk, event, interview, and article in one log)
// and the Media page (the interviews and articles again). This turns them into the two lists on the new site,
// straight from his pages, so adding, changing, or removing a line in WordPress shows up here.
//
//   Media list    every line on his Media page, plus the few radio, TV, and press lines he keeps only on the Dr. Pat page
//   Talks list    every other line on his Dr. Pat page
//
// A line that is on both of his pages shows on the Media list only. Nothing else is left out.
import crypto from "node:crypto";
import { parse } from "node-html-parser";

const hash = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 10);
export const norm = (s) => String(s || "").toLowerCase().replace(/&[a-z#0-9]+;/g, "").replace(/[^a-z0-9]/g, "");
const whoOf = (date, outlet) => norm(date) + "|" + norm(outlet);

// The same address written two ways counts as one link.
export function sameLink(u) {
  const url = String(u || "").replace(/&amp;/g, "&").trim();
  const yt = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?(?:.*&)?v=|v\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (yt) return "yt:" + yt[1];
  try {
    const p = new URL(url);
    const q = [...p.searchParams].filter(([k]) => !/^(fbclid|utm_.*|feature|si|ref|NR)$/.test(k)).sort().map(([k, v]) => `${k}=${v}`).join("&");
    return (p.hostname.replace(/^www\./, "") + p.pathname.replace(/\/$/, "") + (q ? "?" + q : "")).toLowerCase();
  } catch { return url.toLowerCase(); }
}

const MONTH = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
// A number that sorts lines by day, from "18-25 Jul 2026", "1pm, 23 Jan 2020", or "Aug 2020".
function when(l) {
  const s = l.date.toLowerCase();
  const mo = Object.keys(MONTH).find((k) => s.includes(k));
  const d = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s*(?:[-,&]\s*\d{1,2}\s*)*[a-z]{3}/);
  return l.year * 10000 + (mo ? MONTH[mo] : 1) * 100 + (d && Number(d[1]) <= 31 ? Number(d[1]) : 1);
}

// One line of either list: "Outlet, Place (date): Title."
export function parseList(html) {
  const out = [];
  for (const m of String(html || "").matchAll(/<li data-year="(\d{4})"[^>]*>([\s\S]*?)<\/li>/g)) {
    const li = parse(m[2]);
    const text = li.text.replace(/ /g, " ").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const links = li.querySelectorAll("a").map((a) => ({ text: a.text.replace(/\s+/g, " ").trim(), url: (a.getAttribute("href") || "").replace(/&amp;/g, "&").trim() })).filter((l) => /^https?:/i.test(l.url));
    let cancelled = "";
    let body = text.replace(/^\*\s*/, "");
    const c = body.match(/^\(([^()]*cancel[^()]*)\)\s*/i);
    if (c) { cancelled = c[1]; body = body.slice(c[0].length); }
    const mm = body.match(/^(.*?)\s*\(([^()]*\d{4}[^()]*)\)\s*[:.]?\s*(.*)$/);
    const item = mm && mm[1].trim() ? { outlet: mm[1].trim(), date: mm[2].trim(), title: mm[3].trim() } : { outlet: "", date: "", title: body };
    // "(Jan 2013, delivered to 1.6 million homes)" holds a date and a note
    const note = item.date.match(/^(.*?\d{4})\s*,\s*(\D.*)$/);
    if (note) { item.date = note[1]; item.title = `${item.title.replace(/\s*\.$/, "")} (${note[2]})`; }
    item.title = item.title.replace(/\s*\.$/, "");
    if (!item.date) item.date = m[1];
    out.push({ year: Number(m[1]), ...item, cancelled, links, key: hash(norm(text)), who: whoOf(mm ? mm[2] : "", mm ? (c ? c[0] : "") + mm[1] : "") });
  }
  return out;
}

export function buildLists({ speakingHtml, mediaHtml, rules }) {
  const sp = parseList(speakingHtml), md = parseList(mediaHtml);
  const ruleSet = (list) => new Set((list || []).map((r) => whoOf(r.date, r.outlet)));
  const toMedia = ruleSet(rules.toMedia), sameAsMedia = ruleSet(rules.sameAsMedia);
  const dead = new Set((rules.deadLinks || []).map(sameLink));

  // Pair each Media page line with its copy on the Dr. Pat page: same outlet and date, then same title.
  // Where an outlet has several lines on one day, a Dr. Pat page line with no partner is kept as its own Media line, so no line is lost.
  const group = (list) => { const g = new Map(); for (const l of list) { if (!g.has(l.who)) g.set(l.who, []); g.get(l.who).push(l); } return g; };
  const mdBy = group(md), spBy = group(sp);
  const partner = new Map(), paired = new Set(), unpaired = new Set();
  for (const [who, mine] of mdBy) {
    const theirs = (spBy.get(who) || []).slice();
    const left = [];
    for (const l of mine) { const i = theirs.findIndex((t) => norm(t.title) === norm(l.title)); if (i > -1) { partner.set(l, theirs[i]); paired.add(theirs[i]); theirs.splice(i, 1); } else left.push(l); }
    left.forEach((l, i) => { if (theirs[i]) { partner.set(l, theirs[i]); paired.add(theirs[i]); } });
    theirs.slice(left.length).forEach((t) => unpaired.add(t));
  }

  // Live links of a line, each once. A link Pat has only on the other page's copy of the line is kept too.
  const finish = (l, extra) => {
    const seen = new Set(), links = [];
    for (const k of [...l.links, ...((extra && extra.links) || [])]) {
      const id = sameLink(k.url);
      if (seen.has(id) || dead.has(id)) continue;
      seen.add(id); links.push(k);
    }
    return { year: l.year, outlet: l.outlet, date: l.date, title: l.title, url: links[0] ? links[0].url : "", more: links.slice(1), ...(l.cancelled ? { cancelled: l.cancelled } : {}) };
  };

  const media = md.map((l) => ({ ...finish(l, partner.get(l)), _when: when(l) }));
  const talks = [];
  for (const l of sp) {
    if (paired.has(l) || sameAsMedia.has(l.who)) continue;              // already on the Media list
    if (toMedia.has(l.who) || unpaired.has(l)) {                        // radio, TV, or press kept only on the Dr. Pat page
      const item = { ...finish(l), _when: when(l) };
      const at = media.findIndex((x) => x._when < item._when);
      media.splice(at < 0 ? media.length : at, 0, item);
    } else talks.push(finish(l));
  }
  for (const x of media) delete x._when;
  return { media, talks };
}

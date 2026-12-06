// The parts of the designed pages that Pat changes in WordPress: team numbers, chapter counts, the bishops and their quotes,
// the year-by-year history, the impact list, and the banquet. Each part is read from his page when it has the shape expected.
// If a part cannot be read, the copy kept in this project is used instead, so a page never breaks and never shows half a list.
import fs from "node:fs";
import wpData from "./wp.js";
import { fetchWordPress } from "../../lib/wpfetch.js";
import { plain } from "../../lib/wpclean.js";
import { parseMilestones } from "../../lib/milestones.js";

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));
const commas = (n) => String(n).replace(/[^\d]/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const strip = (h) => plain(String(h || "")).trim();


let built;
export default function () { return (built = built || build()); }

async function build() {
  const raw = await fetchWordPress();
  const wp = await wpData();
  const rawOf = (slug) => (raw.pages.find((p) => p.slug === slug) || {}).content?.rendered || "";
  const cleanOf = (slug) => (wp.page[slug] || {}).html || "";
  const site = read("./site.json"), chapters = read("./chapters.json"), leaders = read("./leaders.json"), about = read("./about.json"), banquetBase = read("./banquet.json");
  const from = {};   // which parts came from WordPress on this build

  // Team numbers, from the counters on the home page
  const found = {};
  for (const m of rawOf("home-2").matchAll(/<span class="counter[^"]*"[^>]*>\s*([\d,.]+)\s*<\/span>[\s\S]{0,300}?<p class="counter_text"[^>]*>\s*([^<]+?)\s*<\/p>/g)) found[m[2].toLowerCase()] = commas(m[1]);
  from.stats = site.stats.every((s) => found[s.label.toLowerCase()]);
  // When Pat last edited the page that holds the counters, as "December 2026"
  const counted = (raw.pages.find((p) => p.slug === "home-2") || {}).modified;
  const statsAsOf = from.stats && counted ? new Date(counted).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : "";
  const stats = site.stats.map((s) => ({ ...s, number: (from.stats && found[s.label.toLowerCase()]) || s.number }));
  const num = (label) => (stats.find((s) => s.label.toLowerCase() === label) || {}).number;
  const description = site.description.replace(/[\d,]+ teammates in [\d,]+ cities across [\d,]+ nations/, `${num("teammates")} teammates in ${num("cities")} cities across ${num("nations")} nations`);

  // Chapter counts, from "CITY CHAPTERS (301)" and "SCHOOL CHAPTERS (89)" on the chapters page
  const ch = strip(rawOf("chapters-2"));
  const city = (ch.match(/CITY CHAPTERS\s*\(([\d,]+)\)/i) || [])[1], school = (ch.match(/SCHOOL CHAPTERS\s*\(([\d,]+)\)/i) || [])[1];
  from.chapters = Boolean(city && school);
  const chapterCounts = from.chapters ? { city, school } : { city: chapters.city.count, school: chapters.school.count };
  // What each kind of chapter needs, in Pat's words with his links
  {
    const html = cleanOf("chapters-2");
    const para = (label) => (html.match(new RegExp(`<p><strong>${label} CHAPTERS[^<]*<\\/strong>\\s*([\\s\\S]*?)<\\/p>`, "i")) || [])[1];
    const c = para("CITY"), sc = para("SCHOOL");
    const cap = (t) => t.trim().replace(/^([a-z])/, (m) => m.toUpperCase());
    chapterCounts.cityHtml = c ? cap(c) : chapters.city.text;
    chapterCounts.schoolHtml = sc ? cap(sc) : chapters.school.text;
    // Champion chapters: "MO – Cape Girardeau (FB): 2020", one per line under each heading
    const lists = {};
    for (const [key, label] of [["cities", "Champion Cities"], ["schools", "Champion Schools"], ["international", "Champion International"]]) {
      const at = html.indexOf(`<p>${label}</p>`);
      const block = at > -1 ? (html.slice(at + label.length + 7).match(/<p>([\s\S]*?)<\/p>/) || [])[1] : "";
      lists[key] = (block || "").split(/<br>/).map((line) => {
        const text = strip(line), m = text.match(/^(.*?)\s*(?:\(\s*FB\s*\))?\s*:\s*(\d{4})\s*$/);
        return m ? { name: m[1].replace(/\s+[–-]\s+/, ", ").trim(), since: m[2], fb: (line.match(/href="([^"]+)"/) || [])[1] || "" } : null;
      }).filter(Boolean);
    }
    from.champions = lists.cities.length >= 5 && lists.schools.length >= 3 && lists.international.length >= 1;
    chapterCounts.champions = from.champions ? lists : chapters.champions;
  }

  // Bishops with the jacket, and what they said
  const photoOf = Object.fromEntries((leaders.bishops || []).map((b) => [b.name.toLowerCase(), b.photo || ""]));
  let bishops = { count: leaders.bishopsCount, list: leaders.bishops, quotes: leaders.bishopQuotes, video: "" };
  try {
    const html = rawOf("bishops");
    const head = html.match(/BISHOPS\s*\((\d+)\)[\s\S]*?:\s*(?:<\/strong>)?([\s\S]*?)\.\s*(?:<br|<\/p>)/i);
    const list = head ? strip(head[2]).split(/\s*,\s*/).map((t) => t.match(/^(.*?)\s*\(([^)]+)\)$/)).filter(Boolean).map((m) => ({ name: m[1].trim(), place: m[2].trim(), photo: photoOf[m[1].trim().toLowerCase()] || "" })) : [];
    const quotes = [];
    let video = "";
    for (const part of html.slice(head ? head.index + head[0].length : 0).split(/<span style="color: #ffffff;">\s*\.\s*<\/span>/)) {
      const m = strip(part).match(/^[“"]([\s\S]+?)[”"]\s*~\s*([\s\S]+)$/);
      if (!m) continue;
      if (!quotes.length) video = (part.match(/href="(https?:\/\/(?:www\.)?youtu[^"]+)"/) || [])[1] || "";
      quotes.push({ quote: m[1].trim(), name: m[2].replace(/\s+,/g, ",").trim() });
    }
    if (list.length >= 20 && quotes.length >= 5) { bishops = { count: head[1], list, quotes, video: video.replace(/&amp;/g, "&") }; from.bishops = true; }
  } catch { /* keep the copy in this project */ }

  // History: one line per year, with Pat's links, plus the two history pictures above his list
  let history = about.history.map((y) => ({ year: y.year, html: y.text })), historyPics = [];
  let milestones = read("./milestones.json").items;
  {
    const full = cleanOf("history");
    // Pat's "Milestones" list, if he has added one under a Milestones heading, is read separately below
    const cut = full.search(/<h[2-6][^>]*>[^<]*milestones/i);
    const html = cut >= 0 ? full.slice(0, cut) : full;
    const msHtml = cut >= 0 ? full.slice(cut) : "";
    const ms = parseMilestones(msHtml);
    // Pat's list adds to the saved milestones: a year he lists replaces that year, a new year is added, nothing else is removed
    if (ms.length) {
      const byYear = new Map(milestones.map((m) => [m.year, m]));
      for (const m of ms) byYear.set(m.year, { ...m, img: m.img || byYear.get(m.year)?.img || "", alt: m.img ? m.alt : (byYear.get(m.year)?.alt || m.alt) });
      milestones = [...byYear.values()].sort((x, y) => x.year.localeCompare(y.year));
      from.milestones = true;
    }
    const items = [...html.matchAll(/<li>\s*(?:<strong>)?\s*(\d{4})\s*:?\s*(?:<\/strong>)?\s*:?\s*([\s\S]*?)<\/li>/g)].map((m) => ({ year: m[1], html: m[2].trim() }));
    if (items.length >= 10) { history = items; from.history = true; }
    historyPics = [...html.matchAll(/<a href="([^"]+\.(?:jpe?g|png|webp))"[^>]*>\s*<img src="([^"]+)"/gi)].map((m) => ({ full: m[1], src: m[2] }));
  }

  // Impact: Pat's opening line and his numbered list
  let impact = { lead: `${about.impactYear}: millions of life-saving messages.`, items: about.impact };
  {
    const paras = [...cleanOf("impact").matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1].trim());
    const items = paras.map((p) => p.match(/^(\d{1,2})\.\s+([\s\S]+)$/)).filter(Boolean).map((m) => m[2]);
    const lead = paras.find((p) => !/^\d{1,2}\.\s/.test(p));
    if (items.length >= 5 && lead) { impact = { lead: strip(lead), items }; from.impact = true; }
  }
  // Keep "now" counts in the impact list in step with the race bibs, so the page never shows two different totals
  {
    const [mates, nations, cities] = [stats[0]?.number, stats[1]?.number, stats[2]?.number];
    const fix = (t) => !/\bnow\b/i.test(t) ? t : t
      .replace(/\d{1,3}(?:,\d{3})+\+?(?=\s+(?:LIFE Runners|teammates))/i, mates || "$&")
      .replace(/\d{1,3}(?:,\d{3})+\+?(?=\s+cities)/i, cities || "$&")
      .replace(/\b\d{1,3}\+?(?=\s+nations)/i, nations || "$&");
    impact = { ...impact, items: impact.items.map(fix) };
  }

  // Banquet: date, place, and details from Pat's list. Everything under the list is shown as he wrote it.
  const b = banquetBase;
  let banquet = { title: b.title, year: b.year, date: b.date, venue: b.venue, registration: b.registration, registerUrl: b.registerUrl, schedule: b.schedule,
    facts: [["Speaker", b.speaker], ["Prayers", b.prayers], ["Menu", b.menu], ["Attire", b.attire]].map(([label, html]) => ({ label, html })), more: `<p>${b.auction}</p><p>${b.benefits}</p>`, flyer: null };
  {
    const html = cleanOf("banquet"), at = html.indexOf("<ul>"), end = html.indexOf("</ul>");
    if (at > -1 && end > at) {
      const items = [...html.slice(at, end).matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1].trim());
      const labeled = [], plainOnes = [];
      for (const i of items) { const m = i.match(/^([A-Za-z][A-Za-z ]{1,28}):\s+([\s\S]+)$/); if (m) labeled.push({ label: m[1].trim(), html: m[2].trim() }); else plainOnes.push(strip(i)); }
      const isTime = (x) => /^\d{1,2}(?::\d\d)?\s*(?:am|pm)\b/i.test(strip(x.html));
      const date = plainOnes.find((x) => /\b20\d\d\b/.test(x)), venue = plainOnes.find((x) => x !== date);
      const before = [...html.slice(0, at).matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
      const reg = before.find((p) => /regist/i.test(p));
      let more = html.slice(end + 5).trim(), flyer = null;
      const pic = more.match(/<p>\s*<a href="([^"]+)"[^>]*>\s*<img src="([^"]+)"[^>]*>\s*<\/a>\s*<\/p>/);
      if (pic) { flyer = { full: pic[1], src: pic[2] }; more = more.replace(pic[0], "").trim(); }
      more = more.replace(/<p><strong>WHY (?:<em>)?LIFE RUNNERS(?:<\/em>)?\?[\s\S]*?<\/p>/i, "").trim();
      if (date && venue && labeled.length >= 3) {
        banquet = { title: b.title, year: (date.match(/\b20\d\d\b/) || [b.year])[0], date, venue,
          registration: reg ? strip(reg).replace(/\s+/g, " ").split(" ").map((w, i) => (/^[A-Z]{2,}$/.test(w) ? (i === 0 || /^(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)/.test(w) ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase()) : w)).join(" ") : "", registerUrl: reg ? ((reg.match(/href="([^"]+)"/) || [])[1] || "") : "",
          schedule: labeled.filter(isTime).map((x) => ({ time: strip(x.html), item: x.label })), facts: labeled.filter((x) => !isTime(x)), more, flyer };
        from.banquet = true;
      }
    }
  }

  // Smaller pieces shown as Pat wrote them: the patron paragraphs, the Creed card note, and the outreach picture
  const picOf = (html) => { const m = String(html || "").match(/<a href="([^"]+)"[^>]*>\s*<img src="([^"]+)"[^>]*>\s*<\/a>/); return m ? { full: m[1], src: m[2] } : null; };
  const untilPic = (html) => String(html || "").split(/(?:<br>\s*)?<a href="[^"]+"[^>]*>\s*<img/)[0].trim();
  const creedHtml = cleanOf("creed"), aboutHtml = cleanOf("about");
  const creedPatron = (creedHtml.match(/<h2>(?:<strong>)*[^<]*Patron[^<]*(?:<\/strong>)*<\/h2>\s*<p>([\s\S]*?)<\/p>/i) || [])[1];
  const teresa = (creedHtml.match(/<p>((?:(?!<\/p>)[\s\S])*Mother Teresa[\s\S]*?)<\/p>/) || [])[1];
  const aboutPatron = (aboutHtml.match(/<p>((?:(?!<\/p>)[\s\S])*patron saint[\s\S]*?)<\/p>/) || [])[1];
  const creed = { card: (creedHtml.match(/(LIFE Runners Creed Card image:\s*<a [\s\S]*?<\/a>)/) || [])[1] || "", patronHtml: creedPatron ? untilPic(creedPatron) : "", patronPic: picOf(creedPatron), peacePic: picOf(teresa) };
  // His portrait of St. Padre Pio, from the top of his St. Pio page
  const portrait = (cleanOf("stpio").match(/<img src="([^"]+)"[^>]*class="[^"]*is-thumb/) || [])[1] || "";
  const patron = { html: aboutPatron ? untilPic(aboutPatron) : "", pic: picOf(aboutPatron), portrait };
  // Represent: the five short cards at the top of Pat's page (title in capitals, a line or two, one link)
  const sentence = (t) => { const s = t.toLowerCase().replace(/^./, (m) => m.toUpperCase()); return s.replace(/life runners/gi, "LIFE Runners").replace(/pro-life/gi, "Pro-Life"); };
  const represent = [];
  for (const m of cleanOf("represent").split(/<h4>/)[0].matchAll(/<(h2|h3|p)>([\s\S]*?)<\/\1>/g)) {
    const inner = m[2].trim(), text = strip(inner), last = represent[represent.length - 1];
    const link = inner.match(/^<a href="([^"]+)"[^>]*>([^<]+)<\/a>$/);
    if (text && !/[a-z]/.test(text)) represent.push({ title: sentence(text), html: "", link: null });
    else if (last && link) last.link = { href: link[1].replace(/^https?:\/\/(?:www\.)?liferunners\.org\/donate-2\/?$/, "/give/supporters/"), text: link[2] };
    else if (last) last.html += (last.html ? " " : "") + inner;
  }

  const nat = strip(aboutHtml).match(/nations\s*[–-]\s*((?:[A-Z][A-Za-z.\/' -]+,\s*){20,}[A-Z][A-Za-z.\/' -]+?)\./);
  const nations = nat ? nat[1].trim() : chapters.nations;
  from.nations = Boolean(nat);

  const helpImg = (cleanOf("help").match(/<img src="([^"]+)"/) || [])[1] || "";
  const outreachPic = helpImg ? { src: helpImg, full: (rawOf("help").match(/<a[^>]+href="([^"]+\.(?:jpe?g|png|webp))"[^>]*>\s*<img/i) || [])[1] || helpImg } : null;

  return { from, stats, statsAsOf, description, chapters: chapterCounts, bishops, history, historyPics, milestones, impact, banquet, creed, patron, outreachPic, nations, represent: represent.filter((c) => c.html) };
}

import fs from "node:fs";
import { HtmlBasePlugin } from "@11ty/eleventy";
import { parse } from "node-html-parser";

const AUDIO = /soundcloud|spreaker|podbean|omny\.fm|podcasts\.apple|spotify\.com|anchor\.fm|iheart|blogtalkradio|relevantradio|saintjosephradio|realpresenceradio|bottradionetwork|haroldhendrick|ondemand\.ewtn|teleseminar|\.(mp3|m4a)(\?|$)/;
export default function (eleventyConfig) {
  eleventyConfig.addPlugin(HtmlBasePlugin);
  eleventyConfig.ignores.add("src/admin/**");
  eleventyConfig.addPassthroughCopy({ "src/css": "css", "src/js": "js", "src/images": "images", "src/film": "film", "src/admin": "admin" });

  eleventyConfig.addFilter("head", (a, n) => (a || []).slice(0, n));
  eleventyConfig.addFilter("year", (v) => (v === "now" ? new Date() : new Date(v)).getFullYear());
  eleventyConfig.addFilter("longDate", (iso) =>
    new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }));
  eleventyConfig.addFilter("dmy", (iso) =>
    new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }));
  eleventyConfig.addFilter("cut", (t, n) => { t = String(t || ""); if (t.length <= n) return t; const c = t.slice(0, n); return c.slice(0, Math.max(c.lastIndexOf(" "), n - 30)).replace(/[\s,;:.]+$/, "") + "…"; });
  eleventyConfig.addFilter("years", (items) => [...new Set((items || []).map((i) => i.year))].sort((a, b) => b - a));
  eleventyConfig.addFilter("paras", (s) => (s || "").split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean));
  // Menu: is this page inside this top-level item?
  eleventyConfig.addFilter("here", (item, url) =>
    item.url === url || (item.children || []).some((c) => (c.url || "").split("#")[0] === url));
  // YouTube id from any YouTube link
  eleventyConfig.addFilter("ytid", (u) => {
    const m = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/.exec(u || "");
    return m ? m[1] : "";
  });
  // "birthright.org" from a full link
  eleventyConfig.addFilter("host", (u) => {
    try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; }
  });
  // What a link opens, so list rows can say Watch, Listen, or Read.
  // What a list row opens. The words on its button say what it is, so nobody taps to find out.
  eleventyConfig.addFilter("linkKind", (url, title, outlet) => {
    const u = (url || "").toLowerCase(), t = ((title || "") + " " + (outlet || "")).toLowerCase();
    if (!u) return { kind: "", verb: "" };
    if (u.startsWith("/")) return { kind: "open", verb: "Open page" };          // a page of this site
    const video = /youtu\.?be|vimeo\.com|rumble\.com|\.(mp4|mov|m4v)(\?|$)|facebook\.com\/.*(videos|watch)|fb\.watch|\/episodes\//.test(u);
    const audio = AUDIO.test(u);
    if (video) return { kind: "video", verb: "Watch video" };
    if (audio || (/podcast/.test(t) && !/video/.test(t))) return { kind: "audio", verb: "Listen" };
    if (/\.pdf(\?|$)/.test(u)) return { kind: "read", verb: "Read PDF" };
    if (/digitaleditions|evergreeneditions|axmag/.test(u)) return { kind: "read", verb: "Read article" };
    if (/facebook\.com/.test(u)) return { kind: "open", verb: "See post" };
    if (/drive\.google/.test(u)) return { kind: "open", verb: "Open file" };
    if (/liferunners\.org/.test(u)) return { kind: "open", verb: "Open page" };
    return { kind: "read", verb: "Read article" };
  });
  // "TX" -> "Texas", so the chapter list reads plainly for visitors from other countries. Anything else is left as it is.
  const STATES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", MEX: "Mexico" };
  eleventyConfig.addFilter("placeName", (p) => STATES[String(p || "").trim()] || p);
  // Team growth chart. Reads "25,244 teammates" out of each history line, so the chart follows Pat's own list.
  // The newest counter ("26,447", as of this year) is added as the last point when the list has no line for it yet.
  eleventyConfig.addFilter("growthChart", (history, now, nowLabel) => {
    const pts = [];
    for (const y of history || []) {
      const text = String(y.html || "").replace(/<[^>]+>/g, " ");
      const m = /([\d,]+)\+?\s+teammates/i.exec(text), n = /in\s+([\d,]+)\s+(nations|states)/i.exec(text);
      if (m && /^\d{4}$/.test(String(y.year))) pts.push({ year: +y.year, n: +m[1].replace(/,/g, ""), where: n ? `${n[1]} ${n[2].toLowerCase()}` : "" });
    }
    pts.sort((a, b) => a.year - b.year);
    const cur = +String(now || "").replace(/,/g, ""), curYear = +((/\d{4}/.exec(nowLabel || "") || [])[0] || 0);
    if (cur && curYear && pts.length && curYear > pts[pts.length - 1].year && cur >= pts[pts.length - 1].n) pts.push({ year: curYear, n: cur, where: "", now: true });
    if (pts.length < 5) return "";
    const W = 720, H = 300, L = 10, R = 10, T = 34, B = 30, x0 = pts[0].year, x1 = pts[pts.length - 1].year;
    const top = Math.ceil(Math.max(...pts.map((p) => p.n)) / 10000) * 10000;
    const X = (yr) => L + ((yr - x0) / (x1 - x0)) * (W - L - R), Y = (v) => T + (1 - v / top) * (H - T - B);
    const f = (v) => v.toFixed(1), commas = (v) => v.toLocaleString("en-US");
    const line = pts.map((p, i) => `${i ? "L" : "M"}${f(X(p.year))},${f(Y(p.n))}`).join("");
    const area = `${line}L${f(X(x1))},${f(Y(0))}L${f(X(x0))},${f(Y(0))}Z`;
    const grid = []; for (let v = 10000; v <= top; v += 10000) grid.push(`<line class="grow__grid" x1="${L}" x2="${W - R}" y1="${f(Y(v))}" y2="${f(Y(v))}"/><text class="grow__tick" x="${L}" y="${f(Y(v) - 6)}">${commas(v)}</text>`);
    const years = pts.filter((p, i) => i === 0 || i === pts.length - 1 || (p.year % 4 === 0 && x1 - p.year >= 3 && p.year - x0 >= 3));
    const xl = years.map((p) => `<text class="grow__tick" x="${f(X(p.year))}" y="${H - 8}" text-anchor="${p.year === x0 ? "start" : p.year === x1 ? "end" : "middle"}">${p.year}</text>`).join("");
    const first = pts[0], last = pts[pts.length - 1];
    const data = JSON.stringify(pts.map((p) => ({ y: p.year, n: commas(p.n), w: p.where, x: +f(X(p.year)), t: +f(Y(p.n)) }))).replace(/"/g, "&quot;");
    return `<figure class="grow" data-grow="${data}">
  <div class="grow__plot" tabindex="0" role="img" aria-label="Line chart of teammates by year, from ${commas(first.n)} in ${first.year} to ${commas(last.n)} in ${last.year}. The numbers for each year are in the list below.">
    <svg viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">
      ${grid.join("")}
      <line class="grow__base" x1="${L}" x2="${W - R}" y1="${f(Y(0))}" y2="${f(Y(0))}"/>
      <path class="grow__area" d="${area}"/>
      <path class="grow__line" d="${line}"/>
      <line class="grow__cross" x1="0" x2="0" y1="${T - 10}" y2="${f(Y(0))}"/>
      <circle class="grow__dot" cx="${f(X(first.year))}" cy="${f(Y(first.n))}" r="4.5"/>
      <circle class="grow__dot" cx="${f(X(last.year))}" cy="${f(Y(last.n))}" r="5.5"/>
      <circle class="grow__dot grow__dot--hover" cx="0" cy="0" r="5.5"/>
      <text class="grow__label" x="${f(X(first.year) + 10)}" y="${f(Y(first.n) - 10)}">${commas(first.n)}</text>
      <text class="grow__label grow__label--end" x="${f(X(last.year))}" y="${f(Y(last.n) - 14)}" text-anchor="end">${commas(last.n)}</text>
      ${xl}
    </svg>
    <p class="grow__tip" hidden></p>
  </div>
  <figcaption>Teammates each year${last.now ? `, and ${commas(last.n)} today` : ""}. Touch or point at the line to read a year.</figcaption>
</figure>`;
  });
  // The jerseys in the store catalog: how many, the lowest price, and which of Mens, Ladies, Youth carry one.
  eleventyConfig.addFilter("jerseys", (products) => {
    const j = (products || []).filter((p) => /jersey/i.test(p.name));
    const cats = ["Mens", "Ladies", "Youth"].filter((c) => j.some((p) => (p.cats || []).includes(c)));
    return { count: j.length, from: j.length ? Math.min(...j.map((p) => p.sale || p.price)) : 0, cats };
  });
  // Newest first, by a date written like "4 Dec 2025". Items without a date keep their place at the end.
  eleventyConfig.addFilter("newest", (list) => {
    const when = (i) => Date.parse(String((i && i.date) || "").replace(/(\d+)(st|nd|rd|th)/, "$1")) || 0;
    return [...(list || [])].sort((a, b) => when(b) - when(a));
  });
  eleventyConfig.addFilter("count", (n, one, many) => `${n} ${n === 1 ? one : many}`);
  // "10am, Thurs, Sep 2nd" -> "Sep 2nd"
  eleventyConfig.addFilter("lastPart", (t) => (t || "").split(",").pop().trim());
  // "Running optional. Jersey required." -> ["Running optional.", "Jersey required."]
  eleventyConfig.addFilter("sentences", (t) => (t || "").match(/[^.!?]+[.!?]+/g)?.map((x) => x.trim()) || [t]);
  // Which menu group a page sits in, for the small trail above a page title.
  eleventyConfig.addFilter("trail", (url, nav) => {
    for (const g of nav || []) for (const c of g.children || []) if ((c.url || "").split("#")[0] === url) return g.label;
    return "";
  });
  // Facts of Life: each bullet becomes a card. Its leading number is set large, and its outside links fold into a Source note.
  eleventyConfig.addFilter("factwall", (html) => {
    const root = parse(String(html || ""));
    const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "the source"; } };
    const ytid = (u) => (/(?:youtu\.be\/|[?&]v=|\/embed\/|\/live\/)([\w-]{11})/.exec(u || "") || [])[1];
    // A paragraph of video links becomes a row of video cards
    for (const p of root.querySelectorAll("p")) {
      const lines = p.innerHTML.split(/<br\s*\/?>/i).map((l) => parse(l));
      const vids = lines.map((l) => ({ a: l.querySelector("a"), l })).filter((x) => x.a && ytid(x.a.getAttribute("href")));
      if (vids.length < 2 || vids.length !== lines.filter((l) => l.text.trim()).length) continue;
      p.replaceWith(`<ul class="talkcards">${vids.map(({ a, l }) => { const rest = l.text.replace(a.text, "").replace(/^[\s:]+/, "").replace(/\.$/, ""); return `<li><a href="${esc(a.getAttribute("href"))}" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/${ytid(a.getAttribute("href"))}/hqdefault.jpg" alt="" width="480" height="360" loading="lazy"><b>${a.innerHTML}</b><span>${rest.charAt(0).toUpperCase() + rest.slice(1)}</span></a></li>`; }).join("")}</ul>`);
    }
    for (const ul of root.querySelectorAll("ul")) {
      if (ul.classNames.includes("talkcards")) continue;
      ul.setAttribute("class", "factwall");
      for (const li of ul.querySelectorAll("li")) {
        const out = li.querySelectorAll("a").filter((a) => /^https?:/i.test(a.getAttribute("href") || ""));
        const srcs = out.map((a) => a.getAttribute("href"));
        out.forEach((a) => a.replaceWith(a.innerHTML));
        const fresh = parse(li.innerHTML);
        let inner = fresh.innerHTML.trim();
        const m = fresh.text.trim().match(/^((?:Up to|Over|Only|About)\s+)?(~?\d[\d.,]*(?:\s?(?:million|billion))?\+?%?)(?=[\s+,.]|$)/i);
        let num = "";
        if (m) {
          const at = inner.indexOf(m[2]);
          const lead = m[1] ? inner.toLowerCase().indexOf(m[1].trim().toLowerCase()) : -1;
          const from = lead > -1 && lead < at ? lead : at;
          inner = (inner.slice(0, from) + inner.slice(at + m[2].length)).replace(/<(em|strong)>\s*<\/\1>/g, "").trim();
          num = `<p class="fact__n">${m[1] ? `<small>${m[1].trim()}</small>` : ""}${m[2]}</p>`;
        }
        const uniq = [...new Set(srcs)];
        const note = uniq.length ? `<details class="src"><summary>${uniq.length > 1 ? "Sources" : "Source"}</summary><p class="src__body">${uniq.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${host(u)} ↗</a>`).join(", ")}</p></details>` : "";
        li.setAttribute("class", num ? "fact" : "fact fact--text");
        li.set_content(`${num}<p class="fact__t">${inner}</p>${note}`);
      }
    }
    return root.toString();
  });
  // Chapters from the Join form's list, grouped by state or nation. Placeholder choices are left out.
  eleventyConfig.addFilter("chapterGroups", (list) => {
    const groups = new Map();
    for (const c of list || []) {
      if (/^\*|no chaps/i.test(c)) continue;
      const [place, ...rest] = c.split(" - ");
      const key = rest.length ? place.trim() : "More nations";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(rest.length ? rest.join(" - ").trim() : place.trim());
    }
    const us = [...groups].filter(([k]) => /^[A-Z]{2}$/.test(k)), world = [...groups].filter(([k]) => !/^[A-Z]{2}$/.test(k));
    return [...us, ...world].map(([place, items]) => ({ place, items }));
  });
  eleventyConfig.addFilter("num", (n) => Number(n).toLocaleString("en-US"));
  // Keep the last clause of a sentence on one line: "…you need, <24 hours every day.>"
  eleventyConfig.addFilter("lastClause", (t) => (t || "").replace(/,\s*([^,]+)$/, ", <no-break>$1</no-break>"));
  // Media and talks lists grouped by year, newest year first. pct is the bar height in the year rail.
  eleventyConfig.addFilter("byYear", (items) => {
    const m = new Map();
    for (const i of items || []) { if (!m.has(i.year)) m.set(i.year, []); m.get(i.year).push(i); }
    // n leaves out events marked as cancelled: they stay on the list but are not counted as talks
    const groups = [...m.entries()].sort((a, b) => b[0] - a[0]).map(([year, list]) => ({ year, items: list, n: list.filter((i) => !i.cancelled).length }));
    const max = Math.max(1, ...groups.map((g) => g.n));
    groups.forEach((g) => { g.pct = Math.round((g.n / max) * 100); });
    return groups;
  });
  eleventyConfig.addFilter("tidyheads", (html) => {
    const calm = (t) => { const x = t.replace(/&amp;/g, "&").replace(/:\s*$/, "").trim(); if (/[a-z]/.test(x)) return x; const s = x.toLowerCase().replace(/^./, (m) => m.toUpperCase()); return s.replace(/life runners/g, "LIFE Runners").replace(/pro-life/g, "Pro-Life").replace(/\b5k\b/g, "5K"); };
    // A paragraph that opens with a label in capitals on its own line: the label becomes a heading. Run twice, since one paragraph can open with two.
    const label = (h) => h.replace(/<p><strong>([A-Z0-9][A-Z0-9 ,&;'’\/().-]{2,60}):?\s*((?:<br>\s*)*)<\/strong>:?\s*((?:<br>\s*)*)/g, (all, t, a, b) => (a || b ? `<h3>${calm(t)}</h3>\n<p>` : all));
    return label(label(String(html || "").replace(/<(h[2-4])>\s*(?:<strong>)+([^<]+)(?:<\/strong>)+\s*<\/\1>/g, (_, h, t) => `<${h}>${calm(t)}</${h}>`))).replace(/<p>\s*<\/p>/g, "");
  });
  // Lives Saved: Pat's page is one long run of stories, each opened by a label in capitals. Turn each story into a card
  // with its title, a short summary, and the whole story a tap away. If the page has no labels, it is shown as it is.
  eleventyConfig.addFilter("storycards", (html) => {
    const src = String(html || "");
    const calm = (t) => { const x = t.replace(/&amp;/g, "&").replace(/:\s*$/, "").trim(); const s = /[a-z]/.test(x) ? x : x.toLowerCase().replace(/^./, (m) => m.toUpperCase()); return s.replace(/life runners?/gi, (m) => m.replace(/life/i, "LIFE").replace(/runner/i, "Runner")).replace(/pro-life/gi, "Pro-Life").replace(/\bgod\b/g, "God"); };
    const re = /<strong>\s*(?:<br>\s*)*([A-Z0-9][A-Z0-9 ,&;'’\/().-]{2,60}):?\s*(?:<br>\s*)*<\/strong>:?/g;
    const marks = [...src.matchAll(re)];
    if (marks.length < 3) return src;
    const cards = [];
    let intro = "";
    marks.forEach((m, i) => {
      const start = m.index + m[0].length, end = i + 1 < marks.length ? marks[i + 1].index : src.length;
      let body = src.slice(start, end).replace(/^(\s*(<br>|<\/p>|<p>|<strong>|<\/strong>)\s*)+/g, "").replace(/(\s*(<br>|<p>|<strong>|<\/strong>)\s*)+$/g, "").trim();
      body = body.replace(/(<br>\s*){2,}/g, "<br>");
      if (!body.startsWith("<p>")) body = "<p>" + body;
      if (!/<\/p>\s*$/.test(body)) body += "</p>";
      body = body.replace(/<p>\s*<\/p>/g, "");
      const text = body.replace(/<[^>]+>/g, " ").replace(/&#8220;|&#8221;/g, "\u201c").replace(/&#8217;/g, "\u2019").replace(/&#8211;/g, "\u2013").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
      if (!text) { if (i === 0) intro = calm(m[1]); return; }
      const words = text.split(" ");
      const first = (text.match(/^.{40,220}?(?<!\b(?:St|Dr|Mr|Mrs|Ms|Jr|Sr|Fr|Mt|vs))[.!?](?:[\u201d"])?(?=\s|$)/) || [])[0] || words.slice(0, 28).join(" ") + "\u2026";
      cards.push({ title: calm(m[1]), summary: first, body, short: first.length >= text.length - 2 });
    });
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return (intro ? `<h2 class="stories__intro">${intro}</h2>` : "") + `<ul class="stories">` + cards.map((c) => `<li class="story"><h3>${c.title}</h3>` + (c.short ? `<div class="story__body">${c.body}</div>` : `<p class="story__sum">${esc(c.summary)}</p><details><summary>Read the story</summary><div class="story__body">${c.body}</div></details>`) + `</li>`).join("") + `</ul>`;
  });
  // Relay History: each year Pat lists becomes a card with its dates, a short note, buttons for press, photos and video,
  // and the long lists of state photos and videos as small link chips. If the page changes shape, it is shown as written.
  eleventyConfig.addFilter("relayyears", (html) => {
    const src = String(html || "");
    const re = /<p>\s*<strong>\s*((?:\d{4}(?:,\s*)?)+)\s+RELAYS?\s*\(([^)]*)\):?\s*<\/strong>/gi;
    const marks = [...src.matchAll(re)];
    if (marks.length < 2) return src;
    const chip = (s) => s.replace(/<a ([^>]*)>([\s\S]*?)<\/a>/g, '<a class="chipl" $1>$2</a>');
    const cards = marks.map((m, i) => {
      const end = i + 1 < marks.length ? marks[i + 1].index : src.length;
      let body = "<p>" + src.slice(m.index + m[0].length, end);
      const lists = [];
      body = body.replace(/<li>\s*<strong>\s*([^<:]+):?\s*<\/strong>\s*:?([\s\S]*?)<\/li>/g, (_, k, v) => { lists.push([k.trim(), v]); return ""; })
                 .replace(/<br>\s*<strong>\s*\*?\s*([^<:]+):?\s*<\/strong>\s*:?([\s\S]*?)<\/p>/g, (_, k, v) => { lists.push([k.trim(), v]); return "</p>"; })
                 .replace(/<\/?ul>/g, "");
      const first = (body.match(/<p>([\s\S]*?)<\/p>/) || [, ""])[1];
      const links = [...first.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((a) => `<a class="btn btn--ghost btn--sm" ${a[1]}>${a[2].trim()}</a>`);
      const note = first.replace(/<a [^>]*>[\s\S]*?<\/a>\.?/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      const years = m[1].split(/,\s*/).filter(Boolean);
      const label = years.length > 1 ? `${years[years.length - 1]} to ${years[0]}` : years[0];
      return `<li class="ryear"><div class="ryear__head"><b class="ryear__y">${label}</b><span class="ryear__d">${m[2].trim()}</span></div>` +
        (note ? `<p class="ryear__note">${note}</p>` : "") + (links.length ? `<p class="ryear__links">${links.join("")}</p>` : "") +
        lists.map(([k, v]) => `<details class="ryear__list"><summary>${k.replace(/^\*\s*/, "")} by state and leg</summary><p>${chip(v.replace(/\s*[,.]\s*(?=<a|$)/g, " ").replace(/\s+and\s+/g, " ").replace(/\(\s*(<a[\s\S]*?<\/a>)\s*\)/g, "$1"))}</p></details>`).join("") + `</li>`;
    });
    return `<ol class="ryears">${cards.join("")}</ol>`;
  });
  // Pro-Life Heroes: each hero becomes a card with name, state, who remembers them, and their words. "+" marks those who have died.
  eleventyConfig.addFilter("heroes", (html) => {
    const src = String(html || "");
    const items = [...src.matchAll(/<p>\s*(\+?)\s*<strong>\s*(\+?)\s*([^<(]+?)\s*(?:\(([^)]+)\))?\s*<\/strong>\s*(?:&#8211;|–|-)?\s*by\s+([^<]+?)<br>\s*([\s\S]*?)<\/p>/g)].map((m) => [m[0], m[1] || m[2], m[3], m[4], m[5], m[6]]);
    if (items.length < 3) return src;
    const intro = (src.match(/<p>\s*\*\s*living and deceased[^<]*<\/p>/i) || [""])[0];
    return `<ul class="herocards">` + items.map((m) => `<li class="herocard"><p class="herocard__tag">${m[1] ? "In memory" : "Living hero"}</p><h3>${m[2].trim()}${m[3] ? ` <span>${m[3]}</span>` : ""}</h3><blockquote>${m[5].trim()}</blockquote><p class="herocard__by">Shared by ${m[4].trim()}</p></li>`).join("") + `</ul>`;
  });
  eleventyConfig.addFilter("held", (items) => (items || []).filter((i) => !i.cancelled));
  // Never break "Pro-Life", "life-saving" or "A-Cross" across two lines. Text only; tags, scripts and attributes are left alone.
  eleventyConfig.addTransform("keepTogether", function (content) {
    if (!(this.page.outputPath || "").endsWith(".html")) return content;
    const keep = /\b(Pro-Life|pro-life|Life-saving|life-saving|A-Cross)\b/g;
    return content
      .split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>|<textarea[\s\S]*?<\/textarea>|<option[\s\S]*?<\/option>|<[^>]+>)/g)
      .map((part, i) => (i % 2 ? part : part.replace(keep, "<no-break>$1</no-break>")))
      .join("");
  });
  // Every link that leaves this site opens in a new tab. A plain text link also gets the class "out", which draws a small arrow after it.
  eleventyConfig.addTransform("outsideLinks", function (content) {
    if (!(this.page.outputPath || "").endsWith(".html")) return content;
    const mark = (html) => html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/g, (all, attrs, inner) => {
      const href = (/\bhref="([^"]*)"/.exec(attrs) || [])[1] || "";
      if (!/^(https?:)?\/\//i.test(href)) return all;
      let a = attrs;
      if (!/\btarget=/.test(a)) a += ' target="_blank"';
      if (!/\brel=/.test(a)) a += ' rel="noopener"';
      const textOnly = !/<(?!\/?(?:no-break|em|strong|b|i)\b)/i.test(inner);
      if (textOnly && inner.trim() && !/\bclass=/.test(a) && !inner.includes("\u2197")) {
        // The arrow is drawn after the last word and stays on the same line as it.
        const end = /^([\s\S]*\s|)([^\s<>&]{1,18})(\s*)$/.exec(inner);
        if (end) inner = `${end[1]}<span class="out__end">${end[2]}</span>${end[3]}`;
        else a += ' class="out"';
      }
      return `<a${a}>${inner}</a>`;
    });
    return content
      .split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<textarea[\s\S]*?<\/textarea>)/g)
      .map((part, i) => (i % 2 ? part : mark(part)))
      .join("");
  });
  // Links and pictures found gone for good (data/deadlinks.json) stop being links everywhere except Media and Dr. Pat,
  // whose press lists wait for Pat's call. The words stay.
  const deadPath = new URL("./data/deadlinks.json", import.meta.url);
  const deadSet = new Set(fs.existsSync(deadPath) ? JSON.parse(fs.readFileSync(deadPath, "utf8")).urls : []);
  const unesc = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  eleventyConfig.addTransform("deadLinks", function (content) {
    const url = this.page.url || "";
    if (!(this.page.outputPath || "").endsWith(".html") || /^\/(media|dr-pat)\//.test(url)) return content;
    return content
      .replace(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (all, h, inner) => (deadSet.has(unesc(h)) ? inner : all))
      .replace(/<img\b[^>]*\bsrc="(https?:\/\/[^"]+)"[^>]*>/g, (all, h) => (deadSet.has(unesc(h)) ? "" : all));
  });
  // Old liferunners.org page addresses (data/oldlinks.json): send each to its page on this site, or to the file itself.
  // Runs before the media rewrite below, so a file target is then pointed at R2.
  const oldPath = new URL("./data/oldlinks.json", import.meta.url);
  const OLD = fs.existsSync(oldPath) ? JSON.parse(fs.readFileSync(oldPath, "utf8")).map : {};
  const PFX = (process.env.PATH_PREFIX || "/").replace(/\/$/, "");
  eleventyConfig.addTransform("oldLinks", function (content) {
    if (!(this.page.outputPath || "").endsWith(".html")) return content;
    // The relay registration system is its own app at relay.liferunners.org, not the old site. It stays; use its secure address.
    content = content.replace(/https?:\/\/(?:www\.)?relay\.liferunners\.org\/registration\.php/g, "https://relay.liferunners.org/");
    content = content.replace(/http:\/\/(?:www\.)?relay\.liferunners\.org/g, "https://relay.liferunners.org");
    return content.replace(/<a\b([^>]*?)\bhref="https?:\/\/(?:www\.)?liferunners\.org(\/[^"?#]*)[^"]*"([^>]*)>([\s\S]*?)<\/a>/g, (all, pre, path, post, inner) => {
      const p = path.endsWith("/") || /\.[a-z0-9]{2,5}$/i.test(path) ? path : path + "/";
      if (!(p in OLD)) return all;
      const to = OLD[p];
      if (to === null) return inner;
      const href = /^https?:/.test(to) ? to : PFX + to;
      const attrs = (pre + post).replace(/\s*target="_blank"/, "").replace(/\s*rel="noopener"/, "");
      return `<a${/^https?:/.test(to) ? pre + post : attrs} href="${href}">${inner}</a>`;
    });
  });
  // Pat's photos, audio and video live in Cloudflare R2 (bucket liferunners-media), under the same paths they had on WordPress.
  // MEDIA_BASE is the bucket's test address until launch; then media.liferunners.org.
  const MEDIA_BASE = (process.env.MEDIA_BASE || "https://pub-1ee165a0f9bd41e89369715285f86a12.r2.dev").replace(/\/$/, "");
  const mediaPath = new URL("./data/r2media.json", import.meta.url);
  const inR2 = new Set(fs.existsSync(mediaPath) ? JSON.parse(fs.readFileSync(mediaPath, "utf8")) : []);
  eleventyConfig.addTransform("r2Media", function (content) {
    if (!(this.page.outputPath || "").endsWith(".html") || !inR2.size) return content;
    return content.replace(/https?:\/\/(?:www\.)?liferunners\.org\/([^"'\s<>?#]+\.(?:jpe?g|png|gif|webp|svg|mp4|mov|mp3|m4a|wav|pdf))/gi, (all, path) => {
      let key = path; try { key = decodeURIComponent(path); } catch {}
      return inR2.has(key) ? `${MEDIA_BASE}/${path}` : all;
    });
  });
  // Devotion of the day: one devotion from Pat's archive, a different one each day (the site rebuilds every morning)
  eleventyConfig.addFilter("devotionOfDay", (list) => {
    const all = (list || []).filter((d) => d && d.path && d.title);
    if (!all.length) return null;
    const day = Math.floor(new Date(new Date().toLocaleString("en-US", { timeZone: "America/Chicago" })).getTime() / 864e5);
    const d = all[(day * 7919) % all.length];
    const m = d.title.match(/^(.*?)\s+by\s+(.+)$/i);
    return { ...d, head: m ? m[1] : d.title, author: d.by || (m ? m[2] : "") };
  });
  // After each build, list every real page in sitemap.xml for Google (pages that only forward to a new address are left out)
  eleventyConfig.on("eleventy.after", async ({ dir, results }) => {
    const fs = await import("node:fs");
    const site = JSON.parse(fs.readFileSync("src/_data/site.json", "utf8"));
    const urls = results.filter((r) => r.url && r.outputPath && r.outputPath.endsWith(".html") && !/http-equiv="refresh"/i.test(r.content) && !r.url.startsWith("/admin") && r.url !== "/404.html")
      .map((r) => r.url).sort();
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${site.url}${u}</loc></url>`).join("\n")}\n</urlset>\n`;
    fs.writeFileSync(`${dir.output}/sitemap.xml`, xml);
  });
  eleventyConfig.addGlobalData("buildId", () => Date.now().toString(36));

  return {
    dir: { input: "src", includes: "_includes", data: "_data", output: "_site" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    // GitHub Pages serves the draft from /liferunners/. At launch on liferunners.org this becomes "/".
    pathPrefix: process.env.PATH_PREFIX || "/"
  };
}

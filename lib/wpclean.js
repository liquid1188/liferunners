// Turns WordPress content into plain, safe HTML the new pages can style.
// It keeps Pat's words, pictures, links, and line breaks. It drops page-builder codes, inline colors, scripts, and email footers.
import { parse } from "node-html-parser";
import { BASE } from "./wpfetch.js";

const DROP = new Set(["script", "style", "form", "input", "select", "textarea", "button", "noscript", "svg", "link", "meta", "title", "head", "object", "embed", "label", "option", "colgroup", "col", "wbr", "map", "area"]);
const INLINE = new Set(["a", "strong", "b", "em", "i", "br", "img", "sup", "sub", "small", "s", "strike", "del", "code", "span", "font", "u", "ins", "abbr", "cite", "big", "mark", "#text"]);
const HEAD = { h1: "h2", h2: "h2", h3: "h3", h4: "h4", h5: "h4", h6: "h4" };
const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const hasWords = (html) => /[^\s.·•*]/.test(html.replace(/<br\s*\/?>/gi, "").replace(/<(?!img)[^>]+>/g, "").replace(/&nbsp;/g, " ")) || /<img/.test(html);

export function makeCleaner({ moved = {}, known = new Set(), dead = new Set(), pics = {} } = {}) {
  // pics: notes on some of the pictures, by file name (src/_data/pictures.json): what the picture shows (alt),
  // a caption, and whether a small square thumbnail should give way to the whole picture.
  // dead: addresses checked and found gone for good (the site no longer exists, or the page was removed).
  // A link to one keeps its words but stops being a link; a picture from one is left out.
  // Where an old link points now. Pages that kept their address stay on this site. Files stay on WordPress.
  function mapHref(href) {
    const m = mapHref0(href);
    return m && dead.has(m.href) ? null : m;
  }
  function mapHref0(href) {
    const h = String(href || "").trim();
    if (!h || /^javascript:/i.test(h)) return null;
    if (/^(mailto:|tel:|#)/i.test(h)) return { href: h };
    let u;
    try { u = new URL(h, BASE + "/"); } catch { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host !== "liferunners.org" && host !== new URL(BASE).hostname.replace(/^www\./, "")) return { href: u.href, out: true };
    let p = u.pathname;
    if (/^\/wp-(content|includes)\//.test(p)) return { href: BASE + p + u.search, out: /\.(pdf|mp4|mov|mp3|m4a|docx?|pptx?|xlsx?|zip)$/i.test(p) };
    if (!p.endsWith("/") && !/\.[a-z0-9]{2,5}$/i.test(p)) p += "/";
    const to = moved[p.toLowerCase()];
    if (to) return { href: to + (to.includes("#") ? "" : u.hash) };
    if (known.has(p.toLowerCase())) return { href: p + u.hash };
    return { href: BASE + p + u.search + u.hash, out: true };   // an address this site does not have yet: let WordPress answer it
  }

  // A caption under a picture that links to a page (not to the full-size image) links there too
  function capLink(pic, cap) {
    const m = pic.match(/^<a href="([^"]+)"/);
    if (!m || /\.(jpe?g|png|webp|gif)$/i.test(m[1])) return cap;
    return `<a href="${m[1]}" target="_blank" rel="noopener">${cap}</a>`;
  }
  function image(el) {
    let src = el.getAttribute("src") || el.getAttribute("data-src") || "";
    if (!src || /^data:/i.test(src)) return "";
    const w = parseInt(el.getAttribute("width")) || 0, hgt = parseInt(el.getAttribute("height")) || 0;
    if ((w && w <= 3) || (hgt && hgt <= 3)) return "";
    const set = (el.getAttribute("srcset") || "").split(",").map((s) => s.trim().split(/\s+/)).filter((a) => a[0]).map(([u, x]) => ({ u, w: parseInt(x) || 0 })).sort((a, b) => a.w - b.w);
    const best = set.find((s) => s.w >= 1000) || set[set.length - 1];
    if (best && best.w > w) src = best.u;
    try { src = new URL(src, BASE + "/").href; } catch { return ""; }
    if (dead.has(src)) return "";
    const note = pics[(src.split("/").pop() || "").replace(/\.[a-z0-9]+$/i, "").replace(/-\d+x\d+$/, "")] || {};
    const thumb = note.whole && /-\d+x\d+\.[a-z0-9]+$/i.test(src);
    if (thumb) src = src.replace(/-\d+x\d+(\.[a-z0-9]+)$/i, "$1");   // the whole picture, not a square crop of it
    const c = el.getAttribute("class") || "";
    const cls = [/alignright/.test(c) ? "al-r" : /alignleft/.test(c) ? "al-l" : "", w && w <= 320 ? "is-small" : "", thumb ? "is-thumb" : ""].filter(Boolean).join(" ");
    return `<img src="${esc(src)}" alt="${esc(el.getAttribute("alt") || note.alt)}" loading="lazy"${cls ? ` class="${cls}"` : ""}${note.caption ? ` data-cap="${esc(note.caption)}"` : ""}>`;
  }

  function media(el, tag) {
    const src = el.getAttribute("src") || (el.querySelector("source") && el.querySelector("source").getAttribute("src")) || "";
    if (!src) return "";
    let abs; try { abs = new URL(src, BASE + "/").href; } catch { return ""; }
    return tag === "video" ? `<div class="wpvideo"><video controls preload="metadata" playsinline src="${esc(abs)}"></video></div>` : `<audio controls preload="none" src="${esc(abs)}"></audio>`;
  }

  function frame(el) {
    const src = el.getAttribute("src") || "";
    const yt = src.match(/(?:youtube(?:-nocookie)?\.com\/embed\/|youtu\.be\/)([\w-]{11})/);
    if (yt) return `<div class="video__frame"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0" title="Video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;
    if (/^https:\/\//i.test(src)) return `<div class="video__frame"><iframe src="${esc(src)}" title="Embedded video" loading="lazy" allowfullscreen></iframe></div>`;
    return "";
  }

  function inline(node) {
    let out = "";
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { out += c.rawText.replace(/ |&nbsp;/g, " "); continue; }
      if (c.nodeType !== 1) continue;
      const tag = c.rawTagName ? c.rawTagName.toLowerCase() : "";
      if (DROP.has(tag)) continue;
      if (tag === "br") { out += "<br>"; continue; }
      if (tag === "img") { out += image(c); continue; }
      if (tag === "video" || tag === "audio") { out += media(c, tag); continue; }
      if (tag === "iframe") { out += frame(c); continue; }
      // White text was used as an invisible spacer. Leave it out.
      if ((tag === "span" || tag === "font") && /color:\s*(?:#fff(?:fff)?|white)\b/i.test(c.getAttribute("style") || "") && /^[\s.]*$/.test(c.text)) continue;
      const inner = inline(c);
      if (tag === "a") {
        const m = mapHref(c.getAttribute("href"));
        if (!m || !inner.replace(/<br>/g, "").trim()) { out += inner; continue; }
        const btn = /mcnButton/.test(c.getAttribute("class") || "");
        // keep the space that sat just inside the link, so words do not run together
        out += `${/^\s/.test(inner) ? " " : ""}<a href="${esc(m.href)}"${m.out ? ' target="_blank" rel="noopener"' : ""}${btn ? ' class="btn btn--blue"' : ""}>${inner.trim()}</a>${/\s$/.test(inner) ? " " : ""}`;
        continue;
      }
      if (["strong", "b", "em", "i", "sup", "sub", "s", "strike", "del", "code", "small"].includes(tag)) {
        if (!hasWords(inner) && !/\S/.test(inner.replace(/<br>/g, ""))) { out += inner; continue; }
        const t = tag === "b" ? "strong" : tag === "i" ? "em" : tag === "strike" ? "s" : tag;
        out += `<${t}>${inner}</${t}>`;
        continue;
      }
      // anything else (spans, fonts, stray blocks inside a line): keep the words, drop the wrapper
      out += inner + (INLINE.has(tag) ? "" : "<br>");
    }
    return out;
  }

  // One WordPress paragraph often holds several, separated by a lone period or a blank line. Give each its own paragraph.
  // Pat types lists as lines that start with a star. Turn a run of them into a real list, keeping any line above it as its lead-in.
  function stars(s) {
    const t = s.replace(/<(strong|b|em|i)>((?:\s*<br>\s*)+)/g, "$2<$1>").replace(/((?:\s*<br>\s*)+)<\/(strong|b|em|i)>/g, "</$2>$1");
    const lines = t.split(/\s*<br>\s*/).filter((l) => l.trim());
    const star = /^((?:<(?:strong|b|em|i)>)*)\s*\*(?!\*)\s*(?=\S)/;
    const first = lines.findIndex((l) => star.test(l));
    if (first < 0 || lines.filter((l) => star.test(l)).length < 2) return null;
    const items = [];
    for (const l of lines.slice(first)) { if (star.test(l)) items.push(l.replace(star, "$1")); else items[items.length - 1] += "<br>" + l; }
    const even = (x) => ["strong", "b", "em", "i", "a"].every((g) => (x.match(new RegExp(`<${g}[ >]`, "g")) || []).length === (x.match(new RegExp(`</${g}>`, "g")) || []).length);
    const lead = lines.slice(0, first).join("<br>");
    if (!items.every(even) || !even(lead)) return null;
    return (lead ? `<p>${lead}</p>\n` : "") + `<ul>${items.map((i) => `<li>${i.replace(/<(strong|b|em|i)>\s*<\/\1>/g, "").trim()}</li>`).join("")}</ul>`;
  }

  function paragraphs(html, tag = "p") {
    return html.split(/(?:\s*<br>\s*){2,}|(?:\s*<br>\s*)+\.\s*(?:<br>\s*)+|^\s*\.\s*(?:<br>\s*)+|(?:\s*<br>\s*)+\.\s*$/)
      .map((s) => s.replace(/^(?:\s|<br>)+|(?:\s|<br>)+$/g, "").replace(/[ \t]{2,}/g, " "))
      .filter((s) => s && hasWords(s))
      .map((s) => (/^<div class="(?:video__frame|wpvideo)">[\s\S]*<\/div>$/.test(s) || /^<audio[^>]*><\/audio>$/.test(s) ? s : (tag === "p" && stars(s)) || `<${tag}>${s}</${tag}>`))
      .join("\n");
  }

  function dataTable(t) {
    if (t.querySelector("table")) return false;
    const ident = (t.getAttribute("class") || "") + (t.getAttribute("id") || "");
    if (/mcn|template|bodyTable/i.test(ident)) return false;
    const rows = t.querySelectorAll("tr");
    return rows.length >= 2 && rows.filter((r) => r.querySelectorAll("td,th").filter((c) => c.text.trim()).length >= 2).length >= 2;
  }

  function blocks(node) {
    let out = "", buf = "";
    const flush = () => { if (buf) { const p = paragraphs(buf); if (p) out += p + "\n"; buf = ""; } };
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { buf += c.rawText.replace(/ |&nbsp;/g, " "); continue; }
      if (c.nodeType !== 1) continue;
      const tag = c.rawTagName ? c.rawTagName.toLowerCase() : "";
      if (DROP.has(tag)) continue;
      const ident = (c.getAttribute("class") || "") + " " + (c.getAttribute("id") || "");
      if (/templateFooter|templatePreheader|mcnFollowBlock|mcnShareBlock|sharedaddy|addtoany/.test(ident)) continue;
      if (/mcnDividerBlock/.test(ident)) { flush(); out += "<hr>\n"; continue; }
      if (INLINE.has(tag) && !c.querySelector("p,div,table,ul,ol,h1,h2,h3,h4,blockquote")) {
        const one = parse("<x></x>").firstChild; one.appendChild(c.clone()); buf += inline(one); continue;
      }
      flush();
      if (tag === "p") { out += paragraphs(inline(c)) + "\n"; }
      else if (HEAD[tag]) { const t = inline(c).replace(/<br>/g, " ").trim(); if (hasWords(t)) out += /<img/.test(t) && !t.replace(/<[^>]+>/g, "").trim() ? `<p>${t}</p>\n` : `<${HEAD[tag]}>${t}</${HEAD[tag]}>\n`; }
      else if (tag === "ul" || tag === "ol") {
        const items = c.childNodes.filter((x) => x.nodeType === 1 && x.rawTagName.toLowerCase() === "li").map((li) => inline(li).replace(/^(?:\s|<br>)+|(?:\s|<br>)+$/g, "")).filter(hasWords);
        if (items.length) out += `<${tag}>${items.map((i) => `<li>${i}</li>`).join("")}</${tag}>\n`;
      }
      else if (tag === "blockquote") { const b = blocks(c).trim(); if (b) out += `<blockquote>${b}</blockquote>\n`; }
      else if (tag === "hr") out += "<hr>\n";
      else if (tag === "video" || tag === "audio") out += media(c, tag) + "\n";
      else if (tag === "iframe") out += frame(c) + "\n";
      else if (tag === "table" && dataTable(c)) {
        const rows = c.querySelectorAll("tr").map((r) => "<tr>" + r.querySelectorAll("td,th").map((x) => `<td>${inline(x).trim()}</td>`).join("") + "</tr>").join("");
        out += `<div class="tablewrap"><table>${rows}</table></div>\n`;
      }
      else out += blocks(c);   // divs, layout tables, sections: only what is inside matters
    }
    flush();
    return out;
  }

  function clean(html) {
    let h = String(html || "");
    h = h.replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<!\[(?:if|endif)[^\]]*\]>/gi, "")
      .replace(/\[vc_raw_html\]([A-Za-z0-9+/=\s]+)\[\/vc_raw_html\]/g, (_, b) => { try { return decodeURIComponent(Buffer.from(b, "base64").toString("utf8")); } catch { return ""; } })
      .replace(/\[vc_separator[^\]]*\]/g, "<hr>")
      .replace(/\[\/?(?:vc_|qode_|pretty_photo|gravityform|gravityforms|embed|caption|arve)[^\]]*\]/g, "");
    const root = parse(h, { comment: false, blockTextElements: { script: false, style: false, noscript: false, pre: true } });
    return blocks(root).replace(/(?:<hr>\s*){2,}/g, "<hr>\n").replace(/^\s*<hr>\s*|\s*<hr>\s*$/g, "").replace(/\n{2,}/g, "\n").trim()
      // the sign-off at the foot of his pages ("Support LIFE Runners growing mission!", the mailing address, DONATE): the new footer has the address and the Give button on every page
      .replace(/\s*<p>Support (?:<em>)?LIFE Runners(?:<\/em>)? growing mission!(?:<br>|\s)*P\.?O\.? Box[^<]*<\/p>\s*(?:<p><a href="[^"]*"[^>]*>DONATE<\/a><\/p>)?\s*$/i, "")
      // two or more pictures in a row that Pat set side by side
      .replace(/(?:<p>\s*(?:<a [^>]*>)?\s*<img [^>]*class="al-[lr][^"]*"[^>]*>\s*(?:<\/a>)?\s*<\/p>\s*){2,}/g, (run) => `<div class="wpc__gallery">${run.replace(/<\/?p>/g, "").replace(/\s*class="al-[lr][^"]*"/g, "").trim()}</div>\n`)
      // a picture with a caption (pictures.json), set by itself or in a row of pictures, becomes a figure
      .replace(/<p>\s*((?:<a [^>]*>)?\s*<img [^>]*data-cap="([^"]*)"[^>]*>\s*(?:<\/a>)?)\s*<\/p>/g, (m, pic, cap) => `<figure class="wpc__fig">${pic}<figcaption>${capLink(pic, cap)}</figcaption></figure>`)
      .replace(/<div class="wpc__gallery">[\s\S]*?<\/div>/g, (g) => g.replace(/((?:<a [^>]*>)?\s*<img [^>]*data-cap="([^"]*)"[^>]*>\s*(?:<\/a>)?)(?!<figcaption>)/g, (m, pic, cap) => `<figure>${pic}<figcaption>${capLink(pic, cap)}</figcaption></figure>`))
      .replace(/ data-cap="[^"]*"/g, "");
  }

  return { clean, mapHref };
}

// Plain words from a piece of WordPress HTML, entities decoded.
export function plain(html) {
  return parse(String(html || "").replace(/<br\s*\/?>/gi, " ")).text.replace(/ /g, " ").replace(/\s+/g, " ").trim();
}

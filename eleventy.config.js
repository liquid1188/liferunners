import { HtmlBasePlugin } from "@11ty/eleventy";

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(HtmlBasePlugin);
  eleventyConfig.ignores.add("src/admin/**");
  eleventyConfig.addPassthroughCopy({ "src/css": "css", "src/images": "images", "src/admin": "admin" });

  eleventyConfig.addFilter("head", (a, n) => (a || []).slice(0, n));
  eleventyConfig.addFilter("year", (v) => (v === "now" ? new Date() : new Date(v)).getFullYear());
  eleventyConfig.addFilter("longDate", (iso) =>
    new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }));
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
  // Keep the last clause of a sentence on one line: "…you need, <24 hours every day.>"
  eleventyConfig.addFilter("lastClause", (t) => (t || "").replace(/,\s*([^,]+)$/, ", <no-break>$1</no-break>"));
  // Media and talks lists grouped by year, newest year first. pct is the bar height in the year rail.
  eleventyConfig.addFilter("byYear", (items) => {
    const m = new Map();
    for (const i of items || []) { if (!m.has(i.year)) m.set(i.year, []); m.get(i.year).push(i); }
    const groups = [...m.entries()].sort((a, b) => b[0] - a[0]).map(([year, list]) => ({ year, items: list }));
    const max = Math.max(1, ...groups.map((g) => g.items.length));
    groups.forEach((g) => { g.pct = Math.round((g.items.length / max) * 100); });
    return groups;
  });
  // Never break "Pro-Life", "life-saving" or "A-Cross" across two lines. Text only; tags, scripts and attributes are left alone.
  eleventyConfig.addTransform("keepTogether", function (content) {
    if (!(this.page.outputPath || "").endsWith(".html")) return content;
    const keep = /\b(Pro-Life|pro-life|Life-saving|life-saving|A-Cross)\b/g;
    return content
      .split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>|<textarea[\s\S]*?<\/textarea>|<option[\s\S]*?<\/option>|<[^>]+>)/g)
      .map((part, i) => (i % 2 ? part : part.replace(keep, "<no-break>$1</no-break>")))
      .join("");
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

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
  eleventyConfig.addGlobalData("buildId", () => Date.now().toString(36));

  return {
    dir: { input: "src", includes: "_includes", data: "_data", output: "_site" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    // GitHub Pages serves the draft from /liferunners/. At launch on liferunners.org this becomes "/".
    pathPrefix: process.env.PATH_PREFIX || "/"
  };
}

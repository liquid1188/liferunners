// Reads the "Milestones" list Pat keeps under a Milestones heading on his WordPress history page.
// One list item per year: the year first (bold or not, with or without a colon), then the text, then an optional photo.
export function parseMilestones(msHtml) {
  return [...msHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
      const li = m[1];
      const img = li.match(/<img[^>]*src="([^"]+)"[^>]*>/i);
      const alt = (li.match(/<img[^>]*alt="([^"]*)"/i) || [])[1] || "";
      const text = li.replace(/<a[^>]*>\s*<img[^>]*>\s*<\/a>/gi, "").replace(/<img[^>]*>/gi, "").replace(/<br\s*\/?>/gi, " ").trim();
      const y = text.replace(/<[^>]+>/g, "").match(/^\s*(\d{4})\s*[:\-–—]?\s*/);
      if (!y) return null;
      const body = text.replace(/^\s*(<(strong|b)>\s*)?\d{4}\s*[:\-–—]?\s*(<\/(strong|b)>)?\s*[:\-–—]?\s*/i, "").trim();
      return { year: y[1], html: body, img: img ? img[1] : "", alt: alt || `LIFE Runners in ${y[1]}` };
    }).filter(Boolean);
}

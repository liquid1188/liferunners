// The Join form and the photo form, read from their WordPress pages when the site is built.
// A new chapter added to the form in WordPress shows up in the chapter list here at the next rebuild.
import fs from "node:fs";
import { BASE } from "../../lib/wpfetch.js";
import { parseGravityForm } from "../../lib/gform.js";
import { makeCleaner } from "../../lib/wpclean.js";

const SNAP = new URL("./forms-snapshot.json", import.meta.url);
const UA = "LIFERunnersSiteBuild/1.0 (static site build for liferunners.org by Lickity Split Web Design)";
const PAGES = { join: { path: "/join-now-2/", form: 1 }, photos: { path: "/photos/", form: null } };

async function page(path) {
  const r = await fetch(BASE + path, { headers: { "User-Agent": UA } });
  const html = await r.text();
  if (!r.ok || /sgcaptcha/.test(html)) throw new Error(`WordPress did not hand over ${path}`);
  return html;
}

// So phones and browsers can fill in what they already know
function autofill(fieldLabel, subLabel, kind) {
  const l = `${fieldLabel} ${subLabel}`.toLowerCase();
  if (kind === "email") return "email";
  if (kind === "tel") return "tel";
  if (/\bfirst\b/.test(l)) return "given-name";
  if (/\blast\b/.test(l)) return "family-name";
  if (/street/.test(l)) return "address-line1";
  if (/\bcity\b/.test(subLabel.toLowerCase())) return "address-level2";
  if (/zip|postal/.test(l)) return "postal-code";
  if (/country/.test(subLabel.toLowerCase())) return "country-name";
  if (/state|province/.test(subLabel.toLowerCase())) return "address-level1";
  return "";
}

export default async function () {
  const { clean } = makeCleaner({ moved: JSON.parse(fs.readFileSync(new URL("./moved.json", import.meta.url), "utf8")), known: new Set(["/updates/", "/gear/", "/give/", "/join/"]) });
  try {
    if (process.env.WP_CACHE && fs.existsSync(SNAP)) throw new Error("using the saved copy while working on the design");
    const out = {};
    for (const [key, p] of Object.entries(PAGES)) {
      // FORM_HTML_DIR lets a saved copy of the pages stand in for WordPress (used once, to make the first saved copy).
      const local = process.env.FORM_HTML_DIR ? `${process.env.FORM_HTML_DIR}/${key}.html` : "";
      const html = local && fs.existsSync(local) ? fs.readFileSync(local, "utf8") : await page(p.path);
      const formId = p.form || Number((html.match(/<form[^>]*id='gform_(\d+)'/) || [])[1]);
      const form = parseGravityForm(html, formId);
      for (const f of form.fields) {
        f.help = f.help ? clean(f.help).replace(/^<p>|<\/p>$/g, "") : "";
        for (const i of f.inputs) i.auto = autofill(f.label, i.label, i.kind);
      }
      out[key] = form;
      if (!local) await new Promise((s) => setTimeout(s, 600));
    }
    const chapters = ((out.join.fields.find((f) => /chapter are you joining/i.test(f.label)) || {}).inputs || [{}])[0].options || [];
    const result = { ok: true, ...out, chapters: chapters.map((c) => c.label) };
    fs.writeFileSync(SNAP, JSON.stringify(result));
    return result;
  } catch (e) {
    // WordPress did not answer. Use the last copy that worked, so the forms are never missing.
    if (fs.existsSync(SNAP)) return { ...JSON.parse(fs.readFileSync(SNAP, "utf8")), ok: false };
    throw new Error("The forms could not be read from WordPress and there is no saved copy: " + e.message);
  }
}

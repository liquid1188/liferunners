// Reads a Gravity Forms form off its WordPress page, so the form on this site always asks
// the same questions, with the same choices (chapters, shirt sizes), as the one in WordPress.
import { parse } from "node-html-parser";

const text = (html) => parse(String(html || "").replace(/<br\s*\/?>/gi, " ")).text.replace(/ /g, " ").replace(/\s+/g, " ").trim();

export function parseGravityForm(page, formId) {
  const form = (page.match(new RegExp(`<form[^>]*id='gform_${formId}'[\\s\\S]*?</form>`)) || [])[0];
  if (!form) throw new Error(`form ${formId} was not on the page`);
  const start = new RegExp(`(?=<(?:div|fieldset|li) id=['"]field_${formId}_\\d+['"])`);
  // Which answers show which fields (for example, a US address only when you live in the US)
  let logic = {};
  const lm = page.match(new RegExp(`gf_form_conditional_logic'\\]\\[${formId}\\] = (\\{[\\s\\S]*?\\});\\s*if\\(`));
  if (lm) { try { logic = JSON.parse(lm[1].replace(/([{,]\s*)(\w+)\s*:/g, '$1"$2":')).logic || {}; } catch { logic = {}; } }

  const fields = [];
  for (const chunk of form.split(start).slice(1)) {
    const head = chunk.match(new RegExp(`^<(?:div|fieldset|li) id=['"]field_${formId}_(\\d+)['"] class=['"]([^'"]*)['"]`));
    if (!head) continue;
    const id = head[1], cls = head[2];
    const body = chunk.split(/<div class='gform[-_]footer/)[0];
    const type = (cls.match(/gfield--type-([\w-]+)/) || [])[1] || "text";
    if (/gfield_visibility_hidden/.test(cls) || type === "captcha" || type === "html") continue;
    const label = text((body.match(/class='gfield_label[^']*'[^>]*>([\s\S]*?)<\/(?:label|legend)>/) || [])[1]).replace(/\*$/, "").trim();
    const help = (body.match(/class='gfield_description[^']*'[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "";
    const rule = logic[id] && logic[id].field && logic[id].field.rules && logic[id].field.rules[0];
    const field = { id, type, label, required: /gfield_contains_required/.test(cls), help: type === "honeypot" ? "" : help.trim(),
      showIf: rule ? { field: String(rule.fieldId), value: rule.value } : null, inputs: [] };

    if (type === "radio" || type === "checkbox") {
      field.name = `input_${id}`;
      field.choices = [...body.matchAll(/<input[^>]*type='(?:radio|checkbox)'[^>]*value='([^']*)'[^>]*\/?>\s*<label[^>]*>([\s\S]*?)<\/label>/g)].map((m) => ({ value: text(m[1]), label: text(m[2]) }));
    } else if (type === "date") {
      // three drop-downs, in the order WordPress shows them
      for (const m of body.matchAll(/<select[^>]*name='(input_\d+)\[\]'[^>]*>([\s\S]*?)<\/select>/g)) {
        const opts = [...m[2].matchAll(/<option[^>]*value='([^']*)'[^>]*>([\s\S]*?)<\/option>/g)].map((o) => ({ value: o[1], label: text(o[2]) }));
        field.inputs.push({ name: `${m[1]}[]`, kind: "select", label: opts[0] ? opts[0].label : "", options: opts.slice(1) });
      }
    } else {
      // every text box and drop-down in the field, each with its small label
      const found = [];
      for (const m of body.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)) found.push({ at: m.index, tag: "select", attrs: m[1], inner: m[2] });
      for (const m of body.matchAll(/<(input|textarea)\b([^>]*)>/g)) found.push({ at: m.index, tag: m[1], attrs: m[2], inner: "" });
      for (const m of found.sort((a, b) => a.at - b.at)) {
        const attrs = m.attrs, name = (attrs.match(/name='(input_[\d.]+)'/) || [])[1];
        if (!name) continue;
        const itype = m.tag === "select" ? "select" : m.tag === "textarea" ? "textarea" : (attrs.match(/type='([^']*)'/) || [])[1] || "text";
        const idAttr = (attrs.match(/id='([^']*)'/) || [])[1] || "";
        const subLabel = idAttr ? text((body.match(new RegExp(`<label for='${idAttr}'[^>]*gform-field-label--type-sub[^>]*>([\\s\\S]*?)</label>`)) || [])[1]) : "";
        const input = { name, kind: itype, label: subLabel, value: itype === "hidden" ? (attrs.match(/value='([^']*)'/) || [])[1] || "" : "" };
        if (m.tag === "select") input.options = [...m.inner.matchAll(/<option[^>]*value='([^']*)'[^>]*>([\s\S]*?)<\/option>/g)].map((o) => ({ value: text(o[1]), label: text(o[2]) })).filter((o) => o.value !== "");
        const ph = (attrs.match(/placeholder='([^']*)'/) || [])[1]; if (ph) input.placeholder = text(ph);
        field.inputs.push(input);
      }
    }
    fields.push(field);
  }
  if (!fields.length) throw new Error(`form ${formId} had no fields`);
  return { id: formId, fields };
}

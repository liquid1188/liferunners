// The Relay: what is set in the site editor (relaybase.json), with everything that changes each season
// taken from the Relay page in WordPress whenever that page can be read: the title and dates, the opening lines,
// the kickoffs and finish, the five steps, the news links, the sponsors, and the course map.
import fs from "node:fs";
import wp from "./wp.js";

export default async function () {
  const base = JSON.parse(fs.readFileSync(new URL("./relaybase.json", import.meta.url), "utf8"));
  const live = (await wp()).relay;
  if (!live) return base;
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const kickoffs = base.kickoffs.map((k) => {
    const l = k.leg === "Finish" ? live.finish : live.kickoffs.find((x) => x.leg === k.leg);
    return l ? { ...k, when: l.when, text: cap(l.text) } : k;
  });
  const steps = live.steps && live.steps.length === base.steps.length ? base.steps.map((s, i) => ({ ...s, html: live.steps[i] })) : base.steps;
  return { ...base, title: live.title, dates: live.dates, miles: live.miles || base.miles, kickoffs, steps,
    intro: live.intro || base.intro, press: live.press || base.press, sponsors: live.sponsors || base.sponsors, sponsorsLabel: live.sponsorsLabel || base.sponsorsLabel,
    registerUrl: live.steps ? live.registerUrl : base.registerUrl, registerNote: live.steps ? [live.registerNote, "Free with promo code LIFER."].filter(Boolean).join(" ") : base.registerNote,
    mapLive: live.map || null };
}

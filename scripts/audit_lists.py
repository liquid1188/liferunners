"""One-time cleanup of the two archive lists (Dec 2026 audit).
Run from the project root: python3 scripts/audit_lists.py

Pat's speaking page lists everything in one log: talks, interviews, news
articles, event clips. His media page repeats the interviews and articles.
This keeps each entry in one place:
  appearances.json  talks and events Dr. Pat took part in
  media.json        radio, TV, podcast, and press items
It also re-reads entries whose place and date were stuck in the title,
drops two cancelled events, and removes links that no longer load
(listed in notes/dead-links.csv so replacements can be found).
"""
import json, re, csv, os, datetime

D = "src/_data/"
a = json.load(open(D + "appearances.json"))["items"]
m = json.load(open(D + "media.json"))["items"]

# 1. Entries written as "Place (date). Topic" with no colon
def reparse(x):
    if x["outlet"]:
        return x
    mm = re.match(r"^(.*?)\s*\(([^)]*\d{4})\)\.?\s*(.*)$", x["title"])
    if mm and mm.group(1).strip():
        x["outlet"], x["date"], x["title"] = mm.group(1).strip(), mm.group(2).strip(), mm.group(3).strip().rstrip(".")
    return x
a = [reparse(x) for x in a]
m = [reparse(x) for x in m]

# 2. Cancelled events are not appearances
a = [x for x in a if not (x["outlet"] + x["title"]).lstrip().startswith("(COVID cancel)")]

# 3. Anything already on the media list stays there only
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
key = lambda x: (norm(x["date"]), norm(x["outlet"]))
ukey = lambda x: x["url"].split("?")[0].rstrip("/") if x["url"] else None
mk = set(map(key, m))
mu = {ukey(x) for x in m if x["url"]}
talks = [x for x in a if key(x) not in mk and not (ukey(x) and ukey(x) in mu)]

# 4. Radio, TV, and press entries that were only on the speaking list (checked by hand)
MOVE = {
 ("18 Dec 2023", "LifeSiteNews"), ("20 Jan 2023", "Truth-Culture-Life show, Spirit Radio, Bloomington-Normal IL"),
 ("23 Sep 2022", "Quorum Radio"), ("2 Aug 2022", "The Jason Jones Show"),
 ("3 Nov 2021", "Covenant Radio Network, St. Louis MO"), ("9 Dec 2020", "Catholic Radio Network, Kansas City MO"),
 ("9 Apr 2020", "WCAT Radio"), ("14 Jan 2020", "Pregnancy Help News"), ("14 Jan 2019", "Spirit Radio, NE"),
 ("10 Sep 2018", "KELO Radio South Dakota"), ("19 Mar 2018", "Spirit Radio Care-A-Thon, Omaha NE"),
 ("9 Mar 2018", "KFHC Radio, Sioux City IA"), ("20 Mar 2016", "Kansas City Fox4 TV news"),
 ("12 Feb 2013", "Sacramento Bishop’s Radio Hour"),
}
moved = [x for x in talks if (x["date"], x["outlet"]) in MOVE or any(x["date"] == d and x["outlet"].startswith(o[:30]) for d, o in MOVE)]
talks = [x for x in talks if x not in moved]

MON = {k: i + 1 for i, k in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}
def when(x):
    s = x["date"].lower()
    mo = next((MON[k] for k in MON if k in s), 1)
    dd = re.search(r"(\d{1,2})(?:st|nd|rd|th)?\s*(?:-\s*\d+\s*)?[a-z]", s)
    day = int(dd.group(1)) if dd and int(dd.group(1)) <= 31 else 1
    try:
        return datetime.date(int(x["year"]), mo, day)
    except ValueError:
        return datetime.date(int(x["year"]), mo, 1)
for x in moved:
    i = next((n for n, y in enumerate(m) if when(y) < when(x)), len(m))
    m.insert(i, x)

# 5. Links that no longer load (checked 3 Dec 2026)
dead = set(json.load(open("scripts/dead-links.json")))
rows = []
for name, lst in (("talks", talks), ("media", m)):
    for x in lst:
        if x["url"] in dead:
            rows.append([name, x["date"], x["outlet"], x["title"], x["url"]])
            x["url"] = ""
os.makedirs("notes", exist_ok=True)
with open("notes/dead-links.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["list", "date", "outlet", "title", "dead link"]); w.writerows(rows)

json.dump({"note": "Talks and events Dr. Pat took part in. Newest first. Radio, TV, and press go in the Media list.", "items": talks},
          open(D + "appearances.json", "w"), indent=0, ensure_ascii=False)
json.dump({"note": "Radio, TV, podcast, and press. Newest first. Add a new item at the top.", "items": m},
          open(D + "media.json", "w"), indent=0, ensure_ascii=False)
print("talks and events:", len(talks), "| media:", len(m), "| moved to media:", len(moved), "| dead links removed:", len(rows))

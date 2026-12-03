"""Rebuild the draft's photos and media lists from the live liferunners.org.
Run once from the project root: python3 scripts/fetch_assets.py"""
import json, re, html, os, urllib.request
from PIL import Image
U = "https://www.liferunners.org/wp-content/uploads/"
IMG = "src/images"; os.makedirs(IMG, exist_ok=True); os.makedirs("/tmp/lr-orig", exist_ok=True)
def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    return urllib.request.urlopen(req, timeout=60).read()
photos = {
 "2025/10/Up-the-hill-LR-Relay-finish-at-BC-scaled.jpg": "relay-finish-hill",
 "2024/04/IMG_0082-scaled-e1744646086763.jpg": "students-relay-collage",
 "2026/03/601398608_1297825499048676_5367825901608604221_n.jpg": "pope-leo-dr-pat",
 "2024/11/bb.jpg": "school-chapter-flag",
 "2024/11/um-1.jpg": "march-signs",
 "2024/06/running.jpg": "relay-legs",
 "2024/06/Liberia-1.jpg": "liberia-chapter",
 "2026/12/2026-Ministry-Gear-Pack.jpg": "ministry-gear-pack",
 "2025/10/../../2026/10/2025-New-Products-Collage-October-scaled.png": "gear-collage",
 "2026/03/Dr.-Pat-Castle.png": "dr-pat-castle",
 "2016/02/2026-LR-Relay-Map-scaled.jpg": "relay-map-2026",
 "2016/02/relay-medal2-1.jpg": "relay-medal",
}
for path, name in photos.items():
    path = path.replace("2025/10/../../", "")
    f = "/tmp/lr-orig/" + path.split("/")[-1]
    open(f, "wb").write(get(U + path))
    im = Image.open(f).convert("RGB")
    im.save(f"{IMG}/{name}.webp", "WEBP", quality=86, method=6)
    if im.width > 1600:
        im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS).save(f"{IMG}/{name}-1280.webp", "WEBP", quality=84, method=6)
    print(name, im.size)
for path, name, col in [("2021/11/LifeRunnersLogoNew-V2.png", "logo-white", None), ("2021/11/LifeRunnersLogoNew-Dark-V2.png", "logo-navy", (14, 27, 77))]:
    f = "/tmp/lr-orig/" + name + ".png"; open(f, "wb").write(get(U + path))
    im = Image.open(f).convert("RGBA")
    if col:
        a = im.split()[3]
        im = Image.merge("RGBA", [Image.new("L", im.size, c) for c in col] + [a])
    im.save(f"{IMG}/{name}.png", optimize=True)
f = "/tmp/lr-orig/icon.jpg"; open(f, "wb").write(get(U + "2025/05/cropped-LR-Square-1.jpg"))
im = Image.open(f).convert("RGB"); im.resize((180, 180)).save(f"{IMG}/apple-touch-icon.png"); im.resize((64, 64)).save(f"{IMG}/favicon.png")

# Media and speaking lists from the WordPress pages
pages = json.loads(get("https://www.liferunners.org/wp-json/wp/v2/pages?per_page=100&slug=media,speaking&_fields=slug,content"))
def split(year, body):
    m = re.search(r'href="([^"]+)"', body)
    txt = html.unescape(re.sub(r"<[^>]+>", "", body)).replace("\xa0", " ").strip()
    mm = re.match(r"^(.*?)\s*\(([^)]*\d{4})\):\s*(.*)$", txt)
    url = html.unescape(m.group(1)) if m else ""
    if mm:
        return {"year": int(year), "outlet": mm.group(1).strip(" *"), "date": mm.group(2), "title": mm.group(3).rstrip(".").strip(), "url": url}
    return {"year": int(year), "outlet": "", "date": str(year), "title": txt.strip(" *").rstrip("."), "url": url}
for p in pages:
    items = [split(y, b) for y, b in re.findall(r'(?s)<li data-year="(\d+)"[^>]*>(.*?)</li>', p["content"]["rendered"])]
    out = "media.json" if p["slug"] == "media" else "appearances.json"
    note = "Newest first. Add a new item at the top." if out == "media.json" else "Newest first."
    json.dump({"note": note, "items": items}, open("src/_data/" + out, "w"), indent=0, ensure_ascii=False)
    print(out, len(items))

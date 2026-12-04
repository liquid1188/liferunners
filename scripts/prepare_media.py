"""Cut the hero film and prepare photos from the live liferunners.org.
Needs ffmpeg and Pillow. Run from the project root: python3 scripts/prepare_media.py
To redo one part only, name it: python3 scripts/prepare_media.py film
Source files are cached in /tmp/lr-orig and are not part of the site."""
import os, subprocess, sys, urllib.request
from PIL import Image, ImageDraw, ImageFilter, ImageChops

U = "https://www.liferunners.org/wp-content/uploads/"
AGENT = "LIFERunnersSiteBuild/1.0 (static site build for liferunners.org by Lickity Split Web Design)"
SRC = "/tmp/lr-orig"; IMG = "src/images"; MEDIA = "src/film"
for d in (SRC, IMG, MEDIA): os.makedirs(d, exist_ok=True)
ONLY = set(sys.argv[1:])
def want(part): return not ONLY or part in ONLY

def fetch(path):
    f = os.path.join(SRC, path.split("/")[-1])
    if not os.path.exists(f) or os.path.getsize(f) < 1000:
        req = urllib.request.Request(U + path, headers={"User-Agent": AGENT})
        with urllib.request.urlopen(req, timeout=600) as r, open(f + ".part", "wb") as out:
            while True:
                chunk = r.read(1 << 20)
                if not chunk: break
                out.write(chunk)
        os.replace(f + ".part", f)
    return f

def webp(im, name, q=86):
    im.save(f"{IMG}/{name}.webp", "WEBP", quality=q, method=6)
    print(name, im.size, os.path.getsize(f"{IMG}/{name}.webp") // 1024, "KB")

# 1. Hero film: four shots from the three-minute 2019 relay finish film on Pat's site, no sound.
#    Each shot: start, end, and where the square phone version is cut from the wide frame (pixels from the left).
#    Order: teammates wave the relay in, the relay arrives under the banner, the message on a jersey, everyone walks on.
#    The grain filter (hqdn3d) is there to keep the files small; the film plays behind a tint.
if want("film"):
    long_film = fetch("videos/Relay-Finish-3-min.mp4")
    shots = [(92.08, 96.17, 430), (125.21, 129.71, 560), (50.16, 52.79, 40), (69.75, 74.67, 130)]
    fade = 0.4
    # Each shot is its own input, so ffmpeg reads only those seconds instead of holding the whole film in memory.
    inputs = []
    for a, b, x0 in shots: inputs += ["-ss", str(a), "-t", str(round(b - a, 3)), "-i", long_film]
    def graph(shape):
        parts = []
        for i, (a, b, x0) in enumerate(shots):
            parts.append(f"[{i}:v]setpts=PTS-STARTPTS,fps=24,hqdn3d=2:1.5:5:5,{shape(x0)},format=yuv420p[s{i}]")
        prev = "s0"; total = shots[0][1] - shots[0][0]
        for i in range(1, len(shots)):
            parts.append(f"[{prev}][s{i}]xfade=transition=fade:duration={fade}:offset={round(total - fade, 3)}[x{i}]")
            prev = f"x{i}"; total += (shots[i][1] - shots[i][0]) - fade
        return ";".join(parts), prev
    cuts = (("hero-1080", lambda x0: "scale=1920:1080:flags=lanczos", 32),
            ("hero-720", lambda x0: "scale=1280:720:flags=lanczos", 30),
            ("hero-sq", lambda x0: f"crop=1080:1080:{x0}:0,scale=720:720:flags=lanczos", 30))   # phones show a square
    for name, shape, crf in cuts:
        fc, last = graph(shape)
        out = f"{MEDIA}/{name}.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", fc, "-map", f"[{last}]", "-an",
                        "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-profile:v", "high", "-pix_fmt", "yuv420p",
                        "-threads", "2", "-movflags", "+faststart", out], check=True)
        print(out, os.path.getsize(out) // 1024, "KB")
    # The still shown before the film plays is the film's own first frame, so nothing jumps when it starts.
    poster = os.path.join(SRC, "hero-poster.png")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(shots[0][0]), "-i", long_film, "-frames:v", "1", poster], check=True)
    p = Image.open(poster).convert("RGB")
    webp(p, "hero-poster", 80)
    x0 = shots[0][2]
    webp(p.crop((x0, 0, x0 + 1080, 1080)), "hero-poster-sq", 80)
    # The relay page shows the one-minute film with its own still.
    film = fetch("2019/09/Relay-Finish-1-min.mp4")
    still = os.path.join(SRC, "relay-finish-poster.png")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "30.0", "-i", film, "-frames:v", "1", still], check=True)
    webp(Image.open(still).convert("RGB"), "relay-finish-poster", 80)

# 2. The real jersey, front and back, cut out from its white background.
if ONLY and "photos" not in ONLY: sys.exit(0)
j = Image.open(fetch("2024/08/LR-jersey-high-res-scaled.jpg")).convert("RGB")
r, g, b = j.split()
low = ImageChops.darker(ImageChops.darker(r, g), b)            # min of the three channels
white = low.point(lambda v: 255 if v > 232 else 0)              # near-white pixels
W, H = white.size
for x in range(0, W, 16):
    for y in (0, H - 1):
        if white.getpixel((x, y)) == 255: ImageDraw.floodfill(white, (x, y), 128)
for y in range(0, H, 16):
    for x in (0, W - 1):
        if white.getpixel((x, y)) == 255: ImageDraw.floodfill(white, (x, y), 128)
alpha = white.point(lambda v: 0 if v == 128 else 255)
alpha = alpha.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.1))
cut = j.convert("RGBA"); cut.putalpha(alpha)
cut = cut.crop(alpha.point(lambda v: 255 if v > 8 else 0).getbbox())
cut.save(f"{IMG}/jersey-pair.webp", "WEBP", quality=90, method=6)
print("jersey-pair", cut.size, os.path.getsize(f"{IMG}/jersey-pair.webp") // 1024, "KB")
small = cut.resize((1200, round(cut.height * 1200 / cut.width)), Image.LANCZOS)
small.save(f"{IMG}/jersey-pair-1200.webp", "WEBP", quality=88, method=6)

# 3. Photos. (source path, name, crop box as fractions or None, max width)
photos = [
    ("2020/05/Starting-line-prayer-with-Bishop-Paprocki.jpg", "start-line-prayer", None, 1440),
    ("2024/11/nau.jpg", "praying", None, 2048),
    ("2022/09/IMG_2156-scaled.jpg", "race-banner", None, 2560),
    ("2022/01/2020-March-for-Life-scaled.jpg", "march-for-life", None, 2560),
    ("2021/10/Mt.-Kili-LIFE-Runners.jpg", "kilimanjaro", None, 1200),
    ("2026/09/Pio5.jpg", "padre-pio-tomb", None, 2048),
    ("2022/07/IMG_4147-scaled.jpg", "team-meeting", None, 2560),
    # Leaders, cropped 4:5 around each person
    ("2023/09/IMG_3852.jpeg", "leader-bernadette", (0.38, 0.10, 0.93, 0.85), 800),
    ("2016/02/grantf.jpg", "leader-grant", (0.36, 0.0, 0.92, 0.663), 800),
    ("2016/02/IMG_1223.jpg", "leader-jeff", (0.0, 0.0, 1.0, 0.9375), 800),
    ("2022/04/Matt-board-scaled.jpg", "leader-matt", (0.08, 0.02, 0.92, 0.79), 800),
    ("2024/05/P1010662.jpg", "leader-paprocki", (0.0, 0.02, 1.0, 0.847), 800),
    ("2023/04/DavidZ2.jpg", "leader-david", (0.22, 0.02, 0.82, 0.64), 800),
]
for path, name, box, maxw in photos:
    im = Image.open(fetch(path)).convert("RGB")
    if box:
        w, h = im.size
        im = im.crop((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)))
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    webp(im, name)
    if im.width > 1600:
        webp(im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS), name + "-1280", 84)

# 5. Race covers for the Races page (from the race pages on the current site)
import json
for r in json.load(open("src/_data/races.json"))["items"]:
    if not r["image"]: continue          # the older race pages have no cover picture
    src = fetch(r["image"].split("/wp-content/uploads/")[1])
    im = Image.open(src).convert("RGB")
    w, h = im.size
    # logos and small art sit on white, photos fill the frame
    if w < 700 or abs(w / h - 1) < 0.12:
        card = Image.new("RGB", (960, 720), (255, 255, 255))
        im.thumbnail((720, 560), Image.LANCZOS)
        card.paste(im, ((960 - im.size[0]) // 2, (720 - im.size[1]) // 2))
        im = card
    else:
        t = 4 / 3
        if w / h > t: im = im.crop(((w - int(h * t)) // 2, 0, (w - int(h * t)) // 2 + int(h * t), h))
        else: im = im.crop((0, int((h - w / t) * 0.35), w, int((h - w / t) * 0.35) + int(w / t)))
        if im.size[0] > 1200: im = im.resize((1200, 900), Image.LANCZOS)
    webp(im, "race-" + r["slug"], 82)

# 6. Pope Leo with Dr. Pat in the jacket, for the bishops section
p2 = Image.open(fetch("2025/12/Pope-Leo-scaled.jpg")).convert("RGB")
W2, H2 = p2.size
c2 = p2.crop((0, int(H2 * 0.06), W2, int(H2 * 0.06) + int(W2 * 5 / 4))).resize((1536, 1920), Image.LANCZOS)
webp(c2, "pope-leo-jacket", 84)

# 7. A still from the film for pages that need a team photo
film = fetch("2019/09/Relay-Finish-1-min.mp4")
still = os.path.join(SRC, "huddle.png")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "45.0", "-i", film, "-frames:v", "1", still], check=True)
webp(Image.open(still).convert("RGB"), "huddle-prayer", 84)

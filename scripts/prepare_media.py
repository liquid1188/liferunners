"""Cut the hero film and prepare photos from the live liferunners.org.
Needs ffmpeg, Pillow and numpy. Run from the project root: python3 scripts/prepare_media.py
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

# 1. Hero film: a loop of the liveliest shots from Pat's own footage, no sound (Dec 3, 2026 recut).
#    Most shots come from the three-minute 2019 relay finish film; one is the Mercy High School chapter selfie.
#    Each shot: source, start, end, and where the square phone version is cut from the wide frame (pixels from the left).
#    Order: the team runs in under the banner, teens cheer, kids run the flag in, Dr. Pat speaks, a school chapter selfie,
#    relay teams at the start, cheering, running feet, a huddle, flags behind the banner, a selfie with the bishop, a hug.
#    The film loops; the grain filter (hqdn3d) keeps the files small; the film plays behind a tint.
if want("film"):
    relay = fetch("videos/Relay-Finish-3-min.mp4")
    mercy = fetch("2021/08/Mercy-HS-chapter.mov")
    shots = [(relay, 125.2, 129.6, 420), (relay, 148.6, 153.4, 420), (relay, 70.0, 74.4, 420), (relay, 13.3, 16.6, 516),
             (mercy, 16.9, 20.2, 420), (relay, 46.2, 49.6, 420), (relay, 156.0, 158.6, 420), (relay, 81.3, 84.4, 420),
             (relay, 101.3, 104.8, 420), (relay, 145.1, 147.6, 420), (relay, 66.2, 69.0, 420), (relay, 96.3, 99.0, 420)]
    fade = 0.4
    inputs = []
    for f, a, b, x0 in shots: inputs += ["-ss", str(a), "-t", str(round(b - a, 3)), "-i", f]
    def graph(shape):
        parts = []
        for i, (f, a, b, x0) in enumerate(shots):
            parts.append(f"[{i}:v]setpts=PTS-STARTPTS,fps=24,hqdn3d=2:1.5:5:5,{shape(x0)},setsar=1,format=yuv420p[s{i}]")
        prev = "s0"; total = shots[0][2] - shots[0][1]
        for i in range(1, len(shots)):
            parts.append(f"[{prev}][s{i}]xfade=transition=fade:duration={fade}:offset={round(total - fade, 3)}[x{i}]")
            prev = f"x{i}"; total += (shots[i][2] - shots[i][1]) - fade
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
    if ONLY == {"film"}: sys.exit()

# 2. The real jersey, front and back, cut out from its white background and set apart.
#    In Pat's photo the back shirt's picture lies over the front shirt's sleeve, and its own sleeve is cut off at the
#    picture's edge. Each shirt gets its missing sleeve end from a mirror of its own other side. The outline of the cut
#    side is the mirror of the whole side; inside it the original photo is kept wherever it shows (the chest and the
#    print), so there is no patch edge. To redo this part alone: python3 scripts/prepare_media.py jersey
def jersey_pair(gap=150):
    import numpy as np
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
    A0 = np.asarray(white.point(lambda v: 0 if v == 128 else 255), dtype=np.float32) / 255.0
    RGB = np.asarray(j, dtype=np.float32)
    # the column where the back shirt's picture starts: the strongest upright edge between the two shirts
    lum = RGB.mean(2)
    x0 = 1150 + int(np.abs(np.diff(lum[260:560, 1150:1450], axis=1)).sum(0).argmax()) + 1

    def blur(arr, sigma):
        return np.asarray(Image.fromarray((arr * 255).round().astype(np.uint8)).filter(ImageFilter.GaussianBlur(sigma)), dtype=np.float32) / 255.0

    def complete(rgb, a, cut_side):
        if cut_side == "left": rgb, a = rgb[:, ::-1], a[:, ::-1]
        h, w = a.shape
        mids = []
        for y in range(int(h * .62), int(h * .9), 6):               # middle of the torso
            xs = np.nonzero(a[y] > .5)[0]
            if len(xs) > 50: mids.append((xs[0] + xs[-1]) / 2)
        c0 = float(np.median(mids))
        half = int(np.ceil(max(c0, w - c0))) + 40
        cw = 2 * half + 1                                           # odd width: the axis is the middle column
        best = (-1, 0)
        for d in range(-14, 15):                                    # the axis whose mirror agrees best with what still shows
            off = int(round(half - c0)) + d
            Al = np.zeros((h, cw), np.float32); Al[:, off:off + w] = a
            win = (slice(None), slice(half + 60, off + w - 6))
            Am = Al[:, ::-1]
            score = np.minimum(Am[win], Al[win]).sum() / np.maximum(Am[win], Al[win]).sum()
            if score > best[0]: best = (score, off)
        off = best[1]
        R = np.zeros((h, cw, 3), np.float32); Al = np.zeros((h, cw), np.float32)
        R[:, off:off + w] = rgb; Al[:, off:off + w] = a
        edge = off + w
        Rm, Am = R[:, ::-1], Al[:, ::-1]
        x = np.arange(cw)[None, :]
        cutside = x > half
        Af = np.where(cutside, Am, Al)                              # outline: original on the whole side, its mirror on the cut side
        solid = blur((Al > .5).astype(np.float32), 22) > .985       # well inside what shows
        zone = blur((solid & (x < edge - 70)).astype(np.float32), 16)   # and away from the cut: keep the original there
        wo = np.where(cutside, zone * Al, 1.0)[..., None]
        out = R * wo + Rm * (1 - wo)
        if cut_side == "left": out, Af = out[:, ::-1], Af[:, ::-1]
        xs = np.nonzero(Af.max(0) > .03)[0]
        return out[:, xs[0]:xs[-1] + 1], Af[:, xs[0]:xs[-1] + 1]

    front, fa = complete(RGB[:, :x0], A0[:, :x0], "right")
    back, ba = complete(RGB[:, x0:], A0[:, x0:], "left")
    Wn = front.shape[1] + gap + back.shape[1]
    RGBn = np.zeros((H, Wn, 3), np.float32); An = np.zeros((H, Wn), np.float32)
    RGBn[:, :front.shape[1]] = front; An[:, :front.shape[1]] = fa
    RGBn[:, front.shape[1] + gap:] = back; An[:, front.shape[1] + gap:] = ba
    alpha = Image.fromarray((An * 255).round().astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.1))
    cut = Image.fromarray(RGBn.round().clip(0, 255).astype(np.uint8)).convert("RGBA"); cut.putalpha(alpha)
    cut = cut.crop(alpha.point(lambda v: 255 if v > 8 else 0).getbbox())
    cut.save(f"{IMG}/jersey-pair.webp", "WEBP", quality=90, method=6)
    print("jersey-pair", cut.size, os.path.getsize(f"{IMG}/jersey-pair.webp") // 1024, "KB")
    small = cut.resize((1200, round(cut.height * 1200 / cut.width)), Image.LANCZOS)
    small.save(f"{IMG}/jersey-pair-1200.webp", "WEBP", quality=88, method=6)

if want("jersey") or want("photos"): jersey_pair()
if ONLY and "photos" not in ONLY: sys.exit(0)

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

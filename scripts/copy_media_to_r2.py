"""Copy every old liferunners.org file the built site links to (photos, audio, video) into the R2 bucket,
at the same path it had on WordPress, and list what is there in data/r2media.json.
Run after a build:  set -a; . ~/.secrets/r2-liferunners.env; set +a; python3 scripts/copy_media_to_r2.py
Files already in the bucket are skipped. Files that are gone from WordPress are skipped and listed."""
import os, re, json, html, subprocess, tempfile, concurrent.futures as cf, boto3
from urllib.parse import urlparse, unquote
EXT = r"(?:jpe?g|png|gif|webp|svg|mp4|mov|mp3|m4a|wav|pdf)"
PAT = re.compile(r'(?:href|src)="(https?://(?:www\.)?liferunners\.org/[^"?#]+\.' + EXT + r')(?:[?#][^"]*)?"', re.I)
CT = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp", "svg": "image/svg+xml",
      "mp4": "video/mp4", "mov": "video/quicktime", "mp3": "audio/mpeg", "m4a": "audio/mp4", "wav": "audio/wav", "pdf": "application/pdf"}
urls = set()
for root, _, fs in os.walk("_site"):
    for f in fs:
        if f.endswith(".html"):
            urls.update(html.unescape(u) for u in PAT.findall(open(os.path.join(root, f), encoding="utf8").read()))
s3 = boto3.client("s3", endpoint_url=os.environ["R2_ENDPOINT"], aws_access_key_id=os.environ["R2_KEY"],
                  aws_secret_access_key=os.environ["R2_SECRET"], region_name="auto")
have = set()
for page in s3.get_paginator("list_objects_v2").paginate(Bucket=os.environ["R2_BUCKET"]):
    have.update(o["Key"] for o in page.get("Contents", []))
def copy(u):
    key = unquote(urlparse(u).path.lstrip("/"))
    if key in have: return key, "had"
    with tempfile.NamedTemporaryFile() as t:
        r = subprocess.run(["curl", "-s", "-L", "-f", "-m", "900", "-A", "LIFERunnersSiteBuild/1.0", "-o", t.name, u])
        if r.returncode: return key, "gone"
        s3.upload_file(t.name, os.environ["R2_BUCKET"], key, ExtraArgs={"ContentType": CT.get(key.rsplit(".", 1)[-1].lower(), "application/octet-stream"), "CacheControl": "public, max-age=31536000"})
    return key, "copied"
with cf.ThreadPoolExecutor(4) as ex: res = list(ex.map(copy, sorted(urls)))
from collections import Counter
print(len(urls), "files", Counter(s for _, s in res))
keys = sorted(set(k for k, s in res if s != "gone") | have)
json.dump(keys, open("data/r2media.json", "w"), indent=0)
print("gone:", [k for k, s in res if s == "gone"][:20])

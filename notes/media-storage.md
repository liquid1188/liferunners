# Photo, audio and video storage

Every photo, audio and video file the site uses from the old WordPress site (about 2,900 files, 1.5 GB) is in Cloudflare R2, in Andrew's Cloudflare account, bucket **liferunners-media**.
Each file keeps the path it had on WordPress, so liferunners.org/wp-content/uploads/2019/08/Defend-Life.mp4 is
MEDIA_BASE/wp-content/uploads/2019/08/Defend-Life.mp4.

- Until launch, MEDIA_BASE is the bucket's test address, https://pub-1ee165a0f9bd41e89369715285f86a12.r2.dev (set in eleventy.config.js).
- At launch, after liferunners.org's nameservers move to Cloudflare, add the custom domain media.liferunners.org to the bucket
  and set MEDIA_BASE to https://media.liferunners.org.
- data/r2media.json lists the files in the bucket. The build rewrites only those links.
- Uploads use an R2 token limited to this bucket ("liferunners-media upload"). It is not in this repository.
- Cost is about $0.015 per GB a month, roughly 2 to 3 cents a month for the current 1.5 GB.

New audio or video Pat adds in WordPress keeps working from WordPress until launch. Before launch, copy any new files the same way.

To copy files again (for example new uploads before launch): build, then
`set -a; . ~/.secrets/r2-liferunners.env; set +a; python3 scripts/copy_media_to_r2.py`. It skips files already in the bucket.

Old page addresses on liferunners.org are mapped in data/oldlinks.json. The relay registration app at relay.liferunners.org
is separate from the old site and stays; its DNS record must be kept when the nameservers move.
Still on WordPress: the Prayer Wall form (wp-comments-post.php) and the photo upload form on /photos/.

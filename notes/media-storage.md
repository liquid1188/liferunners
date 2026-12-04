# Audio and video storage

Pat's audio and video files are in Cloudflare R2, in Andrew's Cloudflare account, bucket **liferunners-media**.
Each file keeps the path it had on WordPress, so liferunners.org/wp-content/uploads/2019/08/Defend-Life.mp4 is
MEDIA_BASE/wp-content/uploads/2019/08/Defend-Life.mp4.

- Until launch, MEDIA_BASE is the bucket's test address, https://pub-1ee165a0f9bd41e89369715285f86a12.r2.dev (set in eleventy.config.js).
- At launch, after liferunners.org's nameservers move to Cloudflare, add the custom domain media.liferunners.org to the bucket
  and set MEDIA_BASE to https://media.liferunners.org.
- data/r2media.json lists the files in the bucket. The build rewrites only those links.
- Uploads use an R2 token limited to this bucket ("liferunners-media upload"). It is not in this repository.
- Cost is about $0.015 per GB a month, roughly 2 cents a month for the current 1 GB.

New audio or video Pat adds in WordPress keeps working from WordPress until launch. Before launch, copy any new files the same way.

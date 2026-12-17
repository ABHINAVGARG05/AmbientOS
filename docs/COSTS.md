# Free-tier budget

Personal, noncommercial use only. Target ₹0 with existing internet, TV, PC for installation and available Google storage. Electricity, data charges and changes to external plans are excluded. Check the linked quotas before enabling any service.

| Service | Published limits and constraints |
|---|---|
| [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) | 100,000 requests per UTC day, 10 ms CPU per HTTP request, 50 subrequests per invocation, 3 MB compressed code, five cron triggers per account. No paid upgrade needed. Large syncs or image copies can hit CPU well before the daily budget. |
| [Static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | Static requests free and unlimited, 20,000 files per free deployment, 25 MiB per asset. Only /api/* is Worker-first. [Hosted builds](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/) include 3,000 minutes/month. Local CLI builds avoid that meter. |
| [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [limits](https://developers.cloudflare.com/d1/platform/limits/) | Five million rows read and 100,000 written per day including index updates. 5 GB total, 500 MB per free database, 2 MB row limit. D1 Free refuses operations at quota. |
| [Drive storage](https://support.google.com/drive/answer/2375123) | Up to 15 GB shared with Photos and Gmail. No Google One subscription needed within remaining space. |
| [Drive API](https://developers.google.com/workspace/drive/api/guides/limits) | New model lists 1,000,000 quota units/project/min, 325,000 per user/project/min, 1 TB per day and 400 million daily billing threshold units. Older projects and rollout status vary. Check project quotas and pricing before use. Do not attach paid billing to increase quotas. |
| [Open-Meteo](https://open-meteo.com/en/pricing) | Noncommercial free tier 10,000 calls/day. TV refreshes at most twice per hour in normal operation. Credit Open-Meteo when displaying forecasts. |
| [R2](https://developers.cloudflare.com/r2/pricing/) | Opt-in subscription may require payment details. Standard storage includes 10 GB-month, one million Class A and ten million Class B operations monthly. Above that USD 0.015/GB-month, 4.50/million A, 0.36/million B, with rounding. Avoid by leaving R2 unbound. |

## Request model

At 12-second polls, one report and one uncached image per 30-second slide, the base is 540 dynamic requests/hour per TV. Conditional 304 responses still count. The estimate excludes Studio, retries, preflights, library pages, weather and manual changes. Each cross-origin request could add an OPTIONS request without preflight caching. For five TVs set polling to 20 seconds and duration to 60 seconds if preflights are frequent.

| TVs | Hours daily | Daily calls | 30 days | Daily reports |
|---:|---:|---:|---:|---:|
|1|8|4,320|129,600|960|
|1|24|12,960|388,800|2,880|
|5|8|21,600|648,000|4,800|
|5|24|64,800|1,944,000|14,400|

While a live preview is visible on Home or Themes, Studio keeps one watch request open. Each request checks D1 up to ten times at 650 ms intervals and returns the authorized device list when the report changes or the wait ends. This adds roughly 550 status requests per hour when unchanged, plus early responses and photo loads. Other views poll every eight seconds. Hidden tabs stop watching. A five-display, 24-hour 20s/60s setup consumes 36,000 base requests/day. Keep headroom for rate limits, source syncs and preflight traffic. Watch actual usage in Cloudflare. The Settings estimate warns above 75,000 base requests. It cannot enforce provider billing.

| Collection | At 1 MB per photo | Approximate D1 metadata at 1 KB each | Pages per refresh per display | Daily page calls at hourly refresh for five TVs |
|---:|---:|---:|---:|---:|
|1,000|1 GB|1 MB|5|600|
|10,000|10 GB|10 MB|50|6,000|

With hourly reindexing 10,000 items read by five devices can add 1.2 million photo rows/day. Use stable IDs and updated_at. Frequently rotated URLs can force writes on every refresh. Full 10k changes every hour exceed free write capacity. Prefer infrequent sync or smaller folders. Drive listing with 1,000 per page consumes about 100 or 1,000 units per scan at 100 units/list. Budget 200 units per image download as a conservative estimate. Actual Google accounting depends on method. 10k processing is a sizing scenario, unverified on Free CPU. Metadata, originals and storage headroom are separate.

Direct storage caps at 150 images, each ≤1.4 MB plus ≤120 KB thumbnail. R2 caps at 800 images, ≤5 MB plus D1 thumbnail, with per-IP daily read/write guards. Limits can race under concurrency. Avoid payment exposure by skipping R2. Free-tier outages leave the TV on cached or bundled media. No automatic plan changes.

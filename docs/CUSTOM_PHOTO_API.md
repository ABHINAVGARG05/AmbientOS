# Private REST provider

Serve GET /photos on a public HTTPS server you trust, with a valid certificate and no redirects. Configure exact allowed origins as a comma-separated secret using npx wrangler secret put PROVIDER_ORIGINS --config apps/cloud/wrangler.jsonc. Include image and thumbnail origins. Do not approve internal services or hostnames under someone else's control.

Optional PROVIDER_HEADERS secret contains JSON like the following. Substitute real values only at the secret prompt.

~~~json
{"reader":{"origin":"https://pictures.example.org","headers":{"Authorization":"Bearer REPLACE","X-Api-Key":"REPLACE"}}}
~~~

Choose only the headers needed. Studio → Photos → Sources → Custom REST API takes the full HTTPS endpoint without query or fragment, a name, interval in minutes (15 minimum) and optional profile name reader. Secrets are bound to the exact API origin, also for same-origin images. Other approved hosts get no credentials and can use signed URLs. Set expiry comfortably beyond several sync intervals. Local equivalents go in apps/cloud/.dev.vars. Restart Wrangler after changing them.

~~~json
{
  "version":1,
  "photos":[{"id":"lake-1","url":"https://pictures.example.org/image/lake-1","thumbnail_url":"https://pictures.example.org/thumb/lake-1","title":"Morning","width":1920,"height":1080,"updated_at":"2026-01-01T00:00:00Z","artist":"Owner","weight":2}],
  "next_cursor":null
}
~~~

id is a stable 1–160 character alphanumeric, underscore or hyphen string. url and id are required. Set updated_at whenever bytes change. Optional location display defaults off. Return next_cursor as a string for GET ?cursor=…, null to finish. Keep pages under 2 MB, at most 1,000 items/page, 30 requests and 10,000 items per source. Sync replaces a complete snapshot and detects removals. On failure previous data remains. Manual Test & sync retries immediately. Gallery timing comes from device configuration. Arbitrary source mappings and interval_seconds/shuffle hints are ignored.

## Optional reference

~~~powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r optional/reference-photo-api/requirements.txt
.venv/Scripts/python.exe -m unittest discover -s optional/reference-photo-api
$env:PHOTO_DIR = (Resolve-Path media).Path
$env:PUBLIC_ORIGIN = 'https://pictures.example.org'
$env:PHOTO_API_KEY = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
.venv/Scripts/python.exe -m uvicorn app:app --app-dir optional/reference-photo-api
~~~

The example is local until hosted behind HTTPS. Use the same random bearer value in the Worker header profile. Never expose a development machine to make the TV work. A custom remote server must already exist or be operated separately. Pick Drive or built-in uploads to avoid running another service.

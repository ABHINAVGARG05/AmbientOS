# Read a private Drive folder

1. In Google Cloud create a dedicated project without paid billing. Enable Google Drive API. Create a service account without broad project roles. Download a JSON key only if organizational policy permits. Keep it outside the repository.
2. Create AmbientOS in My Drive. Share only that folder with the service account email as Viewer. Copy the folder ID following /folders/ from the address bar. Use direct files. Shortcuts and shared drives requiring additional membership may behave differently.
3. Supply the JSON as one Worker secret. In PowerShell use a path of your choosing.

~~~powershell
Get-Content -Raw 'C:\private\drive.json' | ConvertFrom-Json | ConvertTo-Json -Compress | npx wrangler secret put GOOGLE_SERVICE_ACCOUNT --config apps/cloud/wrangler.jsonc
~~~

For local use put a single-quoted compact JSON value after GOOGLE_SERVICE_ACCOUNT= in apps/cloud/.dev.vars. Keep escaped newlines in private_key. Restart Wrangler.
4. In Studio → Photos → Sources choose Google Drive, name the source, paste the ID, optionally include subfolders, choose the interval, connect and sync. Select the source under Home → Album. Repeat for separate folders. An empty selection falls back to Landscapes.
5. Verify a private JPEG loads, add a second, refresh, then remove it and refresh. Test access denial by unsharing a test folder. On errors inspect permissions, quota, shared drive membership and clock. Disconnect removes indexed records. Revoke the key and unshare the folder to disable future access.

Uses [service-account OAuth](https://developers.google.com/identity/protocols/oauth2/service-account) with drive.readonly, [files.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list) and [alt=media](https://developers.google.com/workspace/drive/api/guides/manage-downloads). The backend calls Google. Metadata and file IDs are in D1. JPEG, PNG and WebP normally use original files. For HEIF, HEIC and supported photos larger than 8,000,000 bytes, 8,192 pixels on an edge or 20 megapixels, the Worker requests a fresh [Drive thumbnail link](https://developers.google.com/workspace/drive/api/reference/rest/v3/files) and fetches a compatible preview on the server. The current Google preview URL supports requesting a 1920-pixel long edge for TV and 480 for thumbnails. This size convention is best effort. Google may return a smaller image or need time to generate the preview. No temporary preview URLs are stored in D1 or sent to a client. Original files stay intact. This integration cannot upload. Use the Google Drive phone app or Studio direct uploads.

If Studio lists more images than the TV plays, check **Themes → Photos & motion → Orientation → All** and apply. The photo library lists both portrait and landscape files. Open **Photos → Sources → Test & sync** to update an open Studio session immediately.

For a read-only diagnostic in Node 24+, run `node scripts/check-drive.mjs "C:\private\drive.json" "YOUR_FOLDER_ID"` from the project root. It checks the local key and prints the supported image count without printing file names or key material. A zero count can also indicate missing sharing permissions. Verify the deployed configuration separately with Test & sync.


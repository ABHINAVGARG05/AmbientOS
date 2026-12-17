# REST API v1

Base /api/v1. JSON by default. Cookie changes require the same Origin header. Send application/json for POST, including {} for empty requests. Multipart only for upload/foreground. Device requests use Authorization Bearer followed by the device secret. Use HTTPS outside loopback. Typical errors are JSON with an error string and status 400, 401, 403, 404, 409, 413, 429, 502 or 503. Poll with backoff after failures.

| Method and route | Access | Behavior |
|---|---|---|
| GET /health | Public | D1 connectivity check |
| POST /login | Public | {key}, returns persistent session cookie |
| GET /google/status | Public | {enabled, linked} without email |
| POST /google/challenge | Same origin | {clientId, nonce} and a ten-minute, one-use challenge cookie |
| POST /google/login | Same origin | {credential} from Google. Verified Gmail accounts start with no grants. Existing owners authenticate by subject. |
| GET /google/account | Signed in | {enabled, canManage, email?, controller?} |
| POST /google/link | Key session | {credential} links one verified account to this Studio |
| DELETE /google/account | Key session | Unlinks Google and clears Google sessions |
| POST /logout | Signed in | Invalidate current session |
| POST /share | Registered TV | {action} with create, check or cancel. Check and cancel also require code. One active code per TV, valid five minutes. |
| POST /join | Gmail controller | {code} → {id}. Atomically grants access to the issuing TV and consumes its code. |
| GET /members | Owner | Family grants with id, device and email |
| DELETE /members/:id | Owner | Remove the selected family grant |
| POST /pair | Public | {code,secret} pending for five minutes. Display only code. |
| POST /approve | Owner | {code,name} → {id}. Requires sign-in before approval. Consumes code. |
| GET /devices | Signed in | Authorized displays only. With ?studio=1 returns {devices,controller} with the family email or null for the owner. Optional watch=<device ID>&since=<last seen in ms> waits for a changed report with up to ten 650 ms sleeps. Access is checked during the wait and again on return. Renews an active session at most daily. |
| POST /devices/:id | Owner or paired controller | Replace {name,config,version}. Only owners can rename. Returns 409 for stale settings. |
| DELETE /devices/:id | Owner | Revoke and remove device and queued commands |
| POST /devices/:id/commands | Owner or paired controller | {action} using next, previous, pause, resume, shuffle or refresh. Expires in 60 seconds. |
| GET /sync | Device | 202 pending, 401 revoked/expired. If-None-Match enables 304. Otherwise {config,commands,version} with ETag. |
| POST /report | Device | {ack,report}. Highest consumed command ID and status, ≤8192 characters. TV 1.0.8 sends report.photo when a decoded image becomes visible and also reports pause and resume changes. |
| GET /library | Both | Optional after and album parameters. {photos,after,ids}. First page includes examples and requested collection membership. Follow after while nonempty. |
| GET /image/:id | Both | Authorized image. Optional thumb=1 or mask=version. v is a client cache key. |
| GET /providers | Owner or paired controller | Family accounts see only source ID, name and kind. Owners also receive configuration and capabilities. |
| POST /providers | Owner | {name,kind,options} with drive or custom. Initial sync or failure. |
| POST /providers/:id | Owner or paired controller | Refresh an existing Drive folder. Only owners may refresh custom providers. |
| DELETE /providers/:id | Owner | Disconnect source |
| POST /upload | Owner or paired controller | Multipart photo, thumb, destination. Family accounts can upload directly. R2 requires owner access. Returns content hash ID, duplicate flag on collision. |
| POST or DELETE /foreground/:id | Owner | Multipart mask PNG under 950 KB or remove foreground of direct upload |
| POST or DELETE /photos/:id | Owner | Title, favorite, weight patch or remove uploaded photo |
| POST /library/remove | Owner or paired controller | {ids} with 1–100 library photo IDs. Removes shared copies and album references, clears matching display report IDs and signals a library refresh. Returns {ok,removed}. Missing or bundled IDs reject the selection with 409. |
| GET or POST /collections | Owner | List or upsert {id?,name,kind,data}. album data is photo ID array, preset data is a config. |
| DELETE /collections/:id | Owner | Delete preset or membership |
| GET /weather | Both | lat, lon and unit (celsius/fahrenheit). Normalized Open-Meteo data. |

Configuration fields and validation ranges are in packages/core/model.ts and apps/cloud/src/config.ts. Schedule, night, album, widgets and theme are synchronized as configuration. Theme or album changes persist when a device is offline. Ephemeral playback commands expire. Last report diagnostics are included on the device. No system power or remote launch endpoints.

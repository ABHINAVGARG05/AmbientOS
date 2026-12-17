# AmbientOS milestones

## December 18 — Shared photo removal released

Owners and paired Gmail accounts can remove one picture or select up to 100 photos in Studio. Confirmation shows thumbnails and explains the impact on everyone. D1 removes the selected records, album links and associated foregrounds. Migration 0007 retains a source reference and hashed identifier for each removed provider item to prevent reimport. Google Drive originals are unchanged. The live deployment retained 100 photos, one paired display and zero exclusions. The signed TV app and SmartThings rule are unchanged.

## December 18 — Live photo preview released

Studio and the Worker are live on Cloudflare. The signed 1.0.8 TV update reports each newly visible photo and serializes outgoing reports. Home, expanded preview and Themes follow the selected display while Studio is visible. Unknown photos get a waiting message. The physical TV retained pairing and reported three successive library photos with zero errors. Local Chrome tests measured subsecond preview changes. See [test results](docs/TESTING.md) and [TV observations](docs/TV_COMPATIBILITY.md). No schema, SmartThings or slideshow settings changes were required.

## December 18 — Shared photo actions released

Photos now offers Add photos and Sync Drive to owners and paired Gmail accounts. Direct uploads use the existing shared Uploads album. Drive refresh uses the existing folder and service account. Owner controls, authentication, TV software, TV album and pairing are unchanged. The live Studio assets matched the tested files. No private uploads or syncs were made during production verification.

## December 18 — Google sign-in and family pairing released

Released Studio, the Worker and signed TV version 1.0.7 with a new Down → Add device action. This supersedes the unpublished invitation experiment. A verified Gmail identity receives only TVs explicitly paired to it. Owners manage individual family grants. Google sign-in appears first. Owner recovery, TV registration and the SmartThings rule remain intact.

Build, widget checks, type checks, lint, 30 unit tests, 13 browser tests and an isolated D1 integration run passed. The deployed Google button rendered and unauthenticated reads were blocked. The physical TV reported 1.0.7 visible with its original registration, 76 photos in rotation and zero errors. No personal Google account or live sharing code was used for testing.

## December 18 — Google-first setup, local review

The live site required a key when Google was configured without a linked identity. Added an optional D1 invitation for a single verified Gmail address. The local Studio shows Google first when an invitation or owner exists and keeps key recovery available. Local build, type checks, lint, 30 unit tests, 12 browser tests and a Worker dry run passed. No production invitation, migration or deployment in this step.

## December 18 — Persistent sign-in and pairing released

Studio renews valid Google and key sessions when checking the display list, with a rolling 400-day lifetime and at most one renewal per day. The first visit upgrades an unexpired 12-hour session. New sign-ins with no display open pairing. QR links show sign-in before code confirmation. Existing controllers resume without new pairing. The live Studio build, health, Google configuration and signed-out QR path passed verification. No schema or TV changes.

## December 18 — Mobile Studio and Google sign-in released

After owner approval, saved a D1 recovery bookmark, applied migrations 0003 and 0004 and released the tested Studio and Worker. The production page matched the tested build. The health check, Google challenge and sign-in button loaded successfully. The account endpoint rejected unauthenticated access. The owner still needs to choose a Google account under Settings. Counts were unchanged at one paired display, one source and 76 photos. No physical TV update or SmartThings change.

## December 18 — Mobile Studio and shared access, local review

Simplified the phone layout into Home, Photos, Themes and Settings. Home concentrates on the current photo and remote. The theme gallery, presets and advanced options have separate views. Multiple Studio sessions can control one paired TV. Version checks flag competing settings edits while library refreshes leave theme drafts intact.

Added optional Google sign-in for one owner, with access-key recovery. Verified Google's button rendered on localhost. Account selection and live Google identity verification remain untested. Local checks passed for the build, unsigned package validation, type checking, lint, 30 unit tests and 11 browser tests. The separate offline preview used only bundled landscapes and made no web requests. No production migration, deployment, TV installation or automation change.

## December 18 — Five-minute SmartThings launch enabled

The owner accepted possible interruptions from cached Home status. Enabled a single Samsung cloud automation with one-minute polling, 300 seconds on Home, two refreshes 15 seconds apart and a final ten-second wait. The TV confirmed a cold automatic launch between 324 and 332 seconds after Home was reported. Samsung's next refresh recognized AmbientOS. Verified enabled status, signed out the temporary CLI profile and left the separate Cloudflare trial paused. The TV package and main Worker were unchanged.

Added the rule generator and offline command and guard checks. All 29 unit tests, type checks and lint passed. See [timing, limitations and how to disable it](docs/AUTOMATIC_ACTIVATION.md#active-smartthings-automation).

## December 18 — Netflix switch between refreshes

The observation-only rule was due to refresh 300 and 315 seconds after Samsung reported Home. The owner pressed Netflix at about 305 seconds. Samsung still reported Home at 313.3 seconds and timestamped Netflix at 315.319 seconds. The next read would block a launch. Verified removal of the temporary rule and signed out the test CLI profile. Automatic launch remains disabled. See the [physical test timeline](docs/AUTOMATIC_ACTIVATION.md#netflix-switch-between-refreshes-18-december-2026).

## December 18 — Netflix switch near the five-minute cutoff

In a refresh-only SmartThings test with Cloudflare paused, Samsung timestamped Netflix 299.54 seconds after Home. Both post-deadline checks showed Netflix. The condition for launching failed in this run. Execution of the two delayed refreshes remains unverified. Removed the temporary rule, signed out the temporary profile and restored Cloudflare observation. Automatic launch remains disabled. See the [physical test timeline](docs/AUTOMATIC_ACTIVATION.md#netflix-switch-near-the-five-minute-cutoff-18-december-2026).

Added an offline regression test for the separate Worker timer covering cached Home and Netflix at 300 and 315 seconds. All 27 unit tests, type checks and lint passed.

## December 18 — Native SmartThings cloud rule

Temporarily paused the separate observation Worker to isolate a refresh-only SmartThings rule. The previous app label persisted for over five minutes after switching to Home. Samsung's one-minute schedule detected Home, but the timestamp stayed unchanged past the 300-second threshold. Neither execution of the delayed branch nor cancellation on exit was verified. No automatic launch was enabled.

Verified removal of the temporary rule and restored Cloudflare observation. Its next refresh changed a stale Home reading to another app and the protected timer remained at zero. The temporary CLI profile was signed out. Type checks, lint and 26 unit tests passed. The TV and main Worker were unchanged. See [physical results](docs/AUTOMATIC_ACTIVATION.md#native-smartthings-rules-test-18-december-2026).

## December 18 — Five-minute Home trial and local TV build

Deployed a separate observation Worker using a private Cloudflare Durable Object, with no Studio or photo bindings. Verified SmartThings device refresh from Cloudflare. One fresh Home reading was followed by eight stale readings. The comparison timer reached 300 seconds while the protected timer stayed at zero. The trial sent no launch. Live tests identified Netflix and a broadcast channel after explicit refresh. The earlier Home reading remained visible until Netflix status arrived. The owner chose to retain the stale-data block.

The owner left the physical TV and the main Worker on 1.0.5. The local 1.0.6 build adds a brief fade on first photo and resume with a reduced-motion override. Build, 14 package checks, type checks, lint and 26 unit tests passed. Nine of ten browser tests passed initially. The full-photo pixel test sampled the fade, so it now waits for full opacity. All six display tests passed on rerun.

## December 18 — SmartThings launch retest

The physical TV confirmed a cold start of AmbientOS from Home through one approved SmartThings command. A device refresh changed the channel name while the reported Idle timestamp remained stale. The three local activation tests passed for continuous idle, interrupted activity and stale samples. The physical test used a manual timer. No recurring launch was enabled. See [activation results](docs/AUTOMATIC_ACTIVATION.md).

## December 18 — Samsung screen saver, version 1.0.5

The TV reported keep-awake disabled, an available AppCommon API, no rest limit and no scheduled Night Clock. Enabled suppression for active playback on the paired TV. Requests now depend on ongoing local playback instead of the last successful network poll. Samsung callbacks report success, timeout and failure counts. A four-minute renewal and 30-second retry delay limit request frequency. Late callbacks cannot override a newer playback state. Pause, suspension, exit, Night Clock and extended playback stalls restore screen protection.

Build and package checks, type checks, lint, 20 unit tests and nine browser tests passed. The owner approved publication and installation. Verified the live simulator assets and health, the signing author, device certificate, both signature manifests and the installed 1.0.5 package. The TV reported visible playback, two accepted screen-saver suppression requests including the automatic renewal, zero failures and completion of the 76-photo round following the update.

## December 18 — Full photo, version 1.0.4

Confirmed the installed 1.0.3 player completed a 39-photo Shuffle round. The library subsequently grew to 76 photos. Full photo fits the complete image into the TV frame and fills the unused space with a blurred backdrop. The simulator preserves the corners of portrait, square, landscape, widescreen and panoramic samples. The TV confirmed 1.0.4, Full photo, Corner Date and continued playback. Type checks, lint, 19 unit tests and eight browser tests passed.

Extended Drive previews to oversized originals. Corrected four PNG references that were indexed before deployment. A disposable local Worker decoded 76 distinct photos. A later accelerated simulator attempt encountered three failed downloads. Separately the physical TV subsequently reported 20 completed rounds, a last complete round size of 76 and no new errors after the PNG refresh. Comparison layouts are previews only.

## December 17 follow-up — Drive HEIF support and Shuffle, version 1.0.3

Drive listed seven JPEG and seven HEIF photos. The old provider skipped HEIF. The landscape-only setting then left three of the seven eligible. Switched the selected TV to all orientations with Shuffle and ten seconds preserved. The provider now obtains compatible Google previews of HEIF and HEIC server-side. No original files changed. Set aside the unpublished clock experiment. The active clock renderer remains the 1.0.2 version.

Replaced the per-refresh Shuffle bag with distinct successful display tracking. Refreshes reconcile the remaining photos and add new arrivals. Local storage preserves the round across relaunches when available. Unavailable slides get a retry and do not count as displayed. Diagnostics report round sizes and progress. The TV and simulator share this logic.

Type checks, lint, 19 unit tests, seven browser tests and 14 unsigned package checks passed. A disposable Worker decoded 14 distinct photos from the real folder in memory. The updated Chrome simulator completed two accelerated rounds of 14 unique Drive slides each. The owner approved both releases. Verified the deployed assets and Worker health, the widget signing author, device certificate and signature manifests. Installed 1.0.3 over the previous app without losing pairing.

## December 17 follow-up — Depth Clock, version 1.0.2

Added automatic silhouette tracing to the shared Studio and TV renderer. The display samples a small raster of the visible crop when the photo or crop changes. It tests clock positions and sizes, then clips the clock behind a distinct outline. A compatible uploaded foreground takes priority. If a legible overlap cannot be found, the clock remains in front. This is an edge heuristic and can follow the wrong outline in cluttered photos. No external inference, new credentials or storage changes.

Build and all 14 unsigned widget checks, type checks, lint and 17 unit tests passed. Seven browser tests passed using a disposable local D1 database. Repeated the three display tests after refining high-contrast edge accuracy. Reviewed simulator captures. With owner approval, published Studio and the Worker and confirmed the live assets matched the build after an initial mixed response. Verified the signing author, TV certificate and both signature manifests. Updated the TV in place, selected Depth Clock and preserved pairing and the ten-second setting. The paired TV reported active automatic depth on a Drive image with no errors.

## December 17 follow-up — photo themes, version 1.0.1

Removed filename overlays, including for saved presets. Retained library titles for organization. Pure Photo, Corner Date and Quiet Dial bypass dimming, blur and widgets. Clock contrast uses local shadows. Music deferred by owner. Type checks, lint, 16 unit tests, six isolated Chrome tests and widget file verification passed. Reviewed simulator captures for the three new themes.

Published Studio and the Worker with approval. Verified the live assets and health check. Tizen-Core first derived the wrong app ID from a versioned filename and failed before changing the original app. Preserved the 1.0.0 package, verified the signing author, target and digests, then used the Samsung app installer through SDB with the original filename. Verified the installed 1.0.1 version and launch. The update helper now follows that sequence and passed a mock command test. The paired TV reported advancing Drive photos with zero diagnostic errors. Kept the owner's newer Corner Date selection and 10-second duration.

## December 17 follow-up — SmartThings launch verified, idle signal unreliable

Inspected the actual SmartThings device profile and tested a single owner-approved launch from Home. The TV changed from AmbientOS hidden to visible. SmartThings continued to show the original Idle reading even after refresh, with no playback status. This cannot safely trigger an automatic launch. No recurring automation or deployment was made. See [SmartThings test results](docs/AUTOMATIC_ACTIVATION.md).

## December 17 follow-up — one-minute idle condition

Updated the local activation logic and browser simulator for one continuous minute of verified idle at Home with no running app or media. Unknown state, active inputs, paused media, stale observations and interruptions at the deadline block confirmation. Verified the override expires without being extended by later readings. All 16 unit tests, type checks, lint and an isolated TV build with 14 package file checks passed. No launch integration, deployment or change to the installed TV. The owner's SmartThings device capabilities still need checking. See [activation requirements](docs/AUTOMATIC_ACTIVATION.md).

## December 17 follow-up — slideshow resumed

The physical display reported a paused slideshow with a ten-second interval and multiple eligible photos. Sent one expiring resume command. Subsequent TV reports showed active playback, a changed photo and no errors. The reporting interval is too coarse to measure exact transition timing. No configuration or app release changed.

## December 17 follow-up — automatic launch investigation

The owner confirmed SmartThings registration. Checked the physical set's read-only local app status and documented the different visibility results for the two AmbientOS IDs. Reviewed automatic routines, Web app suspension, the Samsung screensaver, power-on options and the need for a local controller. The account-specific SmartThings action list and evidence of true idle remain unverified. No TV commands, new controller, scheduled launch or deployment. See [activation checks](docs/AUTOMATIC_ACTIVATION.md).

## December 17 follow-up — signed, installed and launched on the physical TV

Built AmbientOS 1.0.0 with the deployed HTTPS origin, verified all 14 unsigned files and signed with the owner's Samsung profile through Baseline SDK Tizen-Core. Confirmed that the distributor certificate covers the target DUID without the permission warning. Both signature manifests passed file digest checks. The UA43F5600FUXXL reported installation complete, listed AmbientOS and returned a successful launch with debugging off. The signed widget stays in ignored dist/AmbientOS.wgt, outside the source archive. The developer transfer used unencrypted SDB on the LAN. Extended playback, screen protection and reboot persistence remain unverified.

Post-launch verification found one recently online, paired Tizen display reporting the app visible at 1920 × 1080, a current photo and zero diagnostic errors. The report did not establish the photo source.

## December 17 follow-up — physical TV connection verified

Confirmed the actual TV address and retried after the owner performed a cold boot. The PowerShell helper connected to the UA43F5600FUXXL with the VS Code Baseline SDK. SDB listed it as a device and reported profile tv, platform version 8.0. This matches the minimum version in apps/tv/config.xml. The browser engine and widget behavior on this hardware are still untested. Next step is a Samsung signing profile including the connected TV's DUID. No widget was signed or installed.

## December 17 follow-up — Baseline SDK detected

Located the VS Code extension's bundled SDK and verified the helper finds both executables without a PATH change. SDB 4.2.36 started, but the initial TV connection timed out with an empty device list. Checked Tizen-Core pack, install and run options via local help. The connect helper now checks the requested serial and state. Mocked tests accepted the online target and rejected offline, missing and unrelated targets. TV connection, signing and installation remain pending.

## December 17 follow-up — VS Code and Baseline SDK

Updated the Windows TV guide and helper to use the Tizen Extension, Baseline SDK Tizen-Core (`tz`) and SDB. Found VS Code Tizen Extension 10.4.15 locally. The new doctor command could not locate either executable on PATH. Confirm the SDK folder chosen by the extension and set TIZEN_SDK before continuing. The TV build with the deployed HTTPS origin passed all 14 widget layout checks. Simulated CLI calls covered connection, launch, log streaming, packaging arguments and refusal to install without a signed file. No SDK command ran against a TV. Actual Samsung signing, installation and reboot behavior still require the owner's TV and certificate profile.

## December 17 follow-up — production Drive sync verified

This supersedes the earlier predeployment notes about Cloudflare and Drive. Reproduced the provider failure in the Worker runtime, which rejected the fetch redirect mode at the configured compatibility date. Updated apps/cloud/src/providers.ts to use manual redirect handling and reject 3xx responses. Added sanitized provider errors, a regression test and scripts/check-drive.mjs. The private-folder listing and JPEG retrieval succeeded with the real Drive account in an isolated local Worker. Type checks, lint and 14 Vitest cases passed. Updated the Drive secret with approval and deployed the backend fix to the existing Worker. Live health passed. Studio confirmed one Drive photo and a 60-minute sync interval. Physical TV verification remains pending.

## Initial implementation and validation history

- [x] Phase 0. Inspected empty workspace (.vscode preserved), initialized Git. Samsung lists the 2026 F5600F as Tizen. Exact runtime, installation and persistence require hardware. Use manual launch and visibility events. No tizen or sdb on PATH.
- [x] Foundation. npm workspaces, one Worker serving Studio and simulator, D1, standalone classic TV bundle.
- [x] Prove pairing, mock photos and settings in Chromium before feature work.
- [x] Themes and controls
- [x] Drive, REST and uploads (mocked remote responses)
- [x] Studio
- [x] Samsung adapter and packaging scripts (physical release pending)
- [x] Local validation and deployment guide
- [ ] Authorized production release, live provider and target hardware acceptance

External gates include Samsung certificate, physical set, service accounts and permission for deployment.

Phase 1–2 passed. npm install, npm run dev (Vite builds + 0001_initial.sql + Wrangler) and npm run e2e (1 passed, 18s, Chrome). apps/cloud/src/index.ts, apps/{studio,tv}/src/main.*, packages/core and tests/studio.spec.ts exercise the bundled collection, administrator, approval, clock and theme sync. Next expand shared renderer and controls.

Phase 3. Shared engine, display, weather, TV cache and command polling added. npm run build + npm run e2e passed the existing Chromium flow (17.7s). Phase 4. Added cloud providers, library and image limits. tsc -p apps/cloud passed. External provider accounts unverified. Next Studio controls and integration tests.

Phase 5. apps/studio responsive dashboard, library, source forms, preset editor, device controls and static shell. Vite built, Chrome screenshots captured. Upload displayed in simulator. Adjusted mobile title clipping. Initial expanded test timed out selecting Theme, changed to role selector. Phase 6. Tizen host checks, remote menu, QR and package metadata added. No SDK or TV connected.

## Phase 7 verification, Windows, 17 December 2026

- npm run build succeeded. TV JS 41.82 kB (16.85 kB gzip), CSS 3.66 kB, Studio JS 262.85 kB (83.84 kB gzip). Vite reports font URLs resolved at runtime. Packaging copies Inter and its license and HTTP returned 200 for the font. scripts/check-package.mjs checked 14 unsigned files, allowed names and no local server strings. XML parsing, ZIP CRC and PowerShell syntax passed. These checks cannot replace SDK validation.
- npm run migrate applied 0001_initial.sql and 0002_foregrounds.sql locally. npm run typecheck, npm run lint and npm test passed. 13 Vitest cases include a mocked signed Drive grant and recursive traversal, SQLite custom API snapshots, provider boundaries, weather, validation and automation. A live Worker weather request succeeded for the default example city.
- Browser results include the screenshots in docs and corrected narrow display title. The initial stale Wrangler asset index after client rebuild was fixed by touching the Wrangler config at the end of scripts/site.mjs. Tests use disposable credentials and database. Cached and bundled content cover network loss.
- The optional FastAPI reference passed its authenticated list and image test using .venv/Scripts/python.exe -m unittest discover -s optional/reference-photo-api. Starlette emitted a test-client deprecation warning. No server dependency in the core app.
- Wrangler deploy --dry-run read 25 static files, Worker 855.73 KiB, 143.42 KiB gzip. No Cloudflare resources, billing or deployment. GitHub workflow authored, no hosted CI run.

## Open items

- Awaiting physical tests. No Tizen CLI, SDB, Samsung account, target DUID or certificate was available. No signature, installation, startup persistence, HDR, screensaver restoration, thermal/overnight run or remote behavior verified. Tizen 8+ is the target. The exact SKU's runtime stays unknown. First hardware step is About This TV, then docs/TIZEN_SETUP.md.
- Awaiting accounts. Google Drive Viewer integration is read-only and tested with mocks. No live Drive, third-party custom server, R2 or full cloud account validation. Direct uploads use D1 or opt-in R2. No access to mobile Safari or Android hardware. Installability and offline launch need device acceptance.
- Unsupported or restricted. Automatic global idle launch, boot, remote wake, source detection, LAN controller, SmartThings and hardware brightness are disabled or absent. Simulated state transitions do not trigger an external launch. Google Photos partner API and Apple public album sync are disabled. Manual import replaces both.
- Partial. Clock contrast uses a configurable gradient. Widgets share placement and styling. No free dragging, external calendar or provider-specific field mapper. Presets contain device settings as well as visual settings. Background sync is periodic, one due source per trigger. Drive previews may download full photos. Cache Storage availability and quota are browser-specific. Free CPU, 10k imports, arbitrary device origins and large library behavior need measurement. Live reports can lag, particularly after abrupt power loss. This is a personal single-owner deployment.
- Next release step. Review docs/DEPLOYMENT.md with owner permission, create Free D1, set unique Worker secrets, check private photos, then build with the deployed origin and sign for the actual TV. Repeat tests after firmware changes. Keep credentials outside Git.

## Final browser run

npm run e2e passed 5/5 in 1.6 minutes. tests/api.spec.ts verified protected media including foregrounds and opaque-origin requests, authentication, revocation and command acknowledgements. tests/display.spec.ts covered seven themes and suspended polling. tests/performance.spec.ts exercised six transition settings and a failed JPEG. After 60 rapid advances Chrome reported 18 event listeners both times, 47 to 48 nodes, and JS heap from 1,826,192 to 2,237,640 bytes after collection. This is a short regression test. tests/studio.spec.ts walked through pairing, uploads, album selection, settings sync, playback, offline reload and revocation. No outstanding local test failures.

# Repeatable checks

December 18 shared removal passed 30 unit tests, 14 browser tests, build, type checks and lint. Tests covered cancellation, confirmation, revoked grants, stale selections, built-in protections, foreground cleanup and album membership. An isolated Miniflare D1 instance with a signed test Gmail identity removed a direct upload and a simulated Drive item together. Both image reads returned 404 and another Drive sync left both absent. A 320 px Chrome test with a simulated display verified the active slide changed after removal. Production checks matched the tested assets and confirmed the migration, Google sign-in UI, protected reads, 100 library photos, one TV and zero exclusions.

December 18 preview sync passed 30 unit tests, build, type checks, lint and all 14 browser checks including the corrected broken-image fixture rerun. In Chrome with a local Worker and a 390 px phone viewport, Studio followed the simulated TV in 830 ms for an automatic change, 205 ms for Next and 845 ms for Previous. The test also covered Shuffle, pause, resume, expanded preview and the Themes editor. The failure test checks the TV never reports an undecodable image. Live Studio assets matched the build. Health, sign-in UI and protected reads passed. Physical TV reports are recorded separately in [TV compatibility](TV_COMPATIBILITY.md).

December 18 shared photo actions passed 30 unit tests, 13 browser tests, build, type checks and lint. Chrome exercised the phone picker and a simulated Drive refresh. Local Miniflare D1 with a signed test identity accepted a multipart direct upload and mock Drive sync, denied photo deletion and source removal and blocked access after revocation. Production checks verified exact asset matches, both button labels, health, Google sign-in UI and protected reads.

December 18 family release passed 30 unit tests and 13 browser tests. Covered simulated Google signatures, separate TV grants, preview and confirmation, single use, expiration, cancellation, command isolation, revocation, two controller sessions, the TV remote menu and QR rendering. An isolated Miniflare D1 run confirmed the complete API sequence using a local test signing key, including a TV request with a null origin. The deployed site rendered Google's real sign-in button in a clean browser. The TV confirmed its version and original pairing. Real family account selection and code redemption remain a user action.

December 18 Google-first setup passed all 30 unit tests and 12 Chrome tests. A local database exercised the invitation migration. Signed test tokens covered mismatched email, unverified email, single-use redemption, subject mismatch and unlinking. The browser suite checks invited and linked login screens with a stub. A separate clean Chrome profile rendered Google's real button locally with a simulated invitation. No personal account was selected.

December 18 persistent sign-in release passed build, type checks, lint, 30 unit tests and 11 Chrome tests. Simulated time covered legacy upgrades, multiple renewals beyond 400 days, inactivity expiry, unlinking and sign-out. A separate local Chrome profile retained access after restart and received 401 after sign-out and a second restart. Production checks verified matching assets, health, sign-in before QR pairing and a protected display list without using owner credentials.

December 18 production smoke check passed after D1 migrations and deployment. Verified the Studio HTML against the tested build, health response, protected account endpoint (401 without a session), Google configuration, challenge and Google button on the deployed origin in a clean Chrome context. No identity was selected. Record counts and existing secret names matched before and after the release.

December 18 mobile review passed 30 unit tests and 11 Chrome tests on disposable local data, plus build, package layout, type checks and lint. The Studio tests use 320, 360 and 390 pixel viewports, pair a simulated display once, send a command from a second session, check conflicting edits and verify independent sign-out.

Google verification tests use local signatures and test keys. For a separate manual check, configure a web client for the precise localhost origin, sign in with the local key, open Settings → Google account and link a test identity. In a private browser window use the same Google account and confirm both sessions see the same display. Unlink from the key session and verify the Google session loses access. The Google button loaded during local review, but no personal identity was selected.

Use a disposable local checkout and local D1 database. Tests exercise the actual local API, create devices and upload copies of bundled photographs. Generated fixtures may remain in local storage. Do not run against production. The browser suite writes preview captures to test-results. Set CAPTURE_DOCS=1 only to refresh the README captures from a clean local setup. Use clean sample data to avoid including personal images.

~~~powershell
npm ci
npm run dev
~~~

In a second terminal use installed Google Chrome on Windows. If unavailable set $env:CI='true' and run npx playwright install chromium.

~~~powershell
npm run typecheck
npm run lint
npm test
npm run e2e
npx wrangler deploy --dry-run --config apps/cloud/wrangler.jsonc
~~~

Unit tests cover clock, DST-independent zone conversion, settings, collections, shuffle and weights, transition timing, failure backoff, cache eviction, command expiration and replay, usage, platform guards, automation, JPEG/PNG dimensions and signed provider requests. Mock fetch plus SQLite exercises pagination, metadata replacement and removals without cloud credentials. Playwright checks D1 authentication and authorization, conditional sync, images, QR pairing UI, mobile navigation, commands, offline reload, hardware-independent remote keys and visibility. See [implementation status](../IMPLEMENTATION_STATUS.md) for actual run results. [Reference provider tests](CUSTOM_PHOTO_API.md) are separate.

## Performance and acceptance

For Full photo, the simulator checks all four edges of portrait, square, landscape, 16:9 and panorama test images. The original fits within the frame, with blur applied only to the backdrop. Verify the TV reports Full photo and keeps the selected album.

For the screen saver, use the mocked Samsung callbacks to check renewal, delayed callbacks, errors and timeout recovery. Run the browser with failed sync requests and check that active playback continues to request suppression. Pause, hide, switch to Night Clock, resume and exit. In a physical TV report, saverStatus.state should become suppressed after the Samsung success callback. The accepted counter increases on successful renewals. A successful call does not verify the physical panel over an entire night.

Shuffle tests cover five 14-photo rounds, refresh, restart, library growth, failed downloads and cross-round duplicates. The TV reports rotation counts under diagnostics. Check total against the eligible album size, shown for distinct successful displays in the current round, and lastComplete for the size of the most recently completed round since launch. Use only aggregate results for private media. Verify Drive HEIF previews with the existing account on a disposable local database separately from the offline tests.

For a separate local instance, set `$env:AMBIENT_TEST_PORT = '8796'` in the Playwright terminal and use the matching local Wrangler port and a disposable database. The TV tests inject old caption, blur and dimming settings and check all eleven themes. They save Pure Photo, Corner Date, Quiet Dial and Depth Clock examples in test-results. Studio tests check the phone-width gallery and TV controls.

Depth Clock tests cover a simulated authenticated image response, the clock clipping path, an empty scene, a transparent foreground, static alignment during pan, and clearing depth on a theme change. Check the preview against the ridge in test-results/Depth-preview.jpg. On the TV, the latest report under diagnostics shows the active theme and the depth result. `auto` means a traced boundary, `cutout` means a transparent foreground, and `flat` means a clock over the complete photo.

- Vite prints gzip sizes. Check the archive root contains config.xml, index.html, icon.png, tv.js, tv.css, font, license and photographs. Confirm there are no credentials, absolute paths, localhost or unapproved domains. Validate actual SDK installation separately.
- The browser test checks two photo layers through theme changes and zero additional polls while suspended. For extended verification capture a baseline heap after warming the slideshow. Run overnight on the TV with mixed sizes, failures, repeated transitions and 100 suspend/resume cycles. Compare retained DOM, image surfaces, event listeners, timers and network requests. Test low storage by disabling Cache Storage. Bounds are design limits until measured on device.
- Default cadence is 12 seconds for configuration, a report on each visible slide change or pause state change, a heartbeat after about 60 seconds without changes and 30 minutes for optional weather. Check Worker analytics for CPU and D1 consumption on the intended library. No free-tier 10k load qualification.
- Confirm mobile Safari standalone, Android installation, keyboard focus, safe areas, display brightness, clock legibility, media keys and Back. See [hardware procedure](TV_COMPATIBILITY.md).

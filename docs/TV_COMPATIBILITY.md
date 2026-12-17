# Samsung UA43F5600FUXXL

December 18 shared removal — Studio and Worker update only. TV 1.0.8 already refreshes the playlist after a library version change. A simulated TV switched from a removed upload to the built-in fallback on the next sync in 5.7 seconds with six-second polling. Offline displays may keep cached images until they reconnect, and removed bytes may remain in local caches until eviction. No live photos were removed to test the physical set.

December 18, 1.0.8 — Signed and installed in place with the VS Code Baseline SDK. SDB warned of an unencrypted LAN transfer and the launch tool printed a permission warning before reporting success. The paired TV reported 1.0.8 visible with 76 photos and zero errors. Three consecutive reports matched distinct library photos, advancing the Shuffle count from 12 to 13 to 14 with 12.367 and 15.810 seconds between changes. Phone preview latency was tested in Chrome locally. Physical phone latency was not measured.

December 18 shared photo actions — Studio and Worker release only. The TV remains on 1.0.7. Uploads and Drive syncs use the existing library version signal. Choose All photos on Home to include both sources. The simulator verified playback of direct uploads.

December 18, 1.0.7 — Installed the signed update in place with the VS Code Baseline SDK. SDB warned of an unencrypted LAN transfer. The launch tool printed a permission warning followed by success. The physical TV then reported 1.0.7 visible, 76 photos in rotation and no errors. The simulator confirmed Down → Add device, QR display, Back and server cancellation. Personal Google sign-in and use of a code on the physical set were left to the owner.

December 18 Google-first setup — Controller-only local test. Studio still requires an authenticated owner before accepting a TV code. The TV widget, existing pairing and automation remain unchanged.

December 18 persistent sign-in release — Studio sign-in precedes TV approval. The TV still generates its own five-minute code. Tested new pairing, QR confirmation and reconnection in Chrome with the simulator. This controller update requires no new widget installation or re-pairing of existing TVs.

December 18 Studio release — Production retained the existing display registration. The browser simulator assets shipped with Studio. The installed TV widget and SmartThings rule were unchanged. Sign-in takes place on the controller, with no new TV pairing or Google prompt on the TV.

December 18 Studio preview — Two independent Chrome sessions controlled a simulated display with one pairing. Google sign-in is a Studio feature. The TV continues to use its existing device credential. This local preview did not change or test the physical TV, Samsung Home automation or power settings.

Hardware and research snapshot, 17 December 2026. AmbientOS 1.0.0 was signed, installed and launched on this physical set. Official support refers to the SDK or stated model family.

| Capability | Classification | Evidence and action |
|---|---|---|
| Model, year and OS family | Confirmed through reliable documentation | [Samsung India](https://www.samsung.com/in/multistore/in_asc/pd.UA43F5600FUXXL/) lists 43F5600FU, FHD, 2026, Samsung Tizen OS. Target 1920 × 1080. |
| Installed OS, firmware and engine | Tizen 8.0 confirmed via SDB on this unit | The connected UA43F5600FUXXL reported profile tv and platform version 8.0. The widget targets 8.0. Verify the firmware and actual browser user agent on this set before applying the [engine specifications](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html). |
| HTML, CSS, JS, storage | Requires physical TV testing | Baseline Tizen 8.0. Classic IIFE, Chrome 94 JS target. Layout relies on M105+ container units. Verify variable WOFF2, Intl zones, CSS animations, fetch, blob URLs, image.decode and Web Crypto. Inspect localStorage and Cache Storage after reboot. IndexedDB is an alternative, unused. See engine table above. |
| Developer Mode, SDB and WGT | Officially supported | [VS Code TV connection](https://developer.samsung.com/smarttv/develop/tools/additional-tools/vscode/connecting-to-tv-device.html), [Baseline SDK Tizen-Core CLI](https://github.com/Samsung/tizen-docs/blob/master/docs/sdk-tools/baseline-sdk/tizen-core/tizen-core-cli.md), [Samsung certificates](https://developer.samsung.com/smarttv/develop/tools/additional-tools/vscode/creating-certificates.html). Confirm the SDK path, DUID, signature and launch on the actual unit. |
| Persistence of developer install and requirement to keep developer mode on | Unknown | [Installation FAQ](https://developer.samsung.com/smarttv/develop/faq/application-installation.html) does not guarantee this combination. Uninstall removes local data. Test standby, cold reboot, disconnected PC and later firmware updates separately. |
| Startup, visibility and background | Officially supported | [Multitasking](https://developer.samsung.com/smarttv/develop/guides/fundamentals/multitasking.html) covers hide and resume. Suspend timers on hidden. [Prelaunch](https://developer.samsung.com/smarttv/develop/guides/fundamentals/prelaunching-applications.html) is no guarantee of visible launch. No background service. |
| Replacement screensaver, boot launch and global idle callback | Unsupported | No public consumer-TV route established. Hotel TV provisions in installation FAQ are out of scope. |
| Foreground screensaver control | Officially supported | [AppCommon](https://developer.samsung.com/smarttv/develop/guides/fundamentals/setting-screensaver.html). Auto Protection Time and firmware affect results. Requires opt-in here. |
| Remote navigation | Officially supported | [Remote keys](https://developer.samsung.com/smarttv/develop/guides/user-interaction/remote-control.html). Mandatory arrows, Enter and Back. Register optional media keys individually. Test the supplied remote. |
| Firmware and model diagnostics | Officially supported | [ProductInfo](https://developer.samsung.com/smarttv/develop/api-references/samsung-product-api-references/productinfo-api.html) with productinfo privilege. Values may be family codes. |
| Filesystem and USB | Requires physical TV testing | [Samsung FAQ](https://developer.samsung.com/faq) describes filesystem permissions and USB events. No privileges requested and no USB dependency. |
| Network, HTTPS, TLS, CSP, CORS | Requires physical TV testing | [App configuration](https://developer.samsung.com/smarttv/develop/guides/fundamentals/configuring-tv-applications.html), [Tizen runtime](https://docs.tizen.org/platform/compliance/media/tizen-3.0-wrt-core-spec.pdf). Internet privilege, configurable origin and HTTPS-only connect policy. Check actual Origin header, preflight, clock and certificate trust. Do not bypass TLS. |
| LAN discovery, pairing, launching, app list, power and current input | Experimental | [Home Assistant](https://www.home-assistant.io/integrations/samsungtv/) and [samsungtvws](https://github.com/xchwarze/samsung-tv-ws-api) describe model-dependent support. No verified target protocol. |
| Active app, HDMI signal and playback across apps | Partial evidence | The local TV interface reported AmbientOS running and visible under its installed identifier. This cannot establish system-wide idle, current HDMI signal or playback in other apps. See [SmartThings and local tests](AUTOMATIC_ACTIVATION.md). |
| Hardware backlight, wake and power-off | Unsupported | No verified control for this app and SKU. Night Clock dims pixels. LED backlight still consumes power. |

## Hardware acceptance

December 18, SmartThings cloud launch enabled. With the previous Cloudflare trial paused, the local application status changed from stopped to running and visible between 15:16:28 and 15:16:36 IST after Samsung detected Home at 15:11:04. The following refresh reported AmbientOS. No launch was sent manually. A stale Home reading or media behind the Home overlay could still cause an interruption. See [activation results](AUTOMATIC_ACTIVATION.md#active-smartthings-automation).

December 18, version 1.0.5. The signed installation used the private LAN and the Baseline SDK warned about unencrypted transfer. The launch tool printed a permission warning followed by success. The local TV status then confirmed AmbientOS was visible. AppCommon accepted the initial request and the four-minute renewal on the physical set and the TV reported completion of a 76-photo round with no errors. Simulated tests cover pause, hide, resume, Night Clock, exit, offline playback and retry handling. A callback cannot guarantee behavior under all firmware power settings or confirm a full unattended night of playback.

On December 18 the 1.0.4 player reported Full photo enabled, with Corner Date and ten-second Shuffle playback. A later physical report showed 20 completed rounds, including a most recent round of 76 distinct slides. The screen-saver option was initially off. The TV reported AppCommon available.

The physical set confirmed the 1.0.3 in-place installation. The Baseline SDK warned of an unencrypted local transfer and printed a permission warning during launch. The app subsequently reported running and visible with the original pairing. The photo renderer did not change in this release. The simulator separately displayed two complete rounds of the 14-image Drive library. Check device diagnostics for actual on-device rotation counts.

Version 1.0.2 installed over 1.0.1 via the Baseline SDK update helper. SDB warned that the signed widget transfer on the private network was unencrypted. The launch command printed an operation permission warning before reporting a successful launch. The TV app list confirmed 1.0.2 and the TV reported AmbientOS running and visible. The existing pairing reported Depth Clock, automatic outline detection on a Drive slide and zero errors. Visual review used simulator captures. Actual on-panel edge quality still needs visual confirmation.

Version 1.0.1 installed over 1.0.0 using the same signing author and the TV's Samsung app installer. The local app list confirmed 1.0.1. Pairing survived, the TV reported visible playback with changing Drive photos and zero errors, and the selected theme was Corner Date. Verified theme rendering in the simulator. Physical panel brightness was not measured.

The one-minute idle condition passed simulated observations only. On the awake TV, SmartThings brought a hidden widget to the foreground on December 17 and launched the stopped app on December 18. The device profile reported the same old Idle timestamp on Home and while AmbientOS was visible, even after a device refresh. The separate five-minute Home trial uses the channel label. Netflix and a live channel returned labels distinct from Home after refresh. Before that refresh, SmartThings still showed Home during Netflix playback. YouTube, Prime Video and HDMI have not been verified on the set. See [SmartThings test results](AUTOMATIC_ACTIVATION.md).

December 18, native SmartThings Rules. With the Cloudflare trial paused, Samsung continued reporting the streaming app for more than 300 seconds after the owner switched to Home. A scheduled cloud refresh detected Home. After another 300 seconds the Home timestamp was still unchanged. The test used refresh commands only. No automatic launch was verified.

December 18, Netflix switch at approximately 290 seconds. SmartThings still returned Home at 298.6 seconds. It timestamped Netflix at 299.54 seconds, confirmed by reads at 303 and 317 seconds. Both readings would prevent launch. The observation cannot establish whether both delayed refresh commands ran. See the [test timeline](AUTOMATIC_ACTIVATION.md#netflix-switch-near-the-five-minute-cutoff-18-december-2026).

December 18, Netflix switch at approximately 305 seconds. SmartThings reported Home at 313.3 seconds and timestamped Netflix at 315.319 seconds. This is consistent with the second refresh detecting the switch. An immediate check at 315 seconds could still see cached Home. See the [second refresh test](AUTOMATIC_ACTIVATION.md#netflix-switch-between-refreshes-18-december-2026).

Version 1.0.6 is a local build only. The paired simulator fades in the first decoded photo on startup and fades the display back in on resume. Reduced motion skips the animation. The installed 1.0.5 widget remains unchanged.

The physical TV acknowledged an AmbientOS resume command while paused and subsequently reported a changed photo without diagnostic errors. Exact transition timing was not measured.

After launch the Worker received a paired Tizen display report with the app visible at 1920 × 1080, a current photo and zero reported errors. This was a single observation. Photo source, visual quality and long-run stability remain unverified.

The Windows helper detected the VS Code Baseline SDK and started SDB 4.2.36. The confirmed TV address accepted SDB after a cold boot with Developer Mode enabled. SDB reported the expected model and platform version 8.0. The TV accepted the signed WGT, completed installation and reported a successful launch. Extended playback and reboot persistence are pending.

1. Photograph the model and software version in Settings → Support → About This TV or Contact Samsung. Compare the full suffix. Do not publish serial number, MAC or DUID.
2. Follow [installation](TIZEN_SETUP.md). Down → Diagnostics shows the host, user agent, API availability and firmware. Record the version and compare it with the engine table. Export the last report from Studio Settings.
3. Test Back, media keys, HDMI switching, a long streaming session, visibility resume and opt-in saver restoration. Check that the SmartThings rule launches only after an uninterrupted Home interval. Disable the rule when testing manual activation in isolation.
4. Test JPEG, PNG, WebP and portrait images, large fonts and safe edges. Pull Wi-Fi, cold start, reconnect and revoke. Check cache eviction and actual storage. Repeat after a day with the computer off. Record date, SDK, firmware, observed behavior and issues here.

# AmbientOS

A photo display for Samsung TVs with a phone-friendly control panel. Run Studio and the simulator locally, then deploy a single Worker and install the signed Tizen Web widget. With a working installation, the TV connects directly to the hosted backend and the PC can shut down.

![AmbientOS Lock Screen on the 1920 × 1080 simulator](docs/tv.jpg)

**Status** — AmbientOS 1.0.8 was signed, installed and launched on a Samsung UA43F5600FUXXL running Tizen 8.0. See [evidence](docs/TV_COMPATIBILITY.md), [activation](docs/AUTOMATIC_ACTIVATION.md) and [implementation status](IMPLEMENTATION_STATUS.md).

## Connect a family account

1. Open Studio and choose **Sign in with Google**. Use a Gmail account.
2. While AmbientOS is running on a registered TV, press **Down → Add device** on the remote.
3. Enter the eight digits in Studio and choose **Connect TV**. Alternatively scan the QR, sign in and confirm the code. Each code works once for five minutes. Press Back to cancel.

Repeat with a fresh code for each new account. The same account can sign in on other phones and see its paired TVs. Family members can control those TVs and add or remove photos across the household library. Owners can remove a grant in **Settings → Family access**. Choose **Use access key** for owner tasks such as registering a new display or changing Drive sources.

In **Photos**, every paired account can use **Add photos** to select pictures on the phone or **Sync Drive** to refresh a connected Google Drive folder. Phone uploads go to the shared **Uploads** album in AmbientOS. Select **All photos** on Home to show both sources together. Changing a filter in Photos leaves the TV album unchanged.

To remove pictures, open **Photos → Select**, tap up to 100 photos and choose **Remove**. Review the selection and confirm. For one picture, open it and choose **Remove photo**. This affects the shared library, albums and all paired TVs. Uploaded copies are permanently deleted. Drive originals stay in Drive and the connected source skips them on future syncs. A TV refreshes on its next successful sync. Built-in landscapes stay available.

## Try it on Windows

Use Node 24 LTS or later with npm. In a PowerShell terminal at the project root run the following commands.

~~~powershell
npm ci
npm run dev
~~~

The first run generates a local access key in the ignored apps/cloud/.dev.vars file, builds both clients, migrates local D1 and starts Wrangler. To copy only the generated local key in another PowerShell terminal, run the following.

~~~powershell
((Get-Content apps/cloud/.dev.vars | Select-String '^ADMIN_KEY=').Line -replace '^ADMIN_KEY=', '') | Set-Clipboard
~~~

1. Open [Studio](http://127.0.0.1:8787/). Paste the key and sign in. Keep this value private.
2. Open the [TV simulator](http://127.0.0.1:8787/tv/) in a separate window. Click Pair TV in Studio and approve the eight digits with a device name. Local URLs work on the development computer. The QR becomes useful on your phone after HTTPS deployment.
3. The bundled Landscapes album starts automatically. Try Photos → Add photos, then choose Uploads on Home. In Themes, adjust the clock and press Apply. Allow around 12 seconds plus a Studio refresh.
4. Use Left/Right, Enter, Up for information, Down for quick settings and Escape for Back. Down also offers fullscreen, simulated sleep, connectivity loss and mock idle samples. Keep the simulator visible to receive commands.
5. Stop the server with Ctrl+C. Use npm start to resume an existing build or npm run dev after source changes. npm run build refreshes static assets. Development does not need Cloudflare authentication, Docker or a running Python API.

## Studio

![Studio desktop capture](docs/studio.png)

[Phone layout capture](docs/mobile.png)

- Pair multiple TVs. Home, expanded preview and Themes follow the photo the selected TV reports as visible, including Shuffle and remote skips. Studio renders it locally, so the network and image loading can delay the preview. An offline display shows its last reported photo when available.
- In **Themes**, choose **Pure Photo** for an unobstructed picture, **Corner Date** for a small digital time and date, or **Quiet Dial** for an analog clock. These three themes ignore dimming, blur and widgets. They preserve your album, photo fit, timing, transitions and scheduled night settings. Photo names stay in the library.
- Lock Screen, Ambient, Cinematic, Art Gallery, Minimal, Smart Display and Night Clock are also available. Clock contrast adds a local shadow. Adjust photo dimming separately in **Photos & motion**. Save named presets or apply settings to multiple devices.
- Choose **Depth Clock** to place the time behind a prominent outline. Each display analyzes the visible crop locally, including Google Drive photos. Clear ridges and distinct silhouettes work best. Busy scenes may produce imperfect edges. If there is too little room for readable digits, the time stays in front. This theme uses hours and minutes, an optional date above, automatic placement and full brightness. Pan and zoom pause while the clock is layered.
- For a precise cutout on a direct upload, open it in Photos and attach a matching transparent PNG foreground under 950 KB. Use the same crop and aspect ratio. Lock Screen uses this foreground directly. Depth Clock checks how much of the time the cutout would cover before using it.
- Browse albums, mark favorites, search or select photos. Direct uploads are optimized on the client. Cloud delivery requires authentication. Offline playback uses saved settings and cached or bundled photos.
- In **Themes → Photos & motion → Fit** select **Full photo**. AmbientOS centers the complete image, fills unused space with a blurred backdrop, and disables pan and zoom. Depth Clock moves to the side for portraits and square images. Drive originals are unchanged.
- In **Themes → Schedule & power** turn on **Suppress screensaver during playback** and apply. On supported Samsung TVs the slideshow requests this only while playing in the foreground. Pause, exit, Night Clock, suspension or a stalled slideshow restore screen protection. TV sleep timers and power policies are separate.
- Choose **Orientation → All** and **Order → Shuffle** to include portrait and landscape images. The TV remembers which photos it has shown across routine syncs and restarts when local storage is available. Each new round includes all playable slides and avoids starting with the last photo of the previous round. Previous can intentionally revisit photos. Drive HEIF and HEIC files use Google-generated previews.
- Use a private [Google Drive folder](docs/GOOGLE_DRIVE.md) or [custom HTTPS API](docs/CUSTOM_PHOTO_API.md) through Photos → Sources. The [provider guide](docs/PHOTO_PROVIDERS.md) explains upload limits and optional R2. Google Photos partner access and Apple public album crawling are disabled. See [Google Photos](docs/GOOGLE_PHOTOS.md) and [iCloud](docs/ICLOUD_SHARED_ALBUMS.md) for manual import options.

## Install for daily use

1. Follow [deployment](docs/DEPLOYMENT.md). The baseline targets ₹0 for personal use on Workers Free, D1 Free, workers.dev HTTPS and existing storage. Verify [current quotas and usage estimates](docs/COSTS.md). R2 requires a separate decision and can incur fees.
2. Open the deployed URL in iPhone Safari, use Share → Add to Home Screen, then open the saved app. On Android Chrome use Install app or Add to Home screen. Desktop Chrome and Edge offer installation from the address bar or browser menu. Sign in inside the installed PWA. Studio needs connectivity to read private data or save changes.
3. Follow [Samsung setup](docs/TIZEN_SETUP.md). Let the VS Code Tizen Extension install the Baseline SDK. Run `./scripts/tizen.ps1 doctor` to locate Tizen-Core and SDB. Set AMBIENT_ORIGIN before building. `npm run build:tv` creates `dist/AmbientOS-unsigned.wgt` for inspection. With your Samsung certificate profile, `npm run package:tv` signs a separate `dist/AmbientOS.wgt` for installation.
4. Pair the TV with the deployed Studio. Verify playback, offline restart and recovery before relying on it. No external deployment or subscription is performed during development.

## Architecture

~~~mermaid
flowchart LR
  Phone[Studio PWA] -->|HTTPS session| Cloud[Worker and static assets]
  TV[Standalone Tizen widget] -->|HTTPS bearer| Cloud
  Browser[Browser TV simulator] --> Cloud
  Cloud --> DB[(D1)]
  Cloud --> Drive[Google Drive]
  Cloud --> API[Approved photo API]
  Cloud --> Weather[Open-Meteo]
  Cloud -. optional .-> R2[(R2)]
~~~

The three apps share TypeScript models. The TV and Studio share a vanilla renderer. The API is built with Hono, Web Crypto and Zod. Read [architecture](docs/ARCHITECTURE.md), [API](docs/API.md), [security](docs/SECURITY.md) and [testing](docs/TESTING.md).

~~~powershell
npm run typecheck
npm run lint
npm test
npm run e2e
npm run build
~~~

The browser tests require the local server, Chrome and a disposable database. Do not point them at a personal deployment. If assets are missing, rebuild and restart Wrangler. For pairing failures verify the origin, code expiration and system clock. See [troubleshooting](docs/TROUBLESHOOTING.md).

Software is [MIT licensed](LICENSE). See [photo, font and icon sources](docs/ASSETS.md) for separate terms.

## Contributors

- [Abhinav Garg](https://github.com/ABHINAVGARG05)

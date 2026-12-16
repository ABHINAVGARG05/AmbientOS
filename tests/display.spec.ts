import { test, expect } from "@playwright/test";
import { themes, defaults, isPhotoTheme } from "../packages/core/model";
import { demo, mockPhotos } from "./photos";
test("upgrade discards cached landscapes and empty albums never display stock images", async ({
  page,
}) => {
  const stockRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/media/")) stockRequests.push(r.url());
  });
  await page.addInitScript(() => {
    localStorage.token = JSON.stringify("fixture");
    localStorage.current = JSON.stringify("demo0");
    localStorage.list = JSON.stringify([
      {
        id: "demo0",
        source: "demo",
        src: "media/1.jpg",
        title: "Still waters",
      },
    ]);
  });
  await page.route("**/api/v1/**", (r) =>
    r.request().url().includes("/library?")
      ? r.fulfill({ json: { photos: [], after: "" } })
      : r.fulfill({ status: 304 }),
  );
  await page.goto("/tv/");
  await expect(page.locator("#empty")).toContainText("Add photos");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#display img[src]")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.list))).toEqual([]);
  expect(stockRequests).toEqual([]);
  const response = await page.request.get("/tv/media/1.jpg");
  expect(response.headers()["content-type"] || "").not.toContain("image/jpeg");
});
test("paired player fades in once on entry and resume without an overlay", async ({
  page,
}) => {
  await page.route("**/api/v1/**", (r) => r.fulfill({ status: 304 }));
  await mockPhotos(page);
  await page.addInitScript(() => {
    localStorage.setItem("token", JSON.stringify("mock-display"));
    document.addEventListener("animationstart", (event) => {
      if (event.animationName === "ambient-entry")
        document.body.dataset.entries = String(
          Number(document.body.dataset.entries || 0) + 1,
        );
    });
  });
  await page.goto("/tv/");
  const display = page.locator("#display");
  const body = page.locator("body");
  await expect(body).toHaveAttribute("data-entries", "1");
  await expect(page.locator("#overlay")).toBeHidden();
  await expect(display).toHaveCSS("opacity", "1");
  await page.keyboard.press("ArrowRight");
  await expect(display).toHaveAttribute("data-photo", "demo1");
  await expect(body).toHaveAttribute("data-entries", "1");
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect(display).toHaveCSS("animation-name", "none");
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await expect(body).toHaveAttribute("data-entries", "2");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(display).toHaveCSS("animation-name", "none");
});
test("TV menu cycles all themes, remote controls, bounded layers, no polling during suspension", async ({
  page,
}) => {
  let polls = 0;
  await mockPhotos(page);
  page.on("request", (req) => {
    if (req.url().includes("/sync")) polls++;
  });
  await page.goto("/tv/");
  const screen = page.locator("#display");
  await expect(screen).toHaveAttribute("data-photo", "demo0");
  await expect(page.locator("#overlay canvas")).toBeVisible();
  await page.keyboard.press("Escape");
  for (const t of [...themes.slice(1), themes[0]]) {
    await page.keyboard.press("ArrowDown");
    await page.getByRole("button", { name: "Theme" }).click();
    await expect(screen).toHaveAttribute("data-theme", t);
    await expect(screen.locator("img")).toHaveCount(2);
  }
  await page.keyboard.press("Enter");
  await expect(screen).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("ArrowRight");
  await expect(screen).toHaveAttribute("data-photo", "demo1");
  await page.keyboard.press("ArrowDown");
  await page.getByRole("button", { name: "Suspend" }).click();
  const start = polls;
  await page.waitForTimeout(2800);
  expect(polls).toBe(start);
  await page.getByRole("button", { name: "Wake" }).click();
  await expect.poll(() => polls).toBeGreaterThan(start);
});
test("legacy titles stay hidden and photo themes keep the original exposure", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    serviceWorkers: "block",
    viewport: { width: 1280, height: 720 },
  });
  await page.route("**/api/v1/**", (r) => r.fulfill({ status: 304 }));
  await mockPhotos(page);
  await page.addInitScript(
    ({ defaults, demo }) => {
      localStorage.setItem("token", JSON.stringify("mock-display"));
      localStorage.setItem(
        "config",
        JSON.stringify({
          ...defaults,
          caption: true,
          contrast: true,
          dim: 74,
          blur: 1,
          transition: "Instant",
          duration: 3600,
          size: 20,
        }),
      );
      localStorage.setItem("list", JSON.stringify(demo));
    },
    { defaults, demo },
  );
  await page.goto("/tv/");
  const scene = page.locator("#display");
  await expect(scene).toHaveAttribute("data-photo", "demo0");
  for (const t of themes) {
    await expect(scene).toHaveAttribute("data-theme", t);
    await expect(scene).not.toContainText(demo[0].title);
    await expect(scene.locator(".shot[src]")).toHaveAttribute("alt", "");
    await expect(scene.locator(".veil")).toHaveCSS("background-image", "none");
    if (isPhotoTheme(t)) {
      await expect(scene.locator(".veil")).toBeHidden();
      await expect(scene.locator(".widgets")).toBeHidden();
      await expect(scene.locator(".shot[src]")).toHaveCSS(
        "filter",
        "blur(0px)",
      );
      if (t === "Pure Photo") await expect(scene.locator(".time")).toBeHidden();
      if (t === "Quiet Dial")
        await expect(scene.locator(".dial")).toBeVisible();
      if (t === "Corner Date") {
        await expect(scene.locator(".date")).toBeVisible();
        await expect(scene.locator("strong")).toBeVisible();
      }
      await page.screenshot({
        path: "test-results/" + t.replaceAll(" ", "-") + ".jpg",
        quality: 90,
      });
    }
    await page.keyboard.press("ArrowDown");
    await page.getByRole("button", { name: "Theme" }).click();
  }
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#overlay h1")).toHaveText("Display details");
  await page.close();
});

test("Depth Clock follows a Drive-style blob, resets on a blank photo, and respects an uploaded cutout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.setFixedTime(new Date("2026-12-17T04:11:00Z"));
  await page.route("**/api/v1/**", async (r) => {
    const url = r.request().url();
    if (url.endsWith("/ridge")) return r.fulfill({ path: "media/1.jpg" });
    if (url.endsWith("/flat") || url.endsWith("/mask")) {
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360">' +
        (url.endsWith("/mask")
          ? '<path d="M0 230 L265 124 L640 230 V360 H0Z" fill="navy"/>'
          : '<rect width="640" height="360" fill="teal"/>') +
        "</svg>";
      const sharp = (await import("sharp")).default;
      return r.fulfill({
        body: await sharp(Buffer.from(svg)).png().toBuffer(),
        contentType: "image/png",
      });
    }
    return r.fulfill({ status: 304 });
  });
  await page.addInitScript(
    ({ defaults }) => {
      localStorage.setItem("token", JSON.stringify("mock-display"));
      localStorage.setItem(
        "config",
        JSON.stringify({
          ...defaults,
          theme: "Depth Clock",
          seconds: true,
          dim: 74,
          blur: 2,
          duration: 3600,
          transition: "Pan",
          speed: 0.2,
        }),
      );
      localStorage.setItem(
        "list",
        JSON.stringify([
          {
            id: "ridge",
            title: "Hidden.jpg",
            src: "/api/v1/ridge",
            source: "drive",
          },
          { id: "flat", title: "Flat", src: "/api/v1/flat", source: "drive" },
          {
            id: "mask",
            title: "Cutout",
            src: "/api/v1/flat",
            mask: "/api/v1/mask",
            source: "direct",
          },
        ]),
      );
    },
    { defaults },
  );
  await page.goto("/tv/");
  const scene = page.locator("#display");
  await expect(scene).toHaveAttribute("data-depth", "auto");
  await expect(scene.locator(".clockPlane")).toHaveCSS("clip-path", /^polygon/);
  await expect(scene.locator("strong")).toHaveText("09:41");
  await expect(scene.locator(".shot[src]")).toHaveCSS("animation-name", "none");
  await expect(scene).not.toContainText("Hidden.jpg");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "test-results/Depth-preview.jpg",
    quality: 94,
  });
  await page.keyboard.press("ArrowRight");
  await expect(scene).toHaveAttribute("data-depth", "flat");
  await expect(scene.locator(".clockPlane")).toHaveCSS("clip-path", "none");
  await expect(scene.locator(".shot[src]")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(scene).toHaveAttribute("data-depth", "cutout");
  await expect(scene.locator(".foreground")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.getByRole("button", { name: "Theme" }).click();
  await expect(scene).toHaveAttribute("data-theme", "Lock Screen");
  await expect(scene).not.toHaveAttribute("data-depth", /.+/);
});

test("Full photo fits every aspect ratio in 16:9 with sharp corners and only the unused area blurred", async ({
  page,
}) => {
  const { default: sharp } = await import("sharp");
  const sizes = [
    [450, 800],
    [800, 600],
    [800, 450],
    [1000, 300],
    [600, 600],
  ];
  const photos = sizes.map((_, i) => ({
    id: "test" + i,
    src: "/api/v1/image/" + i,
    source: "drive",
    title: "photo",
  }));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route("**/api/v1/**", async (route) => {
    const index = Number(route.request().url().split("/").pop());
    if (!Number.isInteger(index)) return route.fulfill({ status: 304 });
    const [w, h] = sizes[index];
    const buffer = await sharp(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '"><rect width="100%" height="100%" fill="#078b97"/><rect width="100%" height="100%" fill="none" stroke="#ff4050" stroke-width="36"/></svg>',
      ),
    )
      .png()
      .toBuffer();
    return route.fulfill({ contentType: "image/png", body: buffer });
  });
  await page.addInitScript(
    ({ defaults, photos }) => {
      localStorage.setItem("token", JSON.stringify("mock"));
      localStorage.setItem("list", JSON.stringify(photos));
      localStorage.setItem(
        "config",
        JSON.stringify({
          ...defaults,
          theme: "Pure Photo",
          fit: "Full photo",
          transition: "Zoom",
          speed: 0,
          duration: 3600,
          x: 0,
          y: 100,
          blur: 2,
        }),
      );
    },
    { defaults, photos },
  );
  await page.goto("/tv/");
  const scene = page.locator("#display");
  for (let i = 0; i < sizes.length; i++) {
    const [w, h] = sizes[i];
    await expect(scene).toHaveAttribute("data-photo", "test" + i);
    // Compare pixels after the entry fade has reached full brightness.
    await expect(scene).toHaveCSS("opacity", "1");
    const img = scene.locator(".shot[src]");
    await expect(img).toHaveCount(1);
    await expect(img).toHaveCSS("object-fit", "contain");
    await expect(img).toHaveCSS("object-position", "50% 50%");
    await expect(img).toHaveCSS("filter", "blur(0px)");
    await expect(img).toHaveCSS("animation-name", "none");
    const side = scene.locator("canvas");
    await expect(side).toHaveCount(i === 2 ? 0 : 1);
    if (i !== 2) await expect(side).toHaveCSS("filter", /blur/);
    const { data, info } = await sharp(await scene.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const scale = Math.min(info.width / w, info.height / h);
    const dx = Math.round((info.width - w * scale) / 2) + 4,
      dy = Math.round((info.height - h * scale) / 2) + 4;
    for (const x of [dx, info.width - 1 - dx])
      for (const y of [dy, info.height - 1 - dy]) {
        expect(data[(info.width * y + x) * 3]).toBeGreaterThan(240);
      }
    if (i !== 2) expect(data[1]).toBeGreaterThan(30);
    if (i + 1 < sizes.length) await page.keyboard.press("ArrowRight");
  }
});

test("active offline slideshow keeps screen awake and restores protection on pause, hide, Night Clock and exit", async ({
  page,
}) => {
  await page.route("**/api/v1/**", (r) => r.fulfill({ status: 503 }));
  await mockPhotos(page);
  await page.addInitScript(
    ({ defaults, demo }) => {
      localStorage.setItem("token", JSON.stringify("simulated"));
      localStorage.setItem(
        "config",
        JSON.stringify({
          ...defaults,
          saver: true,
          theme: "Smart Display",
          duration: 3600,
          transition: "Instant",
        }),
      );
      localStorage.setItem("list", JSON.stringify(demo));
      Object.assign(window, {
        webapis: {
          appcommon: {
            AppCommonScreenSaverState: {
              SCREEN_SAVER_ON: 1,
              SCREEN_SAVER_OFF: 0,
            },
            setScreenSaver: (mode: number, ok: () => void) => {
              document.documentElement.dataset.protection = String(mode);
              ok();
            },
          },
        },
      });
    },
    { defaults, demo },
  );
  await page.goto("/tv/");
  const html = page.locator("html");
  const state = (n: number) =>
    expect(html).toHaveAttribute("data-protection", String(n), {
      timeout: 3500,
    });
  await state(0);
  await page.keyboard.press("Enter");
  await state(1);
  await page.keyboard.press("Enter");
  await state(0);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await state(1);
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await state(0);
  await page.keyboard.press("ArrowDown");
  await page.getByRole("button", { name: "Theme" }).click();
  await expect(page.locator("#display")).toHaveAttribute(
    "data-theme",
    "Night Clock",
  );
  await state(1);
  await page.keyboard.press("ArrowDown");
  await page.getByRole("button", { name: "Theme" }).click();
  await state(0);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await state(1);
});

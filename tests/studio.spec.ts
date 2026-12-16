import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { defaults } from "../packages/core/model";
import { seedUploads } from "./photos";
const key = () =>
  readFileSync("apps/cloud/.dev.vars", "utf8").match(/^ADMIN_KEY=(\w+)/m)![1];
test("Google is the first option even without an owner and the key stays optional", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: 'window.google={accounts:{id:{initialize(){},renderButton(parent){parent.textContent="Sign in with Google"}}}}',
    }),
  );
  await page.route("**/api/v1/google/challenge", (route) =>
    route.fulfill({ json: { nonce: "test", clientId: "test" } }),
  );
  for (const linked of [false, true]) {
    await page.route("**/api/v1/google/status", (route) =>
      route.fulfill({ json: { enabled: true, linked } }),
    );
    await page.goto("/");
    await expect(page.getByText("Sign in with Google")).toBeVisible();
    await expect(page.getByPlaceholder("Access key")).toHaveCount(0);
    await page.getByRole("button", { name: "Use access key" }).click();
    await expect(page.getByPlaceholder("Access key")).toBeVisible();
  }
});
test("family pairing screen waits for a code, opens controls and handles removal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let connected = false,
    photoReads = 0,
    removed: string[] = [],
    synced = false,
    uploaded = false;
  await page.route("**/api/v1/**", async (r) => {
    const path = new URL(r.request().url()).pathname.slice(8);
    if (path === "devices")
      return r.fulfill({
        json: {
          controller: "member@example.org",
          devices: connected
            ? [
                {
                  name: "Living Room",
                  id: "family",
                  version: 1,
                  config: defaults,
                  seen: Date.now(),
                  report: { visible: true },
                },
              ]
            : [],
        },
      });
    if (path === "join") {
      connected = r.request().postDataJSON().code === "12345678";
      return r.fulfill(
        connected
          ? { json: { id: "family" } }
          : { status: 400, json: { error: "Invalid code" } },
      );
    }
    if (path === "library/remove") {
      removed = r.request().postDataJSON().ids;
      synced = uploaded = false;
      return r.fulfill({ json: { ok: true, removed: removed.length } });
    }
    if (path === "library") {
      photoReads++;
      return r.fulfill({
        json: {
          photos: [
            ...(synced
              ? [
                  {
                    src: "/192.png",
                    id: "drive1",
                    source: "drive-test",
                    title: "Drive image",
                  },
                ]
              : []),
            ...(uploaded
              ? [
                  {
                    src: "/512.png",
                    id: "direct1",
                    source: "direct",
                    title: "Phone image",
                  },
                ]
              : []),
          ],
          after: "",
        },
      });
    }
    if (path === "providers/drive-test" && r.request().method() === "POST") {
      synced = true;
      return r.fulfill({ json: { count: 1 } });
    }
    if (path === "upload" && r.request().method() === "POST") {
      uploaded = true;
      return r.fulfill({ json: { id: "direct1" } });
    }
    if (path === "collections") return r.fulfill({ json: [] });
    if (path === "providers")
      return r.fulfill({
        json: {
          sources: [
            { kind: "drive", name: "Google Drive", id: "drive-test" },
            { kind: "direct", name: "Uploads", id: "direct" },
          ],
          r2: false,
        },
      });
    return r.fulfill({ status: 403, json: { error: "Denied" } });
  });
  await page.goto("/#join=12345678");
  const code = page.getByLabel("TV code");
  await expect(code).toHaveValue("12345678");
  expect(photoReads).toBe(0);
  await expect(page.locator("nav")).toHaveCount(0);
  await code.fill("99999999");
  await page.getByText("Connect TV", { exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid code");
  await code.fill("12345678");
  await page.getByText("Connect TV", { exact: true }).click();
  await expect(page.locator(".target")).toContainText("Living Room");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("navigation").getByText("Photos").click();
  await expect(page.locator(".library img")).toHaveCount(0);
  await expect(page.getByLabel("Filter album")).not.toContainText("Landscapes");
  await expect(page.getByTitle("Library options")).toHaveCount(0);
  const add = page.getByRole("button", { name: "Add photos", exact: true });
  const sync = page.getByRole("button", { name: "Sync Drive", exact: true });
  await expect(add).toBeVisible();
  await expect(sync).toBeEnabled();
  await page.screenshot({ path: "test-results/family-photos.png" });
  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await sync.click();
  await expect(page.getByRole("status")).toContainText("Drive synced");
  await expect(page.getByAltText("Drive image")).toBeVisible();
  const files = page.waitForEvent("filechooser");
  await add.click();
  await (await files).setFiles("media/2.jpg");
  await expect(page.getByAltText("Phone image")).toBeVisible();
  await page.getByAltText("Phone image").click();
  await page.getByRole("button", { name: "Remove photo", exact: true }).click();
  await expect(page.getByText(/permanently deleted/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(removed).toEqual([]);
  await page.getByLabel("Filter album").selectOption("");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByAltText("Phone image").click();
  await page.getByAltText("Drive image").click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Originals stay in Drive",
  );
  await page.screenshot({ path: "test-results/confirm-removal.png" });
  await page.getByTitle("Close", { exact: true }).click();
  expect(removed).toEqual([]);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Remove 2 photos" }).click();
  await expect(page.getByAltText("Drive image")).toHaveCount(0);
  await expect(page.getByAltText("Phone image")).toHaveCount(0);
  expect(removed.sort()).toEqual(["direct1", "drive1"]);
  await page.getByRole("navigation").getByText("Settings").click();
  await expect(page.getByText("Family access")).toHaveCount(0);
  await expect(page.getByText("Revoke")).toHaveCount(0);
  connected = false;
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(code).toHaveValue("");
  await expect(page.locator("nav")).toHaveCount(0);
});
test("Studio and TV", async ({ page, browser }) => {
  test.setTimeout(190000);
  page.setDefaultTimeout(22000);
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.route("**/api/v1/google/status", (r) =>
    r.fulfill({ json: { enabled: false, linked: false } }),
  );
  await page.goto("/");
  await page.getByPlaceholder("Access key").fill(key());
  await expect(page.getByPlaceholder("Pairing code")).toHaveCount(0);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByText("Sign in", { exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Pair your TV" }),
  ).toBeVisible();
  const cleanup = await seedUploads(page.request, new URL(page.url()).origin);
  const tv = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await tv.goto(new URL("/tv/", page.url()).href);
  const scene = tv.locator("#display");
  await expect(tv.locator("b").first()).toHaveText(/\d{8}/);
  await page
    .getByPlaceholder("Pairing code")
    .fill(await tv.locator("b").first().innerText());
  await page.getByText("Approve pairing").click();
  await expect(tv.locator("#overlay")).toBeHidden();
  await expect(scene).toHaveAttribute("data-photo", /^[a-f0-9]{64}$/);
  await expect(tv.locator(".time strong")).toHaveText(/\d+:\d+/);
  await expect(page.getByTitle("pause", { exact: true })).toBeEnabled();
  await tv.keyboard.press("ArrowDown");
  await expect(tv.getByRole("button", { name: "Add device" })).toBeFocused();
  await tv.keyboard.press("Enter");
  await expect(tv.locator("#overlay b")).toHaveText(/^\d{8}$/);
  await expect(tv.locator("#overlay canvas")).toBeVisible();
  await expect(tv.getByText(/Shares TV controls/)).toBeVisible();
  const cancelled = tv.waitForResponse(
    (r) =>
      r.url().endsWith("/share") &&
      r.request().postDataJSON().action === "cancel",
  );
  await tv.keyboard.press("Escape");
  expect((await cancelled).ok()).toBe(true);
  await expect(tv.locator("#overlay")).toBeHidden();
  const captures = process.env.CAPTURE_DOCS ? "docs" : "test-results";
  await page.screenshot({ path: captures + "/studio.png" });
  await tv.screenshot({ path: captures + "/tv.jpg", quality: 85 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: captures + "/mobile.png" });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("navigation").getByText("Photos").click();
  await expect(page.locator(".library img").first()).toBeVisible();
  await page.locator(".library img").evaluateAll(async (imgs) => {
    await Promise.all(
      imgs.slice(0, 7).map((img) => (img as HTMLImageElement).decode()),
    );
  });
  await page.screenshot({ path: captures + "/photos.png" });
  await expect(page.getByTitle("Library options")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sync Drive" })).toBeDisabled();
  const choose = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add photos", exact: true }).click();
  await (await choose).setFiles(["media/4.jpg", "media/6.jpg"]);
  await expect(page.getByRole("status")).toContainText("Upload complete");
  await expect(page.getByLabel("Filter album")).toHaveValue("direct");
  await page.getByRole("navigation").getByText("Home").click();
  await page.getByLabel("Album", { exact: true }).selectOption("direct");
  await expect(scene).toHaveAttribute("data-photo", /^[0-9a-f]{64}$/);
  await page.getByRole("navigation").getByText("Themes").click();
  await expect(page.locator(".themes .scene").first()).toBeVisible();
  await page.screenshot({ path: captures + "/themes.png" });
  for (const name of [
    "Pure Photo",
    "Quiet Dial",
    "Corner Date",
    "Depth Clock",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".sticky .scene")).toHaveAttribute(
      "data-theme",
      name,
    );
    await expect(page.locator(".sticky .widgets")).toBeHidden();
    await expect(page.locator(".sticky .veil")).toBeHidden();
  }
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Customize", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("Ambient");
  await page.getByRole("button", { name: "Clock", exact: true }).click();
  await page.getByRole("slider", { name: /Clock size/ }).fill("10");
  await page.getByText("Apply", { exact: true }).click();
  await expect(scene).toHaveAttribute("data-theme", "Ambient");
  await expect(tv.locator(".time")).toHaveAttribute("style", /4.7cqw/);
  await page.getByRole("navigation").getByText("Home").click();
  for (const action of ["pause", "resume", "next"]) {
    const old = await scene.getAttribute("data-photo");
    await page.getByTitle(action, { exact: true }).click();
    if (action === "next")
      await expect(scene).not.toHaveAttribute("data-photo", old!);
    else
      await expect(scene).toHaveAttribute(
        "data-paused",
        String(action === "pause"),
      );
  }
  await tv.context().setOffline(true);
  await tv.reload({ waitUntil: "domcontentloaded" });
  await expect(scene).toHaveAttribute("data-photo", /./);
  await tv.context().setOffline(false);
  await tv.reload({ waitUntil: "domcontentloaded" });
  await expect(scene).toHaveAttribute("data-theme", "Ambient");
  await page.getByRole("navigation").getByText("Settings").click();
  await page.screenshot({ path: captures + "/settings.png" });
  await page.locator(".devices details").last().locator("summary").click();
  page.on("dialog", (d) => d.accept());
  await page.getByText("Revoke", { exact: true }).last().click();
  await expect(tv.locator("#overlay b")).toHaveText(/\d{8}/);
  await tv.close();
  await cleanup();
});

test("two Studio sessions share a TV while edits and sign-out remain independent", async ({
  browser,
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  const login = async (width: number, path = "") => {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.route("**/api/v1/google/status", (r) =>
      r.fulfill({ json: { enabled: false, linked: false } }),
    );
    await page.goto(origin + path);
    await page.getByPlaceholder("Access key").fill(key());
    await expect(page.getByPlaceholder("Pairing code")).toHaveCount(0);
    if (path)
      await expect(page.getByText("Sign in to pair your TV")).toBeVisible();
    await page.getByText("Sign in", { exact: true }).click();
    await expect(page.locator("nav")).toBeVisible();
    return page;
  };
  const { code, secret } = await (
    await request.post("/api/v1/pair", { headers: { origin }, data: {} })
  ).json();
  const one = await login(360, "/?pair=" + code);
  await expect(one.getByPlaceholder("Pairing code")).toHaveValue(code);
  await expect(one).toHaveURL(origin + "/?pair=" + code);
  await one.getByLabel("Device name").fill("Other room");
  await one.getByText("Approve pairing").click();
  await expect(one.locator(".target")).toContainText("Other room");
  await expect(one).toHaveURL(origin + "/");
  const cookie = (await one.context().cookies()).find(
    (c) => c.name === "ambient",
  )!;
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.expires - Date.now() / 1000).toBeGreaterThan(399 * 86400);
  await one.reload();
  await expect(one.locator(".target")).toContainText("Other room");
  await expect(one.getByRole("dialog")).toHaveCount(0);
  const headers = { Authorization: "Bearer " + secret };
  const id = await one.getByLabel("Display", { exact: true }).inputValue();
  await request.post("/api/v1/report", {
    headers,
    data: { ack: 0, report: { visible: true, paused: false, photo: "demo0" } },
  });
  const two = await login(320);
  await expect(two.getByRole("dialog")).toHaveCount(0);
  const picker = two.getByLabel("Display", { exact: true });
  if (await picker.isEnabled()) await picker.selectOption(id);
  await expect(two.locator(".target")).toContainText("Other room");
  await two.getByTitle("next", { exact: true }).click();
  await expect(two.getByRole("status")).toContainText("Sent to");
  const sync = await (await request.get("/api/v1/sync", { headers })).json();
  expect(sync.commands[0].action).toBe("next");
  await two.getByRole("navigation").getByText("Themes").click();
  await two.getByRole("button", { name: "Pure Photo", exact: true }).click();
  const night = one.getByLabel("Night clock", { exact: true });
  await night.click();
  await expect(night).toBeChecked();
  await expect(one.getByRole("status")).toContainText("Saved");
  await expect(two.getByText("Load latest")).toBeVisible();
  await expect(two.getByText("Apply", { exact: true })).toBeDisabled();
  await two.getByText("Load latest").click();
  await expect(two.locator(".editBar")).toContainText("Night Clock");
  for (const name of ["Photos", "Themes", "Settings", "Home"]) {
    await two.getByRole("navigation").getByText(name).click();
    expect(
      await two.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(320);
  }
  await two.getByRole("navigation").getByText("Settings").click();
  await two.getByRole("main").getByText("Sign out", { exact: true }).click();
  await expect(two.getByPlaceholder("Access key")).toBeVisible();
  expect((await one.request.get(origin + "/api/v1/devices")).ok()).toBeTruthy();
  expect(
    (
      await one.request.delete(origin + "/api/v1/devices/" + id, {
        headers: { origin },
      })
    ).ok(),
  ).toBeTruthy();
  await one.close();
  await two.close();
});

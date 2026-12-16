import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { defaults } from "../packages/core/model";
import { seedUploads } from "./photos";

test("phone follows actual shuffled TV frames, remote keys and pause", async ({
  page,
  browser,
  baseURL,
}) => {
  const origin = baseURL!;
  const headers = { origin };
  const key = readFileSync("apps/cloud/.dev.vars", "utf8").match(
    /^ADMIN_KEY=(\w+)/m,
  )![1];
  const auth = await page.request.post("/api/v1/login", {
    headers,
    data: { key },
  });
  expect(auth.ok()).toBe(true);
  const cleanup = await seedUploads(page.request, origin);
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tv.goto(origin + "/tv/");
  const code = await tv.locator("#overlay b").innerText();
  const name = "Preview test";
  const { id } = await (
    await page.request.post("/api/v1/approve", {
      headers,
      data: { code, name },
    })
  ).json();
  expect(id).toBeTruthy();
  try {
    const saved = await page.request.post("/api/v1/devices/" + id, {
      headers,
      data: {
        name,
        config: {
          ...defaults,
          order: "Shuffle",
          duration: 5,
          speed: 1.5,
          poll: 12,
        },
      },
    });
    expect(saved.ok()).toBe(true);
    await expect(tv.locator("#overlay")).toBeHidden();
    const display = tv.locator("#display");
    await expect(display).toHaveAttribute("data-photo", /^[a-f0-9]{64}$/);
    await page.addInitScript((id) => {
      localStorage.displayId = id;
    }, id);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const home = page.locator(".heroImage .scene");
    const current = async () => (await display.getAttribute("data-photo"))!;
    await expect(home).toHaveAttribute("data-photo", await current(), {
      timeout: 5000,
    });
    const times: number[] = [];
    async function checkNext(action?: string, expanded = false) {
      const old = await current();
      if (action) await tv.keyboard.press(action);
      await expect
        .poll(current, { timeout: 10000, intervals: [50] })
        .not.toBe(old);
      const start = Date.now(),
        id = await current();
      await expect(home).toHaveAttribute("data-photo", id, { timeout: 3500 });
      if (expanded)
        await expect(page.locator("dialog .scene")).toHaveAttribute(
          "data-photo",
          id,
          { timeout: 2500 },
        );
      times.push(Date.now() - start);
      expect(await current()).toBe(id);
      await expect(display).not.toHaveClass(/changing/);
    }
    await checkNext();
    await page.getByTitle("Expand preview").click();
    await checkNext("ArrowRight", true);
    await page.getByTitle("Close", { exact: true }).click();
    await tv.keyboard.press("Enter");
    await expect(page.getByTitle("resume", { exact: true })).toBeEnabled({
      timeout: 3500,
    });
    await checkNext("ArrowLeft");
    await tv.keyboard.press("Enter");
    await expect(page.getByTitle("pause", { exact: true })).toBeEnabled({
      timeout: 3500,
    });
    await page.getByRole("navigation").getByText("Themes").click();
    await expect(page.locator(".sticky .scene")).toHaveAttribute(
      "data-photo",
      await current(),
    );
    const before = await current();
    await tv.keyboard.press("ArrowRight");
    await expect.poll(current).not.toBe(before);
    await expect(page.locator(".sticky .scene")).toHaveAttribute(
      "data-photo",
      await current(),
      { timeout: 3500 },
    );
    console.log("Local preview lag in ms (automatic, next, previous)", times);
  } finally {
    await tv.close();
    await page.request.delete("/api/v1/devices/" + id, { headers });
    await cleanup();
  }
});

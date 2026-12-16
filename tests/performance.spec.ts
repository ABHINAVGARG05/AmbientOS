import { test, expect } from "@playwright/test";
import { defaults, choices } from "../packages/core/model";
import { demo, mockPhotos } from "./photos";
test("transition modes, retained layers, heap and listener counts after repeated changes", async ({
  browser,
}) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send("Performance.enable");
  const metrics = async () => {
    await session.send("HeapProfiler.collectGarbage");
    const { metrics } = await session.send("Performance.getMetrics");
    return Object.fromEntries(
      metrics
        .filter((m) =>
          ["JSHeapUsedSize", "JSEventListeners", "Nodes"].includes(m.name),
        )
        .map((m) => [m.name, m.value]),
    );
  };
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 304 }));
  await mockPhotos(page);
  await page.addInitScript(
    ({ defaults, demo }) => {
      const transition = decodeURIComponent(location.hash.slice(1));
      localStorage.setItem("token", JSON.stringify("mock-display"));
      localStorage.setItem(
        "config",
        JSON.stringify({ ...defaults, transition, speed: 0.1, duration: 3600 }),
      );
      localStorage.setItem("list", JSON.stringify(demo));
      localStorage.removeItem("current");
    },
    { defaults, demo },
  );
  async function advance(i: number) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#display")).toHaveAttribute(
      "data-photo",
      "demo" + (i % demo.length),
      { timeout: 3000 },
    );
    await expect(page.locator("img[src]")).toHaveCount(1);
  }
  for (const transition of choices.transition!) {
    await page.goto(
      "/tv/?mode=" +
        encodeURIComponent(transition) +
        "#" +
        encodeURIComponent(transition),
    );
    await expect(page.locator("#display")).toHaveAttribute(
      "data-photo",
      "demo0",
    );
    await advance(1);
  }
  const before = await metrics();
  for (let i = 2; i <= 61; i++) await advance(i);
  const after = await metrics();
  console.log("Chrome before and after 60 advances", before, after);
  expect(after.JSEventListeners).toBeLessThanOrEqual(
    before.JSEventListeners + 3,
  );
  expect(after.JSHeapUsedSize).toBeLessThan(before.JSHeapUsedSize + 5000000);
  await expect(page.locator("img")).toHaveCount(2);
  await context.close();
});
test("bad image retains the old frame, then skips the failed image", async ({
  browser,
}) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  const reported: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    if (route.request().url().endsWith("/report")) {
      reported.push(route.request().postDataJSON().report.photo);
      return route.fulfill({ json: { ok: true } });
    }
    if (route.request().url().includes("/library?"))
      return route.fulfill({ json: { photos: demo, after: "" } });
    return route.fulfill({ status: 304 });
  });
  await mockPhotos(page);
  await page.route("**/fixture/2.jpg", (route) =>
    route.fulfill({ status: 200, contentType: "image/jpeg", body: "broken" }),
  );
  await page.addInitScript(
    ({ defaults, demo }) => {
      localStorage.setItem("token", JSON.stringify("mock-display"));
      localStorage.setItem(
        "config",
        JSON.stringify({ ...defaults, transition: "Instant" }),
      );
      localStorage.setItem("list", JSON.stringify(demo));
    },
    { defaults, demo },
  );
  await page.goto("/tv/");
  const scene = page.locator("#display");
  await expect(scene).toHaveAttribute("data-photo", "demo0");
  await expect.poll(() => reported.at(-1)).toBe("demo0");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(500);
  await expect(scene).toHaveAttribute("data-photo", "demo0");
  await expect(scene).toHaveAttribute("data-photo", "demo2", { timeout: 8000 });
  await expect.poll(() => reported.at(-1)).toBe("demo2");
  expect(reported).not.toContain("demo1");
  await context.close();
});

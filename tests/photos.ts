import type { APIRequestContext, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import type { Photo } from "../packages/core/model";

// Renderer fixtures stay outside both shipped applications.
export const demo: Photo[] = Array.from({ length: 7 }, (_, i) => ({
  id: "demo" + i,
  title: "Fixture " + (i + 1),
  source: "fixture",
  src: "/api/v1/image/fixture/" + (i + 1) + ".jpg",
}));
export async function mockPhotos(page: Page) {
  await page.route("**/api/v1/image/fixture/*.jpg", (route) => {
    const file = route
      .request()
      .url()
      .match(/\/([1-7]\.jpg)$/)?.[1];
    if (!file) return route.abort();
    return route.fulfill({ path: "media/" + file, contentType: "image/jpeg" });
  });
  await page.addInitScript(
    (photos) => localStorage.setItem("list", JSON.stringify(photos)),
    demo,
  );
}
export async function seedUploads(request: APIRequestContext, origin: string) {
  if (new URL(origin).hostname !== "127.0.0.1")
    throw Error("Local fixtures only");
  const ids: string[] = [];
  for (const n of [1, 2, 3]) {
    const response = await request.post(origin + "/api/v1/upload", {
      headers: { origin },
      multipart: {
        photo: {
          name: "Fixture " + n,
          mimeType: "image/jpeg",
          buffer: readFileSync("media/" + n + ".jpg"),
        },
        thumb: {
          name: "thumb.jpg",
          mimeType: "image/jpeg",
          buffer: await sharp("media/" + n + ".jpg")
            .resize(320)
            .jpeg()
            .toBuffer(),
        },
      },
    });
    if (!response.ok())
      throw Error("Fixture upload failed " + response.status());
    const { id, duplicate } = await response.json();
    if (!duplicate) ids.push(id);
  }
  return async () => {
    if (ids.length)
      await request.post(origin + "/api/v1/library/remove", {
        headers: { origin },
        data: { ids },
      });
  };
}

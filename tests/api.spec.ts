import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
test("D1 permissions, one-time approval, ETags, command acknowledgement and revocation", async ({
  request,
  baseURL,
}) => {
  const base = "/api/v1/",
    origin = baseURL!;
  const post = (s: string, data: unknown, headers = {}) =>
    request.post(base + s, { data, headers: { Origin: origin, ...headers } });
  expect((await request.get(base + "devices")).status()).toBe(401);
  const key = readFileSync("apps/cloud/.dev.vars", "utf8").match(
    /^ADMIN_KEY=(\w+)/m,
  )![1];
  const { code, secret } = await (await post("pair", {})).json();
  expect((await post("approve", { name: "Test", code })).status()).toBe(401);
  expect((await post("login", { key })).ok()).toBeTruthy();
  const headers = { Authorization: "Bearer " + secret };
  expect((await request.get(base + "sync", { headers })).status()).toBe(202);
  const { id } = await (await post("approve", { name: "Test", code })).json();
  expect((await post("approve", { name: "Again", code })).status()).toBe(400);
  expect((await request.get(base + "devices", { headers })).status()).toBe(403);
  expect(
    (
      await post(
        "devices/" + id + "/commands",
        { action: "next" },
        { Origin: "https://other.example" },
      )
    ).status(),
  ).toBe(403);
  const cross = { ...headers, Origin: "null" };
  const asset = readFileSync("apps/studio/public/192.png");
  const uploaded = await request.post(base + "upload", {
    headers: { Origin: origin },
    multipart: {
      photo: { name: "sample", mimeType: "image/png", buffer: asset },
      thumb: { name: "thumb", mimeType: "image/png", buffer: asset },
    },
  });
  const imageId = (await uploaded.json()).id;
  expect(imageId).toBeTruthy();
  const attached = await request.post(base + "foreground/" + imageId, {
    headers: { Origin: origin },
    multipart: {
      mask: { name: "mask.png", mimeType: "image/png", buffer: asset },
    },
  });
  expect(attached.ok()).toBeTruthy();
  const { photos } = await (
    await request.get(base + "library", { headers: cross })
  ).json();
  const photo = photos.find((item: { id: string }) => item.id === imageId);
  expect(photos.some((p: { source: string }) => p.source === "demo")).toBe(
    false,
  );
  expect(photo.mask).toContain("mask=");
  for (const url of [photo.src, photo.mask]) {
    const media = await request.get(url, { headers: cross });
    expect(media.headers()["access-control-allow-origin"]).toBe("null");
    expect(await media.body()).toEqual(asset);
  }
  await request.delete(base + "photos/" + imageId, {
    headers: { Origin: origin },
  });
  const r = await request.get(base + "sync", { headers });
  const cached = { ...headers, "If-None-Match": r.headers().etag };
  expect((await request.get(base + "sync", { headers: cached })).status()).toBe(
    304,
  );
  await post("devices/" + id + "/commands", { action: "next" });
  const { commands } = await (
    await request.get(base + "sync", { headers: cached })
  ).json();
  expect(commands[0].action).toBe("next");
  await post("report", { ack: commands[0].id, report: {} }, headers);
  expect((await request.get(base + "sync", { headers: cached })).status()).toBe(
    304,
  );
  await request.delete(base + "devices/" + id, { headers: { Origin: origin } });
  expect((await request.get(base + "sync", { headers })).status()).toBe(401);
  await post("logout", {});
  expect((await request.get(base + "image/any")).status()).toBe(401);
});

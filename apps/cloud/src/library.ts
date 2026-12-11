import { Hono } from "hono";
import { z } from "zod";
import { fail, hash, limit, type Bindings, type Env } from "./index";
import { config } from "./config";
import { inspect } from "./image";
import {
  providers,
  ProviderError,
  options,
  provider,
  sync,
  bytes,
  type SourceRow,
} from "./providers";
export const library = new Hono<Env>();
const name = z.string().trim().min(1).max(100);
const itemId = z.string().max(200);
const bump = (db: D1Database) =>
  db.prepare("UPDATE devices SET version=version+1");
library.get("/library", async (c) => {
  const after = itemId.parse(c.req.query("after") || ""),
    db = c.env.DB;
  const album = c.req.query("album") || "";
  const collection = after
    ? null
    : await db
        .prepare("SELECT data FROM collections WHERE id=? AND kind='album'")
        .bind(album)
        .first<string>("data");
  const { results } = await db
    .prepare(
      "SELECT id,source,data,version FROM photos LEFT JOIN foregrounds ON photo=id WHERE id>? ORDER BY id LIMIT 201",
    )
    .bind(after)
    .all<{
      id: string;
      source: string;
      data: string;
      version: string | null;
    }>();
  const photos = results.slice(0, 200).map(({ id, source, data, version }) => {
    const p = JSON.parse(data),
      src = "/api/v1/image/" + id + "?v=" + encodeURIComponent(p.updated || "");
    return {
      ...p,
      id,
      source,
      src,
      mask: version ? "/api/v1/image/" + id + "?mask=" + version : undefined,
      thumb: src + "&thumb=1",
    };
  });
  return c.json({
    photos,
    after: results.length > 200 ? results[199].id : "",
    ids: collection ? JSON.parse(collection) : undefined,
  });
});
library.post("/foreground/:id", async (c) => {
  await limit(c, "mask", 15);
  const id = c.req.param("id"),
    db = c.env.DB;
  const file = (await c.req.formData()).get("mask");
  if (!(file instanceof File) || file.size > 950000)
    fail(400, "Use a transparent PNG under 950 KB");
  const content = await file.arrayBuffer();
  if (inspect(new Uint8Array(content))?.type !== "image/png")
    fail(400, "Use a PNG foreground");
  const [row] = await db.batch([
    db
      .prepare(
        "INSERT OR REPLACE INTO foregrounds SELECT id,?,? FROM photos WHERE id=? AND source='direct'",
      )
      .bind(crypto.randomUUID(), content, id),
    bump(db),
  ]);
  if (!row.meta.changes) fail(400, "Only direct uploads support depth");
  return c.json({ ok: true });
});
library.delete("/foreground/:id", async (c) => {
  const db = c.env.DB;
  await db.batch([
    db.prepare("DELETE FROM foregrounds WHERE photo=?").bind(c.req.param("id")),
    bump(db),
  ]);
  return c.json({ ok: true });
});
library.get("/image/:id", async (c) => {
  const id = c.req.param("id"),
    small = c.req.query("thumb") === "1";
  const row = await c.env.DB.prepare(
    "SELECT source,remote FROM photos WHERE id=?",
  )
    .bind(id)
    .first<{ source: string; remote: string }>();
  if (!row) fail(404, "Photo removed");
  let data: Uint8Array;
  if (c.req.query("mask")) {
    const blob = await c.env.DB.prepare(
      "SELECT content FROM foregrounds WHERE photo=? AND version=?",
    )
      .bind(id, c.req.query("mask"))
      .first<ArrayBuffer>("content");
    if (!blob) fail(404, "Foreground removed");
    data = new Uint8Array(blob);
  } else if (row.remote) {
    const s = await c.env.DB.prepare("SELECT * FROM sources WHERE id=?")
      .bind(row.source)
      .first<SourceRow>();
    if (!s) fail(404, "Source removed");
    const [url, thumb] = JSON.parse(row.remote);
    try {
      data = await bytes(
        await provider(c.env, s).image(small && thumb ? thumb : url),
      );
    } catch {
      await c.env.DB.prepare("UPDATE sources SET due=0 WHERE id=? AND synced<?")
        .bind(row.source, Date.now() - 300000)
        .run();
      fail(502, "Refresh source");
    }
  } else if (row.source === "r2" && !small) {
    await limit(c, "r2-reads", 30000, 86400000);
    const obj = await c.env.R2?.get(id);
    if (!obj) fail(404, "Object unavailable");
    data = new Uint8Array(await obj.arrayBuffer());
  } else {
    const blob = await c.env.DB.prepare(
      "SELECT " + (small ? "thumb" : "content") + " FROM photos WHERE id=?",
    )
      .bind(id)
      .first<ArrayBuffer>(small ? "thumb" : "content");
    if (!blob) fail(404, "Photo unavailable");
    data = new Uint8Array(blob);
  }
  const info = inspect(data);
  if (!info) fail(400, "Unsupported image");
  return c.body(data as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": info.type,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
library.get("/providers", async (c) => {
  if (c.get("controller")) {
    const { results } = await c.env.DB.prepare(
      "SELECT id,name,kind FROM sources",
    ).all();
    return c.json({ sources: results, r2: false });
  }
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM sources",
  ).all<SourceRow>();
  return c.json({
    capabilities: providers,
    r2: !!c.env.R2,
    sources: results.map((s) => ({ ...s, options: JSON.parse(s.options) })),
  });
});
library.post("/providers", async (c) => {
  await limit(c, "provider", 10);
  const b = z
    .object({ name, kind: z.enum(["custom", "drive"]), options })
    .parse(await c.req.json());
  const id = crypto.randomUUID(),
    db = c.env.DB;
  const source = {
    ...b,
    id,
    synced: 0,
    error: null,
    due: 0,
    options: JSON.stringify(b.options),
  };
  await db
    .prepare("INSERT INTO sources(id,name,kind,options,due) VALUES(?,?,?,?,?)")
    .bind(id, b.name, b.kind, source.options, Date.now() + 900000)
    .run();
  try {
    return c.json({ count: await sync(c.env, source) });
  } catch (error) {
    await db.prepare("DELETE FROM sources WHERE id=?").bind(id).run();
    if (error instanceof ProviderError) fail(502, error.message);
    fail(502, "Check provider URL, permissions, format and Worker secrets");
  }
});
library.post("/providers/:id", async (c) => {
  await limit(c, "provider", 10);
  const s = await c.env.DB.prepare("SELECT * FROM sources WHERE id=?")
    .bind(c.req.param("id"))
    .first<SourceRow>();
  if (!s) fail(404, "Source unavailable");
  if (c.get("controller") && s.kind !== "drive")
    fail(403, "Only connected Drive folders can be synced");
  try {
    return c.json({ count: await sync(c.env, s) });
  } catch (error) {
    await c.env.DB.prepare("UPDATE sources SET error='Sync failed' WHERE id=?")
      .bind(s.id)
      .run();
    if (error instanceof ProviderError) fail(502, error.message);
    fail(502, "Sync failed. Previous photos retained.");
  }
});
library.delete("/providers/:id", async (c) => {
  const db = c.env.DB;
  await db.batch([
    db.prepare("DELETE FROM sources WHERE id=?").bind(c.req.param("id")),
    bump(db),
  ]);
  return c.json({ ok: true });
});
library.post("/upload", async (c) => {
  await limit(c, "upload", 60);
  const form = await c.req.formData(),
    file = form.get("photo"),
    thumb = form.get("thumb");
  if (
    !(file instanceof File) ||
    !(thumb instanceof File) ||
    thumb.size > 120000
  )
    fail(400, "Select an image");
  const r2 = form.get("destination") === "r2",
    source = r2 ? "r2" : "direct";
  if (r2 && c.get("controller")) fail(403, "Owner access required");
  if (file.size > (r2 ? 5000000 : 1400000)) fail(400, "Reduce photo quality");
  const data = await file.arrayBuffer(),
    small = await thumb.arrayBuffer(),
    info = inspect(new Uint8Array(data));
  if (!info || !inspect(new Uint8Array(small))) fail(400, "Unsupported image");
  const db = c.env.DB,
    id = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
  if (await db.prepare("SELECT 1 FROM photos WHERE id=?").bind(id).first())
    return c.json({ id, duplicate: true });
  const usage = await db
    .prepare("SELECT count(*) AS n FROM photos WHERE source=?")
    .bind(source)
    .first<number>("n");
  if ((usage || 0) >= (r2 ? 800 : 150)) fail(409, "Upload limit reached");
  if (r2) {
    if (!c.env.R2) fail(400, "Storage disabled");
    await limit(c, "r2-write", 200, 86400000);
    await c.env.R2.put(id, data);
  }
  await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO sources(id,name,kind,options) VALUES(?,?,?,'{}')",
      )
      .bind(source, r2 ? "R2" : "Uploads", source),
    db
      .prepare(
        "INSERT INTO photos(id,source,data,thumb,content) VALUES(?,?,?,?,?)",
      )
      .bind(
        id,
        source,
        JSON.stringify({
          ...info,
          title: file.name.slice(0, 100),
          updated: new Date().toISOString(),
        }),
        small,
        r2 ? null : data,
      ),
    bump(db),
  ]);
  return c.json({ id });
});
library.post("/photos/:id", async (c) => {
  const meta = z
    .object({
      title: name.optional(),
      favorite: z.boolean().optional(),
      weight: z.number().min(1).max(100).optional(),
    })
    .parse(await c.req.json());
  const db = c.env.DB;
  await db.batch([
    db
      .prepare("UPDATE photos SET data=json_patch(data,?) WHERE id=?")
      .bind(JSON.stringify(meta), c.req.param("id")),
    bump(db),
  ]);
  return c.json({ ok: true });
});
async function removePhotos(env: Bindings, ids: string[], uploadsOnly = false) {
  const db = env.DB,
    selected = JSON.stringify(ids);
  const { results } = await db
    .prepare(
      "SELECT id,source FROM photos WHERE id IN (SELECT value FROM json_each(?))",
    )
    .bind(selected)
    .all<{ id: string; source: string }>();
  if (results.length !== ids.length)
    fail(409, "Selection changed. Refresh Photos and try again.");
  const remote = results.filter(
    (p) => p.source !== "direct" && p.source !== "r2",
  );
  if (uploadsOnly && remote.length) fail(403, "Read-only provider");
  const objects = results.filter((p) => p.source === "r2").map((p) => p.id);
  if (objects.length) {
    if (!env.R2) fail(409, "Reconnect R2 first");
    await env.R2.delete(objects);
  }
  const excluded = await Promise.all(
    remote.map(async (p) => [p.source, await hash(p.id)]),
  );
  const result = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO photo_exclusions(source,fingerprint)
       SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?)`,
      )
      .bind(JSON.stringify(excluded)),
    db
      .prepare(
        `UPDATE collections SET data=(
      SELECT json_group_array(value) FROM json_each(collections.data)
      WHERE value NOT IN (SELECT value FROM json_each(?)))
      WHERE kind='album' AND EXISTS (SELECT 1 FROM json_each(collections.data)
      WHERE value IN (SELECT value FROM json_each(?)))`,
      )
      .bind(selected, selected),
    db
      .prepare(
        "DELETE FROM photos WHERE id IN (SELECT value FROM json_each(?))",
      )
      .bind(selected),
    db
      .prepare(
        `UPDATE devices SET version=version+1,report=CASE
       WHEN json_extract(report,'$.photo') IN (SELECT value FROM json_each(?))
       THEN json_remove(report,'$.photo') ELSE report END`,
      )
      .bind(selected),
  ]);
  return { ok: true, removed: result[2].meta.changes };
}
library.post("/library/remove", async (c) => {
  await limit(c, "remove", 20);
  const { ids } = z
    .object({ ids: z.array(itemId.min(1)).min(1).max(100) })
    .strict()
    .parse(await c.req.json());
  return c.json(await removePhotos(c.env, [...new Set(ids)]));
});
library.delete("/photos/:id", async (c) =>
  c.json(await removePhotos(c.env, [c.req.param("id")], true)),
);
library.get("/collections", async (c) => {
  const { results } = await c.env.DB.prepare(
    c.get("controller")
      ? "SELECT * FROM collections WHERE kind='album'"
      : "SELECT * FROM collections",
  ).all<{
    data: string;
  }>();
  return c.json(results.map((r) => ({ ...r, data: JSON.parse(r.data) })));
});
library.post("/collections", async (c) => {
  const b = z
    .discriminatedUnion("kind", [
      z.object({
        name,
        id: itemId.optional(),
        kind: z.literal("album"),
        data: z.array(itemId).max(10000),
      }),
      z.object({
        name,
        id: itemId.optional(),
        kind: z.literal("preset"),
        data: config,
      }),
    ])
    .parse(await c.req.json());
  const db = c.env.DB,
    id = b.id || crypto.randomUUID();
  await db.batch([
    db
      .prepare("INSERT OR REPLACE INTO collections VALUES(?,?,?,?)")
      .bind(id, b.name, b.kind, JSON.stringify(b.data)),
    bump(db),
  ]);
  return c.json({ id });
});
library.delete("/collections/:id", async (c) => {
  const db = c.env.DB;
  await db.batch([
    db.prepare("DELETE FROM collections WHERE id=?").bind(c.req.param("id")),
    bump(db),
  ]);
  return c.json({ ok: true });
});

import { z } from "zod";
import { hash, type Bindings } from "./index";
import type { Photo } from "../../../packages/core/model";
export const providers = {
  drive: { list: true, upload: false, sync: true },
  custom: { list: true, upload: false, sync: true },
  direct: { list: true, upload: true, sync: false },
  r2: { list: true, upload: true, sync: false },
  googlePhotos: { list: false, upload: false, sync: false },
  icloud: { list: false, upload: false, sync: false },
};
const id = z.string().regex(/^[\w-]{1,160}$/);
export const options = z.object({
  folder: id.optional(),
  recursive: z.boolean().default(false),
  interval: z.number().int().min(15).max(10080).default(60),
  endpoint: z.string().max(1024).optional(),
  headers: id.optional(),
});
export type Options = z.infer<typeof options>;
export type SourceRow = {
  id: string;
  kind: "drive" | "custom";
  name: string;
  options: string;
  synced: number;
  due: number;
  error: string | null;
};
export type Entry = {
  meta: Omit<Photo, "id" | "src" | "source">;
  key: string;
  url: string;
  thumb?: string;
};
export interface Provider {
  list: (options: Options) => Promise<Entry[]>;
  image: (url: string) => Promise<Response>;
}
export function trusted(raw: string, allowed = "") {
  const u = new URL(raw);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.hash ||
    u.port ||
    !allowed
      .split(",")
      .map((s) => s.trim())
      .includes(u.origin) ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname) ||
    /\.(local|localhost|internal|test|invalid|lan)$/.test(u.hostname)
  )
    throw Error("Unapproved origin");
  return u;
}
async function get(url: string | URL, init: RequestInit = {}) {
  const r = await fetch(url, {
    ...init,
    // Workers at our compatibility date reject redirect: "error".
    // Do not follow redirects, including ones carrying provider credentials.
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  if (r.status >= 300 && r.status < 400)
    throw new ProviderError(
      "Provider redirected the request. Use a direct URL.",
    );
  if (!r.ok) {
    if (url === "https://oauth2.googleapis.com/token")
      throw new ProviderError(
        "Google rejected the service account. Check GOOGLE_SERVICE_ACCOUNT and the active key.",
      );
    if (new URL(url).hostname === "www.googleapis.com") {
      if (r.status === 403 || r.status === 404)
        throw new ProviderError(
          "Drive access failed. Verify the folder ID, Viewer sharing and Drive API access.",
        );
      throw new ProviderError(
        "Google Drive request failed (HTTP " + r.status + ").",
      );
    }
    throw new ProviderError(
      "Photo provider request failed (HTTP " + r.status + ").",
    );
  }
  return r;
}
// Only these fixed, sanitized messages may be shown in Studio.
export class ProviderError extends Error {}
export async function bytes(r: Response, limit = 8000000) {
  if (!r.body || Number(r.headers.get("Content-Length")) > limit)
    throw Error("Size limit");
  const reader = r.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw Error("Size limit");
    }
    chunks.push(value);
  }
  const arr = new Uint8Array(size);
  let offset = 0;
  for (const part of chunks) {
    arr.set(part, offset);
    offset += part.length;
  }
  return arr;
}
const photo = z.object({
  id,
  url: z.string().max(4096),
  thumbnail_url: z.string().max(4096).optional(),
  title: z.string().max(180).optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  artist: z.string().max(100).optional(),
  location: z.string().max(100).optional(),
  weight: z.number().min(1).max(100).optional(),
  updated_at: z.string().max(100).optional(),
});
const page = z.object({
  version: z.literal(1),
  photos: z.array(photo).max(1000),
  next_cursor: z.string().max(2048).nullish(),
});
export function custom(env: Bindings, o: Options): Provider {
  const valid = (s: string) => trusted(s, env.PROVIDER_ORIGINS);
  const endpoint = valid(o.endpoint || "");
  if (endpoint.search) throw Error("Use a header secret");
  const headers = new Headers();
  if (o.headers) {
    const profile = JSON.parse(env.PROVIDER_HEADERS || "{}")[o.headers];
    if (!profile || profile.origin !== endpoint.origin)
      throw Error("Missing header profile");
    for (const [key, value] of Object.entries(profile.headers)) {
      if (
        !/^(authorization|x-[a-z0-9-]+)$/i.test(key) ||
        /^x-(forwarded|real-ip)/i.test(key) ||
        typeof value !== "string"
      )
        throw Error("Invalid header");
      headers.set(key, value);
    }
  }
  return {
    async list() {
      const items: Entry[] = [];
      for (let i = 0; i < 30; i++) {
        const r = await get(endpoint, { headers });
        const data = page.parse(
          JSON.parse(new TextDecoder().decode(await bytes(r, 2000000))),
        );
        for (const p of data.photos)
          items.push({
            key: p.id,
            url: valid(p.url).href,
            thumb: p.thumbnail_url ? valid(p.thumbnail_url).href : undefined,
            meta: {
              title: p.title || p.id,
              width: p.width,
              height: p.height,
              updated: p.updated_at,
              location: p.location,
              artist: p.artist,
              weight: p.weight,
            },
          });
        if (!data.next_cursor) return items;
        endpoint.searchParams.set("cursor", data.next_cursor);
      }
      throw Error("Too many pages");
    },
    image(url) {
      const u = valid(url);
      return get(u, { headers: u.origin === endpoint.origin ? headers : {} });
    },
  };
}
let access = { token: "", until: 0, account: "" };
const b64 = (s: string) =>
  btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
async function google(env: Bindings) {
  const { client_email, private_key } = JSON.parse(
    env.GOOGLE_SERVICE_ACCOUNT || "{}",
  );
  if (access.until > Date.now() && access.account === client_email)
    return access.token;
  const iat = Math.floor(Date.now() / 1000),
    aud = "https://oauth2.googleapis.com/token";
  const jwt =
    b64(JSON.stringify({ alg: "RS256", typ: "JWT" })) +
    "." +
    b64(
      JSON.stringify({
        iss: client_email,
        scope: "https://www.googleapis.com/auth/drive.readonly",
        aud,
        iat,
        exp: iat + 3600,
      }),
    );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(private_key.replace(/-----[^-]+-----|\s/g, "")), (s) =>
      s.charCodeAt(0),
    ),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(jwt),
  );
  const res = await get(aud, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt + "." + b64(String.fromCharCode(...new Uint8Array(sig))),
    }),
  });
  const { access_token } = z
    .object({ access_token: z.string() })
    .parse(await res.json());
  access = {
    token: access_token,
    until: Date.now() + 3300000,
    account: client_email,
  };
  return access.token;
}
export function drive(env: Bindings): Provider {
  const request = async (path: string) =>
    get("https://www.googleapis.com/drive/v3/files" + path, {
      headers: { Authorization: "Bearer " + (await google(env)) },
    });
  return {
    async list(o) {
      const folders = [id.parse(o.folder)],
        items: Entry[] = [];
      let requests = 0;
      while (folders.length) {
        const folder = folders.shift();
        const q = new URLSearchParams({
          q: "'" + folder + "' in parents and trashed = false",
          fields:
            "nextPageToken,incompleteSearch,files(id,name,mimeType,size,modifiedTime,imageMediaMetadata(width,height))",
          pageSize: "1000",
          supportsAllDrives: "true",
          includeItemsFromAllDrives: "true",
        });
        for (;;) {
          if (++requests > 30) throw Error("Too many folders");
          const r = await request("?" + q);
          const data = await r.json<{
            incompleteSearch?: boolean;
            nextPageToken?: string;
            files: {
              id: string;
              name: string;
              mimeType: string;
              size?: string;
              modifiedTime: string;
              imageMediaMetadata?: { width: number; height: number };
            }[];
          }>();
          if (data.incompleteSearch) throw Error("Incomplete listing");
          for (const f of data.files) {
            if (
              o.recursive &&
              f.mimeType === "application/vnd.google-apps.folder"
            )
              folders.push(id.parse(f.id));
            const heif = /^image\/hei[cf]$/i.test(f.mimeType);
            const { width = 0, height = 0 } = f.imageMediaMetadata || {};
            const preview =
              heif ||
              Number(f.size) > 8000000 ||
              width > 8192 ||
              height > 8192 ||
              width * height > 20000000;
            if (heif || /^image\/(jpeg|webp|png)$/.test(f.mimeType))
              items.push({
                key: f.id,
                // Persist stable internal references only. Drive preview links expire.
                url: preview ? "display:" + f.id : f.id,
                thumb: preview ? "thumb:" + f.id : undefined,
                meta: {
                  title: f.name,
                  updated: f.modifiedTime,
                  width: f.imageMediaMetadata?.width,
                  height: f.imageMediaMetadata?.height,
                },
              });
          }
          if (!data.nextPageToken) break;
          q.set("pageToken", data.nextPageToken);
        }
      }
      return items;
    },
    async image(key) {
      const preview = /^(display|thumb):([\w-]{1,160})$/.exec(key);
      if (!preview)
        return request(
          "/" + id.parse(key) + "?alt=media&supportsAllDrives=true",
        );
      const result = await request(
        "/" + preview[2] + "?fields=thumbnailLink&supportsAllDrives=true",
      );
      const { thumbnailLink } = await result.json<{ thumbnailLink?: string }>();
      if (!thumbnailLink) throw new ProviderError("Drive preview is not ready");
      // Keep the credential on Google's exact Drive preview host and never follow redirects.
      const link = trusted(thumbnailLink, "https://lh3.googleusercontent.com");
      const headers = { Authorization: "Bearer " + (await google(env)) };
      const sized = new URL(link);
      sized.pathname = sized.pathname.replace(
        /=s\d+$/,
        preview[1] === "thumb" ? "=s480" : "=s1920",
      );
      if (sized.href !== link.href) {
        try {
          return await get(sized, { headers });
        } catch (error) {
          if (!(error instanceof ProviderError)) throw error;
        }
      }
      return get(link, { headers });
    },
  };
}
export function provider(env: Bindings, s: SourceRow) {
  const o = options.parse(JSON.parse(s.options));
  return s.kind === "drive" ? drive(env) : custom(env, o);
}
export async function sync(env: Bindings, s: SourceRow) {
  const db = env.DB,
    o = options.parse(JSON.parse(s.options));
  const items = await provider(env, s).list(o);
  if (
    items.length > 10000 ||
    new Set(items.map((i) => i.key)).size !== items.length
  )
    throw Error("Invalid snapshot");
  const rows = items.map((p) => ({
    id: s.id + "_" + p.key,
    fingerprint: "",
    data: JSON.stringify(p.meta),
    remote: JSON.stringify([p.url, p.thumb]),
  }));
  const batch = [];
  let chunk: typeof rows = [],
    size = 0;
  function flush() {
    batch.push(
      db
        .prepare(
          `INSERT INTO photos(id,source,data,remote)
 SELECT json_extract(item.value,'$.id'),?,json_extract(item.value,'$.data'),json_extract(item.value,'$.remote') FROM json_each(?) AS item
 WHERE NOT EXISTS (SELECT 1 FROM photo_exclusions WHERE source=? AND fingerprint=json_extract(item.value,'$.fingerprint'))
 ON CONFLICT(id) DO UPDATE SET remote=excluded.remote,data=json_patch(excluded.data,json_object('favorite',json_extract(photos.data,'$.favorite')))
 WHERE photos.remote!=excluded.remote OR json_remove(photos.data,'$.favorite')!=excluded.data`,
        )
        .bind(s.id, JSON.stringify(chunk), s.id),
    );
    chunk = [];
    size = 0;
  }
  // Check exclusions inside the write batch, even if a removal happened
  // while the provider listing was in flight.
  for (let i = 0; i < rows.length; i += 128)
    await Promise.all(
      rows.slice(i, i + 128).map(async (row) => {
        row.fingerprint = await hash(row.id);
      }),
    );
  for (const row of rows) {
    chunk.push(row);
    size += row.data.length + row.remote.length + row.id.length + 64;
    if (size > 350000) flush();
  }
  if (chunk.length) flush();
  if (batch.length > 38) throw Error("Snapshot too large");
  batch.push(
    db
      .prepare(
        "DELETE FROM photos WHERE source=? AND id NOT IN (SELECT ? || '_' || value FROM json_each(?))",
      )
      .bind(s.id, s.id, JSON.stringify(items.map((p) => p.key))),
    db
      .prepare("UPDATE sources SET synced=?,due=?,error=NULL WHERE id=?")
      .bind(Date.now(), Date.now() + o.interval * 60000, s.id),
    db.prepare("UPDATE devices SET version=version+1"),
    db.prepare("SELECT count(*) AS n FROM photos WHERE source=?").bind(s.id),
  );
  const result = await db.batch<{ n: number }>(batch);
  return result[result.length - 1].results[0].n;
}
export async function scheduled(env: Bindings) {
  const db = env.DB,
    t = Date.now();
  await db.batch(
    [
      "limits",
      "sessions",
      "commands",
      "pairs",
      "google_sessions",
      "google_challenges",
      "controller_sessions",
      "display_codes",
    ].map((table) =>
      db.prepare("DELETE FROM " + table + " WHERE expires<?").bind(t),
    ),
  );
  const source = await db
    .prepare(
      "SELECT * FROM sources WHERE kind IN ('drive','custom') AND due<=? ORDER BY due LIMIT 1",
    )
    .bind(t)
    .first<SourceRow>();
  if (source)
    try {
      await sync(env, source);
    } catch {
      await db
        .prepare("UPDATE sources SET error='Sync failed',due=? WHERE id=?")
        .bind(t + 1800000, source.id)
        .run();
    }
}

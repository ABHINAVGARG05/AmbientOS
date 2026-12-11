import { Hono, type Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { defaults, commands } from "../../../packages/core/model";
import { scheduled } from "./providers";
import { library } from "./library";
import { bodyLimit } from "hono/body-limit";
import { config } from "./config";
import { forecast } from "./weather";
import { verifyGoogle } from "./google";
export type Bindings = {
  DB: D1Database;
  ADMIN_KEY: string;
  GOOGLE_CLIENT_ID?: string;
  PROVIDER_ORIGINS?: string;
  PROVIDER_HEADERS?: string;
  GOOGLE_SERVICE_ACCOUNT?: string;
  R2?: R2Bucket;
};
export type Env = {
  Bindings: Bindings;
  Variables: {
    device: string;
    keySession: boolean;
    controller?: { subject: string; email: string };
  };
};
export const hash = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
const token = () => crypto.randomUUID() + crypto.randomUUID();
export function notExpired(expires: number, time: number) {
  return expires > time;
}
export const overLimit = (count: number, max: number) => count > max;
const app = new Hono<Env>().basePath("/api/v1");
const now = () => Date.now();
export function fail(
  status: 400 | 401 | 403 | 404 | 409 | 429 | 502,
  message: string,
): never {
  throw new HTTPException(status, { message });
}
export async function limit(
  c: Context<Env>,
  scope: string,
  max: number,
  period = 60000,
) {
  const t = now();
  const bucket = [
    scope,
    c.req.header("CF-Connecting-IP") || "local",
    Math.floor(t / period),
  ].join(":");
  const hits = await c.env.DB.prepare(
    "INSERT INTO limits(bucket,expires) VALUES(?,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits",
  )
    .bind(bucket, t + period)
    .first<number>("hits");
  if (!hits || overLimit(hits, max)) fail(429, "Please try again later");
}
app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ error: e.message }, e.status);
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return c.json({ error: "Invalid input" }, 400);
  console.error(JSON.stringify({ event: "request failed", type: e.name }));
  return c.json({ error: "Service unavailable" }, 503);
});
app.use(
  "*",
  bodyLimit({
    maxSize: 5500000,
    onError: (c) => c.json({ error: "Too large" }, 413),
  }),
);
app.use("*", async (c, next) => {
  const origin = c.req.header("Origin"),
    same = new URL(c.req.url).origin;
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  if (origin && origin !== same) {
    if (
      origin !== "null" ||
      !/^\/api\/v1\/(pair|share|sync|report|library|image\/[^/]+|weather)$/.test(
        c.req.path,
      )
    )
      fail(403, "Untrusted origin");
    c.header("Access-Control-Allow-Origin", "null");
    c.header(
      "Access-Control-Allow-Headers",
      "authorization, content-type, if-none-match",
    );
    c.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    c.header("Access-Control-Max-Age", "3600");
    c.header("Access-Control-Expose-Headers", "ETag");
    if (c.req.method === "OPTIONS") return c.body(null, 204);
  }
  if (
    c.req.method === "POST" &&
    !c.req.header("Content-Type")?.startsWith("application/json") &&
    !c.req.header("Content-Type")?.startsWith("multipart/form-data")
  )
    fail(400, "Expected JSON or multipart");
  await next();
});
app.get("/health", async (c) =>
  c.json({ ok: !!(await c.env.DB.prepare("SELECT 1").first()) }),
);
// Browsers cap persistent cookies at 400 days. Renew active controllers
// without writing to D1 on every eight-second poll.
const day = 86_400_000;
const sessionLifetime = 400 * day;
function rememberController(c: Context<Env>, session: string) {
  setCookie(c, "ambient", session, {
    httpOnly: true,
    secure: c.req.url.startsWith("https:"),
    sameSite: "Strict",
    path: "/",
    maxAge: sessionLifetime / 1000,
  });
}
app.post("/login", async (c) => {
  await limit(c, "login", 10);
  const { key } = z
    .object({ key: z.string().max(256) })
    .parse(await c.req.json());
  if (
    !c.env.ADMIN_KEY ||
    c.env.ADMIN_KEY.length < 32 ||
    (await hash(key)) !== (await hash(c.env.ADMIN_KEY))
  )
    fail(401, "Invalid access key");
  const session = token();
  await c.env.DB.prepare("INSERT INTO sessions VALUES(?,?)")
    .bind(await hash(session), now() + sessionLifetime)
    .run();
  rememberController(c, session);
  return c.json({ ok: true });
});
function googleClient(c: Context<Env>) {
  const id = c.env.GOOGLE_CLIENT_ID?.trim();
  return id && /^[0-9]+-[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(id)
    ? id
    : null;
}
app.get("/google/status", async (c) => {
  const enabled = !!googleClient(c);
  return c.json({
    enabled,
    linked:
      enabled &&
      !!(await c.env.DB.prepare(
        "SELECT 1 FROM google_owner WHERE slot=1",
      ).first()),
  });
});
async function checkGoogleRequest(c: Context<Env>) {
  if (
    c.req.header("Origin") !== new URL(c.req.url).origin ||
    c.req.header("Authorization")
  )
    fail(403, "Studio only");
  const clientId =
    googleClient(c) || fail(409, "Google sign-in is not configured");
  await limit(c, "google", 20);
  return clientId;
}
app.post("/google/challenge", async (c) => {
  const clientId = await checkGoogleRequest(c);
  const nonce = token();
  await c.env.DB.prepare(
    "INSERT INTO google_challenges(hash,expires) VALUES(?,?)",
  )
    .bind(await hash(nonce), now() + 600000)
    .run();
  setCookie(c, "ambient_nonce", nonce, {
    httpOnly: true,
    secure: c.req.url.startsWith("https:"),
    sameSite: "Strict",
    path: "/api/v1/google",
    maxAge: 600,
  });
  return c.json({ clientId, nonce });
});
async function googleIdentity(c: Context<Env>) {
  const clientId = await checkGoogleRequest(c);
  const { credential } = z
    .object({ credential: z.string().min(1).max(8192) })
    .parse(await c.req.json());
  const nonce =
    getCookie(c, "ambient_nonce") || fail(401, "Restart Google sign-in");
  deleteCookie(c, "ambient_nonce", { path: "/api/v1/google" });
  const r = await c.env.DB.prepare(
    "DELETE FROM google_challenges WHERE hash=? AND expires>?",
  )
    .bind(await hash(nonce), now())
    .run();
  if (!r.meta.changes) fail(401, "Restart Google sign-in");
  const user = await verifyGoogle(credential, clientId, nonce).catch(() =>
    fail(401, "Google sign-in could not be verified"),
  );
  return { subject: await hash(user.sub), email: user.email };
}
app.post("/google/login", async (c) => {
  const { subject, email } = await googleIdentity(c);
  const session = token();
  const db = c.env.DB;
  const digest = await hash(session),
    expires = now() + sessionLifetime;
  const [owner, member] = await db.batch([
    db
      .prepare(
        "INSERT INTO google_sessions(hash,subject,expires) SELECT ?,subject,? FROM google_owner WHERE subject=?",
      )
      .bind(digest, expires, subject),
    db
      .prepare(
        "INSERT INTO controller_sessions(hash,subject,email,expires) SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM google_owner WHERE subject=?) AND ?=1",
      )
      .bind(
        digest,
        subject,
        email,
        expires,
        subject,
        email.toLowerCase().endsWith("@gmail.com") ? 1 : 0,
      ),
  ]);
  if (!owner.meta.changes && !member.meta.changes)
    fail(403, "Choose a Gmail account to pair a TV.");
  rememberController(c, session);
  return c.json({ ok: true });
});
app.post("/pair", async (c) => {
  await limit(c, "pair", 12);
  const secret = token(),
    code = String(
      10000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000000),
    );
  await c.env.DB.prepare("INSERT INTO pairs VALUES(?,?,?)")
    .bind(await hash(secret), code, now() + 300000)
    .run();
  return c.json({ code, secret });
});
app.use("*", async (c, next) => {
  const auth = c.req.header("Authorization");
  if (auth || c.req.header("Origin") === "null") {
    const h = await hash(auth?.replace(/^Bearer /, "") || "");
    const id = await c.env.DB.prepare("SELECT id FROM devices WHERE hash=?")
      .bind(h)
      .first<string>("id");
    if (!id) {
      if (
        c.req.path.endsWith("/sync") &&
        notExpired(
          (await c.env.DB.prepare("SELECT expires FROM pairs WHERE hash=?")
            .bind(h)
            .first<number>("expires")) || 0,
          now(),
        )
      )
        return c.json({ pending: true }, 202);
      fail(401, "Pair again");
    }
    if (
      !/^\/api\/v1\/(share|sync|report|library|image\/[^/]+|weather)$/.test(
        c.req.path,
      )
    )
      fail(403, "Administrator required");
    c.set("device", id);
  } else {
    const cookie = getCookie(c, "ambient") || fail(401, "Sign in");
    const authHash = await hash(cookie);
    const time = now();
    const session = await c.env.DB.prepare(
      "SELECT 1 AS byKey,expires,NULL AS subject,NULL AS email FROM sessions WHERE hash=? AND expires>? UNION ALL SELECT 0,expires,NULL,NULL FROM google_sessions WHERE hash=? AND expires>? UNION ALL SELECT 0,expires,subject,email FROM controller_sessions WHERE hash=? AND expires>? LIMIT 1",
    )
      .bind(authHash, time, authHash, time, authHash, time)
      .first<{
        byKey: number;
        expires: number;
        subject: string | null;
        email: string | null;
      }>();
    if (!session) fail(401, "Sign in");
    c.set("keySession", session.byKey === 1);
    if (
      c.req.method !== "GET" &&
      c.req.header("Origin") !== new URL(c.req.url).origin
    )
      fail(403, "Origin required");
    if (session.subject) {
      c.set("controller", { subject: session.subject, email: session.email! });
      const path = c.req.path.slice("/api/v1/".length);
      const read = c.req.method === "GET",
        post = c.req.method === "POST";
      if (
        !(read && ["devices", "google/account"].includes(path)) &&
        !(post && ["join", "logout"].includes(path))
      ) {
        const target =
          post && /^devices\/([a-zA-Z0-9-]+)(?:\/commands)?$/.exec(path);
        if (target) {
          const grant = await c.env.DB.prepare(
            "SELECT 1 FROM display_access WHERE subject=? AND device=?",
          )
            .bind(session.subject, target[1])
            .first();
          if (!grant) fail(403, "Pair this TV first");
        } else {
          const libraryRead =
            read &&
            /^(library|image\/[^/]+|providers|collections|weather)$/.test(path);
          // Shared library actions still require an active TV grant.
          const contribute =
            post &&
            /^(upload|library\/remove|providers\/[a-zA-Z0-9-]+)$/.test(path);
          if (!libraryRead && !contribute) fail(403, "Owner access required");
          if (
            !(await c.env.DB.prepare(
              "SELECT 1 FROM display_access WHERE subject=? LIMIT 1",
            )
              .bind(session.subject)
              .first())
          )
            fail(403, "Pair a TV first");
        }
      }
    }
    if (
      c.req.method === "GET" &&
      c.req.path === "/api/v1/devices" &&
      session.expires <= time + sessionLifetime - day
    ) {
      const table = session.subject
        ? "controller_sessions"
        : session.byKey
          ? "sessions"
          : "google_sessions";
      const renewal = await c.env.DB.prepare(
        "UPDATE " + table + " SET expires=? WHERE hash=? AND expires=?",
      )
        .bind(time + sessionLifetime, authHash, session.expires)
        .run();
      if (renewal.meta.changes) rememberController(c, cookie);
    }
  }
  await next();
});
app.get("/google/account", async (c) => {
  const controller = c.get("controller");
  if (controller)
    return c.json({
      enabled: true,
      canManage: false,
      controller: true,
      email: controller.email,
    });
  const owner = await c.env.DB.prepare(
    "SELECT email FROM google_owner WHERE slot=1",
  ).first<{ email: string }>();
  return c.json({
    enabled: !!googleClient(c),
    email: owner?.email,
    canManage: c.get("keySession"),
  });
});
app.post("/google/link", async (c) => {
  if (!c.get("keySession")) fail(403, "Sign in with the access key first");
  const { subject, email } = await googleIdentity(c);
  const r = await c.env.DB.prepare(
    "INSERT OR IGNORE INTO google_owner(slot,subject,email) VALUES(1,?,?)",
  )
    .bind(subject, email)
    .run();
  if (!r.meta.changes) fail(409, "A Google account is already linked");
  return c.json({ ok: true });
});
app.delete("/google/account", async (c) => {
  if (!c.get("keySession")) fail(403, "Sign in with the access key first");
  await c.env.DB.prepare("DELETE FROM google_owner WHERE slot=1").run();
  return c.json({ ok: true });
});
app.post("/logout", async (c) => {
  const session = await hash(getCookie(c, "ambient") || "");
  await c.env.DB.batch(
    ["sessions", "google_sessions", "controller_sessions"].map((table) =>
      c.env.DB.prepare("DELETE FROM " + table + " WHERE hash=?").bind(session),
    ),
  );
  deleteCookie(c, "ambient", { path: "/" });
  return c.json({ ok: true });
});
// Only a registered display can share its existing household. Public
// registration requests in "pairs" never authorize a controller.
app.post("/share", async (c) => {
  const device = c.get("device") || fail(403, "Registered TV only");
  const db = c.env.DB;
  const action = z
    .discriminatedUnion("action", [
      z.object({ action: z.literal("create") }),
      z.object({
        action: z.literal("cancel"),
        code: z.string().regex(/^\d{8}$/),
      }),
      z.object({
        action: z.literal("check"),
        code: z.string().regex(/^\d{8}$/),
      }),
    ])
    .parse(await c.req.json());
  if (action.action === "create") {
    await limit(c, "share", 10);
    const code = String(
      10000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000000),
    );
    const expires = now() + 300000;
    await db
      .prepare(
        "INSERT INTO display_codes(device,hash,expires) VALUES(?,?,?) ON CONFLICT(device) DO UPDATE SET hash=excluded.hash,expires=excluded.expires",
      )
      .bind(device, await hash(code), expires)
      .run();
    return c.json({ code, expiresIn: 300 });
  }
  const digest = await hash(action.code);
  if (action.action === "cancel") {
    await db
      .prepare("DELETE FROM display_codes WHERE device=? AND hash=?")
      .bind(device, digest)
      .run();
    return c.json({ ok: true });
  }
  const active = await db
    .prepare(
      "SELECT 1 FROM display_codes WHERE device=? AND hash=? AND expires>?",
    )
    .bind(device, digest, now())
    .first();
  return c.json({ active: !!active });
});
app.post("/join", async (c) => {
  const controller =
    c.get("controller") || fail(403, "Use a family Google account");
  const { code } = z
    .object({ code: z.string().regex(/^\d{8}$/) })
    .parse(await c.req.json());
  await limit(c, "join", 5);
  const db = c.env.DB,
    time = now(),
    digest = await hash(code),
    id = crypto.randomUUID();
  const bucket = "joins:" + Math.floor(time / 300000);
  const hits = await db
    .prepare(
      "INSERT INTO limits(bucket,expires) VALUES(?,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits",
    )
    .bind(bucket, time + 300000)
    .first<number>("hits");
  if (!hits || hits > 50)
    fail(429, "Please wait a few minutes before pairing again.");
  const [grant] = await db.batch([
    db
      .prepare(
        "INSERT INTO display_access(id,subject,email,device) SELECT ?,?,?,device FROM display_codes WHERE hash=? AND expires>? ON CONFLICT(subject,device) DO UPDATE SET email=excluded.email RETURNING device",
      )
      .bind(id, controller.subject, controller.email, digest, time),
    db.prepare("DELETE FROM display_codes WHERE hash=?").bind(digest),
  ]);
  const device = (grant.results[0] as { device: string } | undefined)?.device;
  if (!device)
    fail(
      400,
      "Invalid or expired code. On your registered TV, press Down and choose Add device.",
    );
  return c.json({ id: device });
});
app.get("/members", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id,email,device FROM display_access ORDER BY email",
  ).all();
  return c.json(results);
});
app.delete("/members/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM display_access WHERE id=?")
    .bind(c.req.param("id"))
    .run();
  return c.json({ ok: true });
});
const name = z.string().trim().min(1).max(64);
app.post("/approve", async (c) => {
  await limit(c, "approve", 12);
  const b = z
    .object({ code: z.string().regex(/^\d{8}$/), name })
    .parse(await c.req.json());
  const id = crypto.randomUUID(),
    db = c.env.DB;
  const [r] = await db.batch([
    db
      .prepare(
        "INSERT INTO devices(id,name,hash) SELECT ?,?,hash FROM pairs WHERE code=? AND expires>?",
      )
      .bind(id, b.name, b.code, now()),
    db.prepare("DELETE FROM pairs WHERE code=?").bind(b.code),
  ]);
  if (!r.meta.changes) fail(400, "Expired or invalid code");
  return c.json({ id });
});
function displaySettings(raw: string) {
  const settings = { ...defaults, ...JSON.parse(raw) };
  if (settings.album === "demo") settings.album = "";
  return settings;
}
app.get("/devices", async (c) => {
  const member = c.get("controller");
  const watch = c.req.query("watch"),
    since = Number(c.req.query("since"));
  // One short, bounded wait while a preview is visible. Check access in
  // the watch query too, and always re-read the authorized list on return.
  if (watch && watch.length <= 64 && Number.isSafeInteger(since) && since > 0) {
    const check = c.env.DB.prepare(
      "SELECT seen FROM devices WHERE id=? AND (? IS NULL OR EXISTS(SELECT 1 FROM display_access WHERE subject=? AND device=devices.id))",
    ).bind(watch, member?.subject ?? null, member?.subject ?? null);
    for (let i = 0; i < 10 && !c.req.raw.signal.aborted; i++) {
      if ((await check.first<number>("seen")) !== since) break;
      await new Promise((resolve) => setTimeout(resolve, 650));
    }
  }
  const { results } = await c.env.DB.prepare(
    "SELECT id,name,config,settings_version AS version,version-settings_version AS libraryVersion,seen,report FROM devices WHERE ? IS NULL OR id IN (SELECT device FROM display_access WHERE subject=?) ORDER BY rowid",
  )
    .bind(member?.subject ?? null, member?.subject ?? null)
    .all<{ config: string; report: string }>();
  const devices = results.map((d) => ({
    ...d,
    config: displaySettings(d.config),
    report: JSON.parse(d.report),
  }));
  return c.json(
    c.req.query("studio") === "1"
      ? { devices, controller: member?.email ?? null }
      : devices,
  );
});
app.get("/weather", async (c) => {
  await limit(c, "weather", 30);
  return c.json(await forecast(c.req.query()));
});
app.post("/devices/:id", async (c) => {
  const b = z
    .object({ name, config, version: z.number().int().positive().optional() })
    .parse(await c.req.json());
  const r = await c.env.DB.prepare(
    "UPDATE devices SET name=CASE WHEN ? IS NULL THEN ? ELSE name END,config=?,version=version+1,settings_version=settings_version+1 WHERE id=? AND settings_version=COALESCE(?,settings_version)",
  )
    .bind(
      c.get("controller")?.subject ?? null,
      b.name,
      JSON.stringify(b.config),
      c.req.param("id"),
      b.version ?? null,
    )
    .run();
  if (!r.meta.changes) {
    if (
      await c.env.DB.prepare("SELECT 1 FROM devices WHERE id=?")
        .bind(c.req.param("id"))
        .first()
    )
      fail(
        409,
        "Another device updated these settings. Review the latest version and try again.",
      );
    fail(404, "Device removed");
  }
  return c.json({ ok: true });
});
app.delete("/devices/:id", async (c) =>
  c.json({
    ok: (
      await c.env.DB.prepare("DELETE FROM devices WHERE id=?")
        .bind(c.req.param("id"))
        .run()
    ).success,
  }),
);
app.post("/devices/:id/commands", async (c) => {
  await limit(c, "control", 60);
  const { action } = z
    .object({ action: z.enum(commands) })
    .parse(await c.req.json());
  await c.env.DB.prepare(
    "INSERT INTO commands(device,action,expires) VALUES(?,?,?)",
  )
    .bind(c.req.param("id"), action, now() + 60000)
    .run();
  return c.json({ ok: true });
});
app.get("/sync", async (c) => {
  const id = c.get("device") || fail(403, "Device only");
  const [devices, pending] = await c.env.DB.batch<{
    version: number;
    config: string;
  }>([
    c.env.DB.prepare("SELECT version,config FROM devices WHERE id=?").bind(id),
    c.env.DB.prepare(
      "SELECT id,action,expires FROM commands WHERE device=? AND expires>? ORDER BY id LIMIT 20",
    ).bind(id, now()),
  ]);
  const d = devices.results[0],
    etag = '"' + d.version + '"';
  c.header("ETag", etag);
  if (c.req.header("If-None-Match") === etag && !pending.results.length)
    return c.body(null, 304);
  return c.json({
    config: displaySettings(d.config),
    commands: pending.results,
    version: d.version,
  });
});
app.post("/report", async (c) => {
  const id = c.get("device") || fail(403, "Device only");
  const { ack, report } = z
    .object({
      ack: z.number().int().nonnegative(),
      report: z.record(z.string(), z.unknown()),
    })
    .parse(await c.req.json());
  const data = JSON.stringify(report);
  if (data.length > 8192) fail(400, "Report too large");
  const db = c.env.DB;
  await db.batch([
    db
      .prepare("UPDATE devices SET seen=?,report=? WHERE id=?")
      .bind(now(), data, id),
    db.prepare("DELETE FROM commands WHERE device=? AND id<=?").bind(id, ack),
  ]);
  return c.json({ ok: true });
});
app.route("/", library);
app.notFound((c) => c.json({ error: "Unknown endpoint" }, 404));
export default {
  fetch: app.fetch,
  scheduled: (_event: ScheduledController, env: Bindings) => scheduled(env),
};

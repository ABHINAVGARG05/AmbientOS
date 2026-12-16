import { test, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import worker from "../apps/cloud/src/index";
import { defaults } from "../packages/core/model";
import { demo } from "./photos";
import {
  Sequence,
  clock,
  estimate,
  fresh,
  excess,
  playlist,
  retry,
  transitionTime,
} from "../packages/core/engine";
import {
  Activation,
  adapter,
  type TvObservation,
} from "../apps/tv/src/platform";
import { config } from "../apps/cloud/src/config";
import {
  drive,
  custom,
  sync,
  trusted,
  providers,
} from "../apps/cloud/src/providers";
import {
  notExpired,
  overLimit,
  hash,
  type Bindings,
} from "../apps/cloud/src/index";
test("pairing boundaries, random token digest and abuse limits", async () => {
  expect(notExpired(50, 50)).toBe(false);
  expect(notExpired(51, 50)).toBe(true);
  expect(overLimit(11, 10)).toBe(true);
  expect(overLimit(10, 10)).toBe(false);
  expect(await hash("token")).toHaveLength(64);
});
test("Google owner linking, verified sign-in, nonce consumption and revocation", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  for (const file of [
    "0001_initial",
    "0002_foregrounds",
    "0003_google_signin",
    "0004_display_settings",
    "0006_shared_controllers",
    "0007_photo_exclusions",
  ])
    db.exec(readFileSync("apps/cloud/migrations/" + file + ".sql", "utf8"));
  const client = "123456-example.apps.googleusercontent.com";
  const env = {
    ADMIN_KEY: "local-test-only".repeat(3),
    GOOGLE_CLIENT_ID: client,
    DB: {
      prepare(sql: string) {
        const statement = db.prepare(sql);
        function bind(...args: (string | number)[]) {
          return {
            bind,
            first: (key?: string) => {
              const row = statement.get(...args);
              return key ? row?.[key] : row;
            },
            run: () =>
              sql.includes("RETURNING device")
                ? { results: statement.all(...args) }
                : { meta: statement.run(...args) },
            all: () => ({ results: statement.all(...args) }),
          };
        }
        return bind();
      },
      batch(actions: { run: () => unknown }[]) {
        return actions.map((a) => a.run());
      },
    },
  } as unknown as Bindings;
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      expect(String(url)).toBe("https://www.googleapis.com/oauth2/v3/certs");
      return Response.json({ keys: [{ ...jwk, kid: "local", alg: "RS256" }] });
    }),
  );
  const origin = "https://studio.example";
  const call = (
    path: string,
    cookie = "",
    body?: object,
    method = body ? "POST" : "GET",
  ) =>
    worker.fetch(
      new Request(origin + "/api/v1/" + path, {
        method,
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      env,
    );
  const session = (res: Response) =>
    res.headers.getSetCookie().at(-1)!.split(";")[0];
  const keyLogin = await call("login", "", { key: env.ADMIN_KEY });
  const keySession = session(keyLogin);
  async function credential(changes: object = {}) {
    const res = await call("google/challenge", "", {});
    const { nonce } = (await res.json()) as { nonce: string };
    const jwt = await new SignJWT({
      email: "owner@example.org",
      email_verified: true,
      sub: "first",
      nonce,
      iss: "https://accounts.google.com",
      aud: client,
      exp: Math.floor(Date.now() / 1000) + 300,
      ...changes,
    })
      .setProtectedHeader({ alg: "RS256", kid: "local" })
      .setIssuedAt()
      .sign(privateKey);
    return { cookie: session(res), body: { credential: jwt } };
  }
  try {
    const first = await credential();
    expect((await call("google/link", first.cookie, first.body)).status).toBe(
      401,
    );
    expect(
      (await call("google/link", keySession + "; " + first.cookie, first.body))
        .status,
    ).toBe(200);
    expect((await call("google/login", first.cookie, first.body)).status).toBe(
      401,
    );
    for (const invalid of [
      { aud: "another" },
      { iss: "https://other.example" },
      { nonce: "bad" },
      { email_verified: false },
      { exp: 1 },
    ]) {
      const r = await credential(invalid);
      expect((await call("google/login", r.cookie, r.body)).status).toBe(401);
    }
    const other = await credential({ sub: "other" });
    expect((await call("google/login", other.cookie, other.body)).status).toBe(
      403,
    );
    const valid = await credential();
    const login = await call("google/login", valid.cookie, valid.body);
    expect(login.status).toBe(200);
    const phone = session(login);
    for (const res of [keyLogin, login]) {
      const cookie = res.headers.getSetCookie().at(-1)!;
      for (const attr of [
        "HttpOnly",
        "SameSite=Strict",
        "Secure",
        "Max-Age=34560000",
      ])
        expect(cookie).toContain(attr);
    }
    // A valid session from the previous release upgrades on its first visit.
    const start = Date.now();
    db.prepare("UPDATE sessions SET expires=?").run(start + 12 * 3600000);
    const upgraded = await call("devices", keySession);
    expect(upgraded.status).toBe(200);
    expect(session(upgraded)).toBe(keySession);
    expect((await call("devices", keySession)).headers.has("Set-Cookie")).toBe(
      false,
    );
    const clock = vi.spyOn(Date, "now");
    for (const day of [2, 390, 701]) {
      clock.mockReturnValue(start + day * 86400000);
      for (const controller of [keySession, phone]) {
        const renewed = await call("devices", controller);
        expect(renewed.status).toBe(200);
        expect(session(renewed)).toBe(controller);
        expect(
          (await call("devices", controller)).headers.has("Set-Cookie"),
        ).toBe(false);
      }
    }
    const inactive = session(await call("login", "", { key: env.ADMIN_KEY }));
    clock.mockReturnValue(start + 900 * 86400000);
    expect((await call("devices", phone)).status).toBe(200);
    expect((await call("devices", keySession)).status).toBe(200);
    clock.mockReturnValue(start + 1102 * 86400000);
    expect((await call("devices", inactive)).status).toBe(401);
    expect((await call("google/account", phone)).status).toBe(200);
    expect(
      (await call("google/account", phone, undefined, "DELETE")).status,
    ).toBe(403);
    expect(
      (await call("google/account", keySession, undefined, "DELETE")).status,
    ).toBe(200);
    expect((await call("google/account", phone)).status).toBe(401);
    expect((await call("google/account", keySession)).status).toBe(200);
    clock.mockReturnValue(start + 1102 * 86400000 + 120000);
    const familyEmail = "family@gmail.com";
    async function signInWith(email: string, sub = "family", verified = true) {
      const attempt = await credential({
        sub,
        email,
        email_verified: verified,
      });
      return call("google/login", attempt.cookie, attempt.body);
    }
    expect((await signInWith(familyEmail, "family", false)).status).toBe(401);
    const family = session(await signInWith(familyEmail));
    const stranger = session(await signInWith("other@gmail.com", "other"));
    const register = async () => {
      const pending = (await (await call("pair", "", {})).json()) as {
        code: string;
        secret: string;
      };
      const { id } = (await (
        await call("approve", keySession, { code: pending.code, name: "TV" })
      ).json()) as { id: string };
      return { id, secret: pending.secret };
    };
    const living = await register(),
      otherTV = await register();
    const share = (data: object) =>
      worker.fetch(
        new Request(origin + "/api/v1/share", {
          method: "POST",
          headers: {
            Origin: "null",
            Authorization: "Bearer " + living.secret,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        }),
        env,
      );
    const newCode = async () =>
      ((await (await share({ action: "create" })).json()) as { code: string })
        .code;
    const join = (cookie: string, code: string) =>
      call("join", cookie, { code });
    expect(await (await call("devices", family)).json()).toEqual([]);
    for (const path of [
      "library",
      "image/test",
      "collections",
      "providers",
      "members",
      "weather",
    ])
      expect((await call(path, family)).status).toBe(403);
    expect((await call("share", family, { action: "create" })).status).toBe(
      403,
    );
    const pending = (await (await call("pair", "", {})).json()) as {
      code: string;
    };
    expect(
      (await call("approve", family, { ...pending, name: "New" })).status,
    ).toBe(403);
    expect((await join(family, pending.code)).status).toBe(400);
    const expired = await newCode();
    clock.mockReturnValue(start + 1102 * 86400000 + 500000);
    expect((await join(family, expired)).status).toBe(400);
    const cancelled = await newCode();
    await share({ action: "cancel", code: cancelled });
    expect((await join(family, cancelled)).status).toBe(400);
    const shared = await newCode();
    expect(await (await join(family, shared)).json()).toEqual({
      id: living.id,
    });
    expect((await join(stranger, shared)).status).toBe(400);
    expect(await (await call("devices", stranger)).json()).toEqual([]);
    const list = (await (await call("devices", family)).json()) as {
      id: string;
    }[];
    expect(list.map((d) => d.id)).toEqual([living.id]);
    const next = (id: string) =>
      call("devices/" + id + "/commands", family, { action: "next" });
    expect((await next(living.id)).status).toBe(200);
    expect((await next(otherTV.id)).status).toBe(403);
    expect(
      (await call("devices/" + living.id, family, undefined, "DELETE")).status,
    ).toBe(403);
    expect((await call("providers", family, {})).status).toBe(403);
    db.exec(
      "INSERT INTO sources(id,name,kind,options) VALUES('external','External','custom','{}'),('drive-test','Drive','drive','{}')",
    );
    expect((await call("providers/external", family, {})).status).toBe(403);
    expect((await call("providers/drive-test", stranger, {})).status).toBe(403);
    expect(
      (await call("providers/drive-test", family, undefined, "DELETE")).status,
    ).toBe(403);
    expect(
      (await call("photos/sample", family, undefined, "DELETE")).status,
    ).toBe(403);
    expect(
      (await call("members/sample", family, undefined, "DELETE")).status,
    ).toBe(403);
    const addPhoto = async (cookie: string, destination = "direct") => {
      const data = new FormData();
      const image = new File(
        [new Uint8Array(readFileSync("apps/studio/public/192.png"))],
        "sample.png",
        { type: "image/png" },
      );
      data.append("photo", image);
      data.append("thumb", image);
      data.append("destination", destination);
      return worker.fetch(
        new Request(origin + "/api/v1/upload", {
          method: "POST",
          headers: { cookie, origin },
          body: data,
        }),
        env,
      );
    };
    expect((await addPhoto(stranger)).status).toBe(403);
    expect((await addPhoto(family, "r2")).status).toBe(403);
    expect((await addPhoto(family)).status).toBe(200);
    expect(db.prepare("SELECT source FROM photos").get()?.source).toBe(
      "direct",
    );
    const visible = (await (await call("providers", family)).json()) as {
      sources: { kind: string; options?: unknown }[];
    };
    expect(visible.sources.some((s) => s.kind === "drive")).toBe(true);
    expect(visible.sources.every((s) => s.options === undefined)).toBe(true);
    const uploaded = db
      .prepare("SELECT id FROM photos WHERE source='direct'")
      .get()!.id as string;
    const remove = (cookie: string, ids: string[]) =>
      call("library/remove", cookie, { ids });
    db.exec(`INSERT INTO photos(id,source,data) VALUES ('drive-test_one','drive-test','{}'),('drive-test_keep','drive-test','{}');
      INSERT INTO foregrounds SELECT id,'v1',X'00' FROM photos WHERE source='direct';
      INSERT INTO collections VALUES('album1','Trip','album','["drive-test_keep","drive-test_one","demo3"]');
      UPDATE devices SET report='{"photo":"drive-test_one","visible":true}';`);
    expect((await remove(stranger, [uploaded])).status).toBe(403);
    expect((await remove(family, [])).status).toBe(400);
    expect((await remove(family, [uploaded, "demo0"])).status).toBe(409);
    expect(db.prepare("SELECT count(*) AS n FROM photos").get()?.n).toBe(3);
    const before = db.prepare("SELECT version FROM devices LIMIT 1").get()!
      .version as number;
    expect(
      await (
        await remove(family, [uploaded, "drive-test_one", uploaded])
      ).json(),
    ).toEqual({ ok: true, removed: 2 });
    expect(db.prepare("SELECT id FROM photos").all()).toEqual([
      { id: "drive-test_keep" },
    ]);
    expect(db.prepare("SELECT * FROM foregrounds").all()).toEqual([]);
    expect(
      db.prepare("SELECT data FROM collections WHERE id='album1'").get()?.data,
    ).toBe('["drive-test_keep","demo3"]');
    expect(db.prepare("SELECT * FROM photo_exclusions").all()).toEqual([
      { source: "drive-test", fingerprint: await hash("drive-test_one") },
    ]);
    expect(
      db.prepare("SELECT version,report FROM devices LIMIT 1").get(),
    ).toEqual({ version: before + 1, report: '{"visible":true}' });
    expect((await call("image/" + uploaded, family)).status).toBe(404);
    expect(
      (
        await call("devices/" + living.id, family, {
          name: "Test",
          config: defaults,
        })
      ).status,
    ).toBe(200);
    expect((await call("providers", family)).status).toBe(200);
    const second = session(await signInWith(familyEmail));
    expect(await (await call("devices", second)).json()).toHaveLength(1);
    const members = (await (await call("members", keySession)).json()) as {
      id: string;
    }[];
    expect(members).toHaveLength(1);
    await call("members/" + members[0].id, keySession, undefined, "DELETE");
    expect((await call("library", second)).status).toBe(403);
    expect((await call("providers/drive-test", second, {})).status).toBe(403);
    expect((await addPhoto(family)).status).toBe(403);
    expect((await remove(second, ["drive-test_keep"])).status).toBe(403);
    expect((await remove(keySession, ["drive-test_keep"])).status).toBe(200);
    expect((await next(living.id)).status).toBe(403);
    expect((await call("logout", family, {})).status).toBe(200);
    expect((await call("devices", family)).status).toBe(401);
    expect((await call("logout", keySession, {})).status).toBe(200);
    expect((await call("devices", keySession)).status).toBe(401);
  } finally {
    vi.restoreAllMocks();
    db.close();
    vi.unstubAllGlobals();
  }
});
import { inspect } from "../apps/cloud/src/image";
import { forecast } from "../apps/cloud/src/weather";
afterEach(() => vi.unstubAllGlobals());
test("local midnight and overnight window", () => {
  const d = new Date("2026-03-05T18:30:05Z");
  expect(clock({ ...defaults, night: true }, d)).toMatchObject({
    digital: "00:00",
    night: true,
  });
  expect(clock({ ...defaults, hour12: true, seconds: true }, d).digital).toBe(
    "12:00:05 AM",
  );
  expect(clock({ ...defaults, zone: "UTC" }, d).digital).toBe("18:30");
});
test("selection history, bag exhaustion and orientation", () => {
  const s = new Sequence();
  let current = demo[0].id;
  const set = new Set([current]);
  s.commit("", "next", current, demo.length);
  for (let i = 1; i < demo.length; i++) {
    const p = s.pick(demo, "Weighted", current);
    s.commit(current, "next", p.id, demo.length);
    current = p.id;
    set.add(current);
  }
  expect(set.size).toBe(demo.length);
  expect(s.pick(demo, "Shuffle", current, "previous").id).not.toBe(current);
  expect(playlist(demo, { ...defaults, orientation: "Portrait" })).toHaveLength(
    0,
  );
  expect(playlist(demo, defaults, ["demo1"])).toEqual([demo[1]]);
});
test("transition, cache bounds, offline backoff and budget", () => {
  expect(transitionTime({ ...defaults, transition: "Instant" })).toBe(0);
  expect(transitionTime({ ...defaults, speed: 4, duration: 5 })).toBe(2.5);
  expect(excess(["a", "b", "c"], 2)).toEqual(["a"]);
  expect(retry(100)).toBeLessThan(300001);
  expect(estimate(5, 24)).toBe(64800);
  expect(estimate(1, 24, 12, 10)).toBe(24480);
});
test("schema rejects unsafe parameters", () => {
  expect(config.parse(defaults)).toEqual(defaults);
  expect(config.parse({ ...defaults, caption: true }).caption).toBe(false);
  for (const patch of [
    { zone: "invalid" },
    { theme: "unlisted" },
    { duration: -1 },
    { color: "url(a)" },
    { start: "65:00" },
    { cache: 5000 },
  ])
    expect(config.safeParse({ ...defaults, ...patch }).success).toBe(false);
});
test("acknowledgment and expiration", () => {
  expect(fresh(3, 400, 2, 300)).toBe(true);
  expect(fresh(3, 400, 3, 300)).toBe(false);
  expect(fresh(4, 400, 3, 400)).toBe(false);
});
const idleHome = (observedAt: number): TvObservation => ({
  observedAt,
  confidence: 1,
  power: "on",
  screen: "home",
  idle: true,
  appRunning: false,
  playback: "none",
});
test("one continuous minute of confirmed idle Home without a running app", () => {
  const a = new Activation();
  for (const t of [0, 15000, 30000, 45000, 59999])
    expect(a.observe(idleHome(t), t)).toBe("POTENTIALLY_IDLE");
  expect(a.observe(idleHome(60000), 60000)).toBe("CONFIRMED_IDLE");
  a.sample("MANUAL_OVERRIDE", 80000);
  expect(a.observe(idleHome(90000), 90000)).toBe("MANUAL_OVERRIDE");
  expect(a.observe(idleHome(380000), 380000)).toBe("POTENTIALLY_IDLE");
});
test("activity or missing evidence at the deadline cancels the whole minute", () => {
  const interruptions: Partial<TvObservation>[] = [
    { idle: false },
    { idle: null },
    { appRunning: true },
    { appRunning: null },
    { screen: "app" },
    { screen: "tv" },
    { screen: "hdmi" },
    { screen: "unknown" },
    { power: "standby" },
    { power: "off" },
    { power: "unknown" },
    { playback: "paused" },
    { playback: "playing" },
    { playback: "unknown" },
    { confidence: 0.5 },
    { confidence: NaN },
    { observedAt: 60001 },
    { observedAt: 45000 },
  ];
  for (const interruption of interruptions) {
    const a = new Activation();
    for (const t of [0, 15000, 30000, 45000]) a.observe(idleHome(t), t);
    expect(a.observe({ ...idleHome(60000), ...interruption }, 60000)).not.toBe(
      "CONFIRMED_IDLE",
    );
    expect(a.observe(idleHome(61000), 61000)).toBe("POTENTIALLY_IDLE");
  }
});
test("two isolated or stale idle samples are insufficient", () => {
  const a = new Activation();
  a.observe(idleHome(0), 0);
  expect(a.observe(idleHome(60000), 60000)).toBe("POTENTIALLY_IDLE");
  expect(a.observe(idleHome(60000), 90000)).toBe("UNKNOWN");
});
test("host checks and saver restoration", () => {
  const fn = vi.fn(),
    registerKey = vi.fn(),
    exit = vi.fn();
  const a = adapter({
    tizen: {
      application: { getCurrentApplication: () => ({ exit }) },
      systeminfo: { getCapability: () => 10 },
      tvinputdevice: { registerKey },
    },
    webapis: {
      productinfo: { getFirmware: () => "", getModelCode: () => "mock" },
      appcommon: {
        setScreenSaver: fn,
        AppCommonScreenSaverState: { SCREEN_SAVER_ON: 1, SCREEN_SAVER_OFF: 0 },
      },
    },
  });
  a.setup();
  expect(registerKey).toHaveBeenCalledTimes(3);
  a.suppress(true);
  a.suppress(true);
  a.exit();
  expect(fn.mock.calls.map((x) => x[0])).toEqual([0, 1]);
  expect(exit).toHaveBeenCalled();
});
test("provider allowlist and restricted adapters", () => {
  for (const url of [
    "http://a.org",
    "https://a.org@b.org",
    "https://127.0.0.1",
    "https://[::1]",
    "https://localhost",
    "https://other.org",
    "https://a.org:81",
  ])
    expect(() => trusted(url, "https://a.org")).toThrow();
  expect(providers.drive.upload).toBe(false);
  expect(providers.googlePhotos.list).toBe(false);
});
test("JPEG dimensions, corrupt input and oversized headers", () => {
  expect(inspect(readFileSync("media/1.jpg"))).toMatchObject({
    width: 1920,
    height: 1080,
  });
  expect(inspect(new Uint8Array(200))).toBeUndefined();
  const b = readFileSync("apps/studio/public/192.png");
  b.writeUInt32BE(99000, 16);
  expect(inspect(b)).toBeUndefined();
});
test("provider redirects are blocked without following the destination", async () => {
  const fetchMock = vi.fn(async (_url: URL, init: RequestInit) => {
    expect(init.redirect).toBe("manual");
    return new Response(null, {
      status: 302,
      headers: { Location: "https://other.example.org/secret" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  const opt = {
    endpoint: "https://photos.example.org/list",
    recursive: false,
    interval: 60,
  };
  const source = custom(
    { PROVIDER_ORIGINS: "https://photos.example.org" } as Bindings,
    opt,
  );
  await expect(source.list(opt)).rejects.toThrow(
    "Provider redirected the request. Use a direct URL.",
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
test("custom API sync through actual migration and SQLite, deletion and signed URLs", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("apps/cloud/migrations/0001_initial.sql", "utf8"));
  db.exec(
    readFileSync("apps/cloud/migrations/0007_photo_exclusions.sql", "utf8"),
  );
  db.exec("INSERT INTO sources(id,kind) VALUES('test','custom')");
  const env = {
    PROVIDER_ORIGINS: "https://a.org,https://b.org",
    PROVIDER_HEADERS: JSON.stringify({
      reader: {
        origin: "https://a.org",
        headers: { Authorization: "Bearer test" },
      },
    }),
    DB: {
      prepare(sql: string) {
        return Object.assign(() => db.prepare(sql).run(), {
          bind:
            (...args: string[]) =>
            () =>
              sql.startsWith("SELECT")
                ? { results: db.prepare(sql).all(...args) }
                : db.prepare(sql).run(...args),
        });
      },
      batch(actions: (() => unknown)[]) {
        return actions.map((run) => run());
      },
    },
  } as unknown as Bindings;
  let empty = false;
  const mock = vi.fn(async (url: URL, init: RequestInit) => {
    expect(init.redirect).toBe("manual");
    if (url.hostname === "b.org") {
      expect(new Headers(init.headers).has("Authorization")).toBe(false);
      return new Response("test");
    }
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer test");
    const cursor = url.searchParams.get("cursor");
    return Response.json({
      version: 1,
      photos: empty
        ? []
        : [{ id: cursor || "first", url: "https://b.org/1.jpg?s=test" }],
      next_cursor: cursor ? null : "second",
    });
  });
  vi.stubGlobal("fetch", mock);
  const opt = {
    endpoint: "https://a.org/photos",
    headers: "reader",
    recursive: false,
    interval: 15,
  };
  const s = {
    id: "test",
    name: "Example",
    kind: "custom" as const,
    options: JSON.stringify(opt),
    synced: 0,
    due: 0,
    error: null,
  };
  expect(await sync(env, s)).toBe(2);
  await sync(env, s);
  expect(db.prepare("SELECT id FROM photos").all()).toHaveLength(2);
  db.prepare("INSERT INTO photo_exclusions VALUES('test',?)").run(
    await hash("test_first"),
  );
  db.exec("DELETE FROM photos WHERE id='test_first'");
  expect(await sync(env, s)).toBe(1);
  expect(db.prepare("SELECT id FROM photos").all()).toEqual([
    { id: "test_second" },
  ]);
  await custom(env, opt).image("https://b.org/1.jpg?s=test");
  empty = true;
  await sync(env, s);
  expect(db.prepare("SELECT id FROM photos").all()).toHaveLength(0);
  db.close();
});
test("cached forecast request contract", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        current: {
          temperature_2m: 15,
          apparent_temperature: 13,
          weather_code: 0,
        },
        daily: { temperature_2m_max: [18], temperature_2m_min: [9] },
      }),
    ),
  );
  expect(await forecast({ lat: "0", lon: "0", unit: "celsius" })).toMatchObject(
    { temp: "15°C", condition: "☀ Clear" },
  );
});
test("Drive signs service-account assertions, traverses folders and fetches media", async () => {
  const keys = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const private_key = Buffer.from(
    await crypto.subtle.exportKey("pkcs8", keys.privateKey),
  ).toString("base64");
  const env = {
    GOOGLE_SERVICE_ACCOUNT: JSON.stringify({
      client_email: "test@example.org",
      private_key,
    }),
  } as Bindings;
  let previewUrl =
    "https://lh3.googleusercontent.com/drive-storage/example=s220";
  const mock = vi.fn(async (raw: string, init: RequestInit) => {
    expect(init.redirect).toBe("manual");
    const url = new URL(raw);
    if (url.hostname === "oauth2.googleapis.com") {
      const [header, body, sig] = (init.body as URLSearchParams)
        .get("assertion")!
        .split(".");
      expect(
        await crypto.subtle.verify(
          "RSASSA-PKCS1-v1_5",
          keys.publicKey,
          Uint8Array.from(Buffer.from(sig, "base64url")),
          new TextEncoder().encode(header + "." + body),
        ),
      ).toBe(true);
      return Response.json({ access_token: "mock" });
    }
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer mock");
    if (url.searchParams.get("fields") === "thumbnailLink") {
      return Response.json({ thumbnailLink: previewUrl });
    }
    if (url.hostname === "lh3.googleusercontent.com") {
      return new Response(url.pathname.split("=").pop());
    }
    if (url.searchParams.get("alt") === "media") return new Response("JPEG");
    if (url.searchParams.has("pageToken")) return Response.json({ files: [] });
    if (url.searchParams.get("q")?.includes("child"))
      return Response.json({
        files: [
          { id: "img", mimeType: "image/jpeg", name: "Lake" },
          { id: "mobile", mimeType: "image/heif", name: "Lake.heif" },
          { id: "phone", mimeType: "image/heic", name: "Phone.heic" },
          {
            id: "big",
            mimeType: "image/png",
            name: "Tall.png",
            size: "8000001",
          },
          {
            id: "large",
            mimeType: "image/jpeg",
            name: "Wide.jpg",
            imageMediaMetadata: { width: 6000, height: 4000 },
          },
          { id: "txt", mimeType: "text/plain" },
        ],
      });
    return Response.json({
      files: [{ id: "child", mimeType: "application/vnd.google-apps.folder" }],
      nextPageToken: "two",
    });
  });
  vi.stubGlobal("fetch", mock);
  const source = drive(env);
  const result = await source.list({
    folder: "root",
    recursive: true,
    interval: 60,
  });
  expect(result.map((x) => x.key)).toEqual([
    "img",
    "mobile",
    "phone",
    "big",
    "large",
  ]);
  expect(result.slice(3).map((x) => x.url)).toEqual([
    "display:big",
    "display:large",
  ]);
  expect(await (await source.image(result[0].url)).text()).toBe("JPEG");
  expect(mock).toHaveBeenCalledTimes(5);
  expect(JSON.stringify(result)).not.toContain("googleusercontent");
  expect(await (await source.image(result[1].url)).text()).toBe("s1920");
  expect(await (await source.image(result[2].thumb!)).text()).toBe("s480");
  previewUrl = "https://lh3.googleusercontent.com.untrusted.example/preview";
  await expect(source.image(result[1].url)).rejects.toThrow(
    "Unapproved origin",
  );
  expect(mock).toHaveBeenCalledTimes(10);
  previewUrl = "";
  await expect(source.image(result[1].url)).rejects.toThrow(
    "preview is not ready",
  );
});

import { placement, trace } from "../packages/core/depth";
test("Depth Clock traces a subject, respects transparency and rejects empty or unreadable scenes", () => {
  expect(config.parse({ ...defaults, theme: "Depth Clock" }).theme).toBe(
    "Depth Clock",
  );
  const w = 320,
    h = 180;
  const bytes = new Uint8ClampedArray(w * h * 4);
  expect(trace(bytes, w, h)).toBeUndefined();
  expect(trace(bytes, w, h, true)).toBeUndefined();
  for (let x = 0; x < w; x++) {
    const boundary = Math.min(109, 58 + Math.round(Math.abs(x - 144) * 0.65));
    for (let y = boundary; y < h; y++)
      bytes.fill(255, (y * w + x) * 4, (y * w + x) * 4 + 4);
  }
  const ridge = trace(bytes, w, h)!;
  expect(ridge.line[144]).toBe(58);
  const fit = placement(ridge, 0.46, 0.3, 0.05)!;
  expect(fit.clip).toMatch(/^polygon/);
  expect(fit.top).toBeGreaterThan(0.03);
  const mask = trace(bytes, w, h, true)!;
  expect(placement(mask, 0.46, 0.3, 0.05)?.clip).toBe("none");
  mask.line.fill(2);
  expect(placement(mask, 0.46, 0.3, 0.05)).toBeUndefined();
});

test("Shuffle plays every one of 14 photos once per round, across refreshes and a restart", () => {
  const photos = Array.from({ length: 14 }, (_, i) => ({
    ...demo[0],
    id: String(i),
  }));
  let s = new Sequence(),
    current = "";
  for (let round = 0; round < 5; round++) {
    const played = new Set<string>();
    for (let i = 0; i < 14; i++) {
      if (i === 5) s.reconcile(photos.slice().reverse());
      if (i === 9 && round === 0) {
        const saved = [...s.shown];
        s = new Sequence();
        s.shown = new Set(saved);
        s.reconcile(photos);
      }
      const next = s.pick(photos, "Shuffle", current);
      expect(next.id).not.toBe(current);
      expect(played.has(next.id)).toBe(false);
      s.commit(current, "next", next.id, photos.length);
      played.add(next.id);
      current = next.id;
    }
    expect(played.size).toBe(14);
    expect(s.rounds).toBe(round + 1);
    expect(s.lastComplete).toBe(14);
  }
});
test("Shuffle adds new slides and retries failed decodes before counting a full round", () => {
  const s = new Sequence();
  s.commit("", "next", demo[0].id, 2);
  s.reconcile(demo.slice(0, 3));
  s.unavailable(demo[1].id);
  const next = s.pick(demo.slice(0, 3), "Shuffle", demo[0].id);
  expect(next).toBe(demo[2]);
  s.commit(demo[0].id, "next", next.id, 3);
  expect(s.lastComplete).toBe(0);
  expect(s.pick(demo.slice(0, 3), "Shuffle", next.id)).toBe(demo[1]);
  s.commit(next.id, "next", demo[1].id, 3);
  expect(s.lastComplete).toBe(3);
});

test("screen saver renews, retries safely and ignores delayed callbacks", () => {
  const fn = vi.fn();
  const now = vi.spyOn(Date, "now").mockReturnValue(1000);
  try {
    const a = adapter({
      webapis: {
        productinfo: { getFirmware: () => "", getModelCode: () => "" },
        appcommon: {
          AppCommonScreenSaverState: {
            SCREEN_SAVER_ON: 1,
            SCREEN_SAVER_OFF: 0,
          },
          setScreenSaver: fn,
        },
      },
    });
    a.suppress(true);
    fn.mock.calls[0][1]();
    now.mockReturnValue(240999);
    a.suppress(true);
    expect(fn).toHaveBeenCalledTimes(1);
    now.mockReturnValue(241000);
    a.suppress(true);
    fn.mock.calls[1][2]();
    a.suppress(true);
    expect(fn).toHaveBeenCalledTimes(2);
    now.mockReturnValue(271000);
    a.suppress(true);
    a.suppress(false);
    fn.mock.calls[3][1]();
    fn.mock.calls[2][1]();
    expect(a.diagnostics().saverStatus).toEqual({
      state: "normal",
      accepted: 1,
      failures: 1,
    });
    a.suppress(true);
    now.mockReturnValue(301000);
    a.suppress(true);
    fn.mock.calls[5][1]();
    expect(a.diagnostics().saverStatus).toEqual({
      state: "suppressed",
      accepted: 2,
      failures: 2,
    });
    expect(fn.mock.calls.map((c) => c[0])).toEqual([0, 0, 0, 1, 0, 0]);
  } finally {
    now.mockRestore();
  }
});

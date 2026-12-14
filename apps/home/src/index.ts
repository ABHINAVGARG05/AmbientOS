import { DurableObject } from "cloudflare:workers";
import { advance, DAY, HOME_MS, type Progress, type Screen } from "./timer";
import {
  observe,
  launch,
  SamsungError,
  type Access,
  type Evidence,
} from "./samsung";

type Env = Access & {
  TIMER: DurableObjectNamespace<HomeTimer>;
  MODE: "observe" | "enabled" | "paused";
  CHECK_KEY: string;
};
type RecordState = {
  started: number;
  tick: number;
  mode: string;
  progress: Progress;
  result:
    | Screen
    | "checking"
    | "credentials"
    | "rate-limit"
    | "unavailable"
    | "expired"
    | "would-launch"
    | "submitted"
    | "uncertain";
  counts: Partial<Record<Screen, number>>;
  due?: number;
  detail?: string;
  evidence?: Evidence;
  comparison?: Progress;
};
export class HomeTimer extends DurableObject<Env> {
  private busy = false;
  async start() {
    const db = this.ctx.storage;
    if (
      this.env.SMARTTHINGS_PAT &&
      this.env.TV_DEVICE &&
      !(await db.getAlarm())
    )
      await db.setAlarm(Date.now() + 1000);
  }
  async alarm() {
    const db = this.ctx.storage;
    const s = await db.get<RecordState>("trial");
    if (
      !this.env.SMARTTHINGS_PAT ||
      !this.env.TV_DEVICE ||
      (s && ["expired", "credentials", "uncertain"].includes(s.result))
    )
      return;
    const now = Date.now();
    if (!s || now < s.started + DAY) await db.setAlarm(now + 60000);
    if (this.env.MODE === "paused") return;
    await this.tick(now);
  }
  async read() {
    const s = await this.ctx.storage.get<RecordState>("trial");
    if (!s)
      return {
        mode: this.env.MODE,
        result: this.env.SMARTTHINGS_PAT ? "waiting" : "needs-token",
      };
    return {
      ...s,
      mode: this.env.MODE,
      seconds: Math.floor(
        ((s.progress.last ?? 0) - (s.progress.since ?? 0)) / 1000,
      ),
      target: HOME_MS / 1000,
    };
  }
  async tick(scheduled: number) {
    if (
      this.busy ||
      !this.env.SMARTTHINGS_PAT ||
      !this.env.TV_DEVICE ||
      Math.abs(Date.now() - scheduled) > 30000
    )
      return;
    this.busy = true;
    try {
      const db = this.ctx.storage;
      const now = Date.now();
      const s: RecordState = (await db.get<RecordState>("trial")) ?? {
        started: now,
        tick: 0,
        mode: this.env.MODE,
        progress: {},
        result: "checking",
        counts: {},
      };
      if (
        s.tick >= scheduled ||
        s.result === "expired" ||
        s.result === "credentials" ||
        s.result === "uncertain"
      )
        return;
      if (now >= s.started + DAY) {
        s.result = "expired";
        s.progress = {};
        await db.put("trial", s);
        return;
      }
      if (s.result === "rate-limit" && scheduled - s.tick < 600000) return;
      if (s.mode !== this.env.MODE || s.result === "checking") {
        s.progress = {};
        s.mode = this.env.MODE;
      }
      s.tick = scheduled;
      delete s.detail;
      delete s.evidence;
      s.result = "checking";
      await db.put("trial", s);
      try {
        const screen = await observe(this.env, (e) => {
          s.evidence = e;
        });
        s.counts[screen] = (s.counts[screen] ?? 0) + 1;
        s.result = screen;
        const at = Date.now();
        // A comparison clock quantifies false positives if unchanged labels
        // are trusted. It has no path to the launch decision.
        if (this.env.MODE === "observe") {
          s.comparison = advance(
            s.comparison ?? {},
            screen === "stale" ? "home" : screen,
            at,
          );
        } else delete s.comparison;
        const p = advance(s.progress, screen, at);
        const ready = !!p.latched && !s.progress.latched;
        s.progress = p;
        if (ready) {
          s.due = at;
          s.result = "would-launch";
          if (this.env.MODE === "enabled") {
            // Persist before the command. A timeout must never duplicate a launch.
            s.result = "uncertain";
            await db.put("trial", s);
            if (Date.now() - at > 2000) return;
            await launch(this.env);
            s.result = "submitted";
          }
        }
      } catch (e) {
        delete s.comparison;
        s.detail = e instanceof SamsungError ? e.detail : "runtime";
        if (s.result !== "uncertain") {
          s.result = e instanceof SamsungError ? e.reason : "unavailable";
          s.progress = advance(s.progress, "unknown", Date.now());
        }
      }
      await db.put("trial", s);
    } finally {
      this.busy = false;
    }
  }
}
const timer = (env: Env) => env.TIMER.getByName("trial");
export default {
  async fetch(req: Request, env: Env) {
    const path = new URL(req.url).pathname;
    if (path === "/health" && req.method === "GET")
      return Response.json({
        ok: true,
        seconds: HOME_MS / 1000,
        mode: env.MODE,
      });
    if (
      !env.CHECK_KEY ||
      req.headers.get("Authorization") !== "Bearer " + env.CHECK_KEY
    )
      return new Response(null, { status: 404 });
    if (path === "/start" && req.method === "POST" && env.MODE === "observe") {
      await timer(env).start();
      return new Response(null, { status: 204 });
    }
    if (path !== "/status" || req.method !== "GET")
      return new Response(null, { status: 404 });
    return Response.json(await timer(env).read(), {
      headers: { "Cache-Control": "no-store" },
    });
  },
} satisfies ExportedHandler<Env>;

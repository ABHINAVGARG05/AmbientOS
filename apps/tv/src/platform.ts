interface TVHost {
  tizen?: {
    application: { getCurrentApplication(): { exit(): void } };
    tvinputdevice: { registerKey(key: string): void };
    systeminfo: { getCapability(key: string): unknown };
  };
  webapis?: {
    productinfo: { getModelCode(): string; getFirmware(): string };
    appcommon: {
      AppCommonScreenSaverState: {
        SCREEN_SAVER_ON: number;
        SCREEN_SAVER_OFF: number;
      };
      setScreenSaver(mode: number, ok: () => void, error: () => void): void;
    };
  };
}
export function adapter(host: TVHost) {
  const { tizen, webapis } = host;
  let requested = false,
    retryAt = 0,
    generation = 0,
    failures = 0,
    accepted = 0,
    status = "normal";
  const read = (fn: () => unknown) => {
    try {
      return fn() ?? "Unknown";
    } catch {
      return "Unavailable";
    }
  };
  return {
    tv: Boolean(tizen),
    setup() {
      for (const key of ["MediaPlayPause", "MediaPlay", "MediaPause"])
        read(() => tizen?.tvinputdevice.registerKey(key));
    },
    diagnostics() {
      return {
        platform: tizen ? "Tizen" : "Browser simulator",
        model: read(() => webapis?.productinfo.getModelCode()),
        firmware: read(() => webapis?.productinfo.getFirmware()),
        version: read(() =>
          tizen?.systeminfo.getCapability(
            "http://tizen.org/feature/platform.version",
          ),
        ),
        screensaver: !!webapis?.appcommon,
        saverStatus: {
          state: webapis?.appcommon ? status : "unavailable",
          accepted,
          failures,
        },
        mediaKeys: !!tizen?.tvinputdevice,
        network: navigator.onLine,
      };
    },
    suppress(on: boolean) {
      const app = webapis?.appcommon;
      if (!app) return;
      const now = Date.now();
      if (requested === on) {
        if (status === "normal" || now < retryAt) return;
        if (status === "pending") failures++;
      }
      // State changes always win, even during backoff. Ignore callbacks
      // from previous requests after a pause, resume or timeout.
      const id = ++generation;
      requested = on;
      status = "pending";
      retryAt = now + 30000;
      const fail = () => {
        if (id !== generation || status !== "pending") return;
        failures++;
        status = "retry";
        retryAt = Date.now() + 30000;
      };
      try {
        const states = app.AppCommonScreenSaverState;
        app.setScreenSaver(
          on ? states.SCREEN_SAVER_OFF : states.SCREEN_SAVER_ON,
          () => {
            if (id !== generation || status !== "pending") return;
            status = on ? "suppressed" : "normal";
            if (on) accepted++;
            retryAt = Date.now() + 240000;
          },
          fail,
        );
      } catch {
        fail();
      }
    },
    exit() {
      this.suppress(false);
      if (tizen) tizen.application.getCurrentApplication().exit();
      else location.assign("/");
    },
  };
}
export const platform = adapter(globalThis as TVHost);
export type State =
  | "OFF"
  | "STANDBY"
  | "UNKNOWN"
  | "ACTIVE"
  | "POTENTIALLY_IDLE"
  | "CONFIRMED_IDLE"
  | "AMBIENT_STARTING"
  | "AMBIENT_RUNNING"
  | "MANUAL_OVERRIDE"
  | "ERROR";
type EventState = Exclude<State, "POTENTIALLY_IDLE" | "CONFIRMED_IDLE">;
export interface TvObservation {
  observedAt: number;
  confidence: number;
  power: "on" | "standby" | "off" | "unknown";
  screen: "home" | "app" | "tv" | "hdmi" | "unknown";
  // Only an explicit system idle signal qualifies. Never infer it from key presses.
  idle: boolean | null;
  appRunning: boolean | null;
  playback: "none" | "playing" | "paused" | "unknown";
}
const IDLE_MS = 60_000;
const MAX_SAMPLE_GAP_MS = 15_000;
export class Activation {
  state: State = "UNKNOWN";
  history: State[] = [];
  private since: number | null = null;
  private lastIdle: number | null = null;
  private cooldown = 0;
  sample(event: EventState, now = Date.now()) {
    if (event === "MANUAL_OVERRIDE") this.cooldown = now + 300000;
    this.since = this.lastIdle = null;
    return this.record(event);
  }
  observe(tv: TvObservation, now = Date.now()) {
    const at = tv.observedAt;
    if (
      !Number.isFinite(at) ||
      !Number.isFinite(now) ||
      at > now ||
      now - at > MAX_SAMPLE_GAP_MS ||
      !Number.isFinite(tv.confidence) ||
      tv.confidence < 0.99 ||
      tv.confidence > 1
    )
      return this.sample("UNKNOWN", now);
    if (tv.power === "off") return this.sample("OFF", now);
    if (tv.power === "standby") return this.sample("STANDBY", now);
    if (now < this.cooldown || at < this.cooldown)
      return this.record("MANUAL_OVERRIDE");
    if (
      tv.idle === false ||
      tv.appRunning === true ||
      tv.playback === "playing" ||
      tv.playback === "paused" ||
      tv.screen === "app" ||
      tv.screen === "tv" ||
      tv.screen === "hdmi"
    )
      return this.sample("ACTIVE", now);
    if (
      tv.power !== "on" ||
      tv.screen !== "home" ||
      tv.idle !== true ||
      tv.appRunning !== false ||
      tv.playback !== "none" ||
      (this.lastIdle !== null && at <= this.lastIdle)
    )
      return this.sample("UNKNOWN", now);
    if (this.lastIdle === null || at - this.lastIdle > MAX_SAMPLE_GAP_MS)
      this.since = at;
    this.lastIdle = at;
    return this.record(
      at - (this.since ?? at) >= IDLE_MS
        ? "CONFIRMED_IDLE"
        : "POTENTIALLY_IDLE",
    );
  }
  private record(state: State) {
    if (this.state !== state) this.history = [...this.history.slice(-9), state];
    this.state = state;
    return state;
  }
}

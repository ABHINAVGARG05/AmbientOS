import {
  defaults,
  type Photo,
  type Config,
  type Action,
  type Weather,
} from "../../../packages/core/model";
import {
  Sequence,
  fresh,
  playlist,
  retry,
} from "../../../packages/core/engine";
import { render } from "../../../packages/core/display";
import { store, cached, drop } from "./cache";
import "./tv.css";
import { platform, Activation } from "./platform";
import QRCode from "qrcode";
import { themes } from "../../../packages/core/model";
const activation = new Activation();
activation.sample("AMBIENT_STARTING");
platform.setup();
if (!platform.tv && "serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js");
let menu = false,
  lastSlideAt = 0,
  exiting = false;
const keepAwake = () =>
  platform.suppress(
    cfg.saver &&
      !suspended &&
      !paused &&
      !code &&
      !exiting &&
      !document.hidden &&
      Boolean(token) &&
      lastSlideAt > 0 &&
      Date.now() - lastSlideAt < (cfg.duration + cfg.speed + 90) * 1000 &&
      screen.dataset.theme !== "Night Clock",
  );
const origin =
  store.get("backend", "") ||
  document.documentElement.dataset.origin ||
  (platform.tv ? "" : location.origin);
const api = origin + "/api/v1/";
const screen = document.getElementById("display")!;
const empty = document.getElementById("empty")!;
const display = render(screen);
const overlay = document.querySelector("section")!;
let cfg = store.get("config", defaults),
  list = store.get<Photo[]>("list", []).filter((p) => p.source !== "demo"),
  current = store.get("current", ""),
  ack = store.get("ack", 0);
let token = store.get("token", ""),
  code = store.get("code", ""),
  etag = "",
  online = false,
  paused = false,
  suspended = false,
  offline = false,
  busy = false;
const sequence = new Sequence(),
  booted = Date.now(),
  errors: string[] = [];
const savedRound = store.get<string[]>("shown", []);
if (Array.isArray(savedRound)) sequence.shown = new Set(savedRound);
sequence.reconcile(list);
let started = booted,
  next = 0,
  reportAt = 0,
  weatherAt = 0,
  failures = 0,
  imageFailures = 0,
  version = 0,
  refresh = true;
let weather = store.get<Weather | undefined>("weather", undefined);
function log(message: string) {
  errors.push(new Date().toISOString() + " " + message);
  if (errors.length > 8) errors.shift();
}
async function request(path: string, data?: unknown, conditional = false) {
  if (
    offline ||
    !/^https?:/.test(origin) ||
    (platform.tv && !origin.startsWith("https:"))
  )
    throw Error("Offline");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    return await fetch(api + path, {
      method: data ? "POST" : "GET",
      credentials: "omit",
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(data ? { "Content-Type": "application/json" } : {}),
        ...(conditional && etag ? { "If-None-Match": etag } : {}),
      },
      body: JSON.stringify(data),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}
let offset = 0,
  visibleMask = "";
function clearSlide(message: string) {
  display.clear();
  if (visibleMask) URL.revokeObjectURL(visibleMask);
  visibleMask = current = "";
  offset = imageFailures = lastSlideAt = 0;
  empty.textContent = message;
  empty.hidden = !message;
  keepAwake();
}
async function show(action: Action = "next", specific?: Photo) {
  if (busy || suspended || !list.length) return;
  busy = true;
  const p = specific || sequence.pick(list, cfg.order, current, action);
  let url = "",
    mask = "";
  try {
    const blob = await cached(origin + p.src, cfg.cache, () =>
      request(p.src.slice("/api/v1/".length)),
    );
    url = URL.createObjectURL(blob);
    if (p.mask) {
      const path = p.mask;
      try {
        mask = URL.createObjectURL(
          await cached(origin + path, cfg.cache, () =>
            request(path.slice("/api/v1/".length)),
          ),
        );
      } catch {
        log("Foreground unavailable");
      }
    }
    await display.show(p, url, mask, () => {
      empty.hidden = true;
      lastSlideAt = Date.now();
      keepAwake();
      sequence.commit(current, action, p.id, list.length);
      store.put("shown", [...sequence.shown]);
      current = p.id;
      store.put("current", current);
      frameChanged();
    });
    if (visibleMask) URL.revokeObjectURL(visibleMask);
    visibleMask = mask;
    mask = "";
    imageFailures = offset = 0;
  } catch {
    log("Image unavailable");
    sequence.unavailable(p.id);
    if (!screen.dataset.photo) {
      empty.textContent = "Waiting for a photo…";
      empty.hidden = false;
    }
    offset = (offset + 1) % list.length;
    if (++imageFailures >= list.length) {
      refresh = true;
      imageFailures = 0;
      offset = 0;
    }
  } finally {
    if (mask) URL.revokeObjectURL(mask);
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    busy = false;
    next = Date.now() + (offset ? 5000 : cfg.duration * 1000);
  }
}
let resting = false;
function pause(value: boolean) {
  if (!value && resting) {
    started = Date.now();
    resting = false;
    display.configure(cfg);
  }
  paused = value;
  keepAwake();
  display.pause(paused || suspended);
  screen.dataset.paused = String(paused);
  frameChanged();
  next = Date.now() + cfg.duration * 1000;
}
async function command(action: Action) {
  if (action === "pause" || action === "resume") pause(action === "pause");
  else if (action === "refresh") {
    refresh = true;
    etag = "";
  } else {
    while (busy) await new Promise((r) => setTimeout(r, 100));
    await show(action);
  }
  reportAt = 0;
}
async function library() {
  const photos: Photo[] = [];
  let after = "",
    ids: string[] | undefined;
  do {
    const res = await request(
      "library?after=" +
        encodeURIComponent(after) +
        "&album=" +
        encodeURIComponent(cfg.album),
    );
    if (!res.ok) throw Error();
    const data = await res.json();
    photos.push(...data.photos);
    ids ??= data.ids;
    after = data.after;
  } while (after && photos.length < 20000);
  const selected = playlist(photos, cfg, ids);
  while (busy) await new Promise((r) => setTimeout(r, 100));
  const before = list.find((p) => p.id === current);
  list = selected.filter((p) => p.source !== "demo");
  sequence.reconcile(list);
  store.put("shown", [...sequence.shown]);
  refresh = false;
  if (!store.put("list", list)) store.put("list", list.slice(0, 50));
  const retained = list.find((p) => p.id === current);
  if (!list.length) {
    clearSlide(
      photos.length
        ? "No matching photos. Choose another album in Studio."
        : "Add photos in AmbientOS Studio to start the slideshow.",
    );
    store.put("current", "");
    reportAt = 0;
    return;
  }
  if (!retained && current) clearSlide("");
  if (
    !retained ||
    before?.mask !== retained.mask ||
    before?.src !== retained.src
  ) {
    await show(
      "next",
      retained || (cfg.order === "Sequential" ? list[0] : undefined),
    );
  }
}
function apply(c: Config) {
  if (cfg.cache > c.cache) void drop();
  if (
    cfg.lat !== c.lat ||
    cfg.lon !== c.lon ||
    cfg.fahrenheit !== c.fahrenheit
  ) {
    weatherAt = 0;
    weather = undefined;
  }
  cfg = c;
  store.put("config", cfg);
  display.configure(cfg);
  keepAwake();
  next = Date.now() + cfg.duration * 1000;
}
// Serialize reports so a slow response cannot overwrite a newer slide.
// While one is in flight, keep only the latest display state.
let reporting = false,
  queued = false;
function frameChanged() {
  reportAt = 0;
  if (online && !suspended) void report();
}
async function report() {
  if (reporting) {
    queued = true;
    return;
  }
  reporting = true;
  try {
    do {
      queued = false;
      if (!token || code || offline) return;
      const sentFor = token;
      const sentAck = ack;
      const ok = await sendReport();
      if (!ok || sentFor !== token) {
        reportAt = 0;
        return;
      }
      reportAt = sentAck === ack ? Date.now() + 60000 : 0;
    } while (queued);
  } catch {
    reportAt = 0;
  } finally {
    reporting = false;
  }
}
async function sendReport() {
  const report = {
    photo: screen.dataset.photo || "",
    paused,
    visible: !suspended,
    diagnostics: {
      appVersion: "1.0.9",
      ...platform.diagnostics(),
      theme: screen.dataset.theme,
      fit: cfg.fit,
      depth: screen.dataset.depth,
      rotation: {
        total: list.length,
        shown: sequence.shown.size,
        lastComplete: sequence.lastComplete,
        rounds: sequence.rounds,
      },
      engine: navigator.userAgent,
      storage: typeof caches !== "undefined",
      resolution: innerWidth + " × " + innerHeight,
      errors,
      activation: activation.history,
    },
  };
  const res = await request("report", { ack, report });
  return res.ok;
}
let timer = 0,
  polling = false;
async function poll() {
  if (suspended || polling) return;
  polling = true;
  try {
    if (!token) {
      const res = await request("pair", {});
      if (!res.ok) throw Error();
      const session = await res.json();
      token = session.secret;
      code = session.code;
      store.put("token", token);
      store.put("code", code);
    }
    if (code && !menu && overlay.querySelector("b")?.textContent !== code) {
      overlay.hidden = false;
      overlay.innerHTML =
        "<div><small>AMBIENTOS &nbsp; / &nbsp; TV</small><h1>Pair your display</h1><p>Scan with your phone or enter this code in Studio.</p><b></b><p></p><small>↓ Settings &nbsp; · &nbsp; Back to preview</small></div><canvas></canvas>";
      overlay.querySelector("b")!.textContent = code;
      overlay.querySelectorAll("p")[1].textContent = origin;
      void QRCode.toCanvas(
        overlay.querySelector("canvas"),
        origin + "/?pair=" + code,
        { width: 380, margin: 3 },
      ).catch(() => log("Use manual pairing"));
    }
    const res = await request("sync", undefined, true);
    if (res.status === 401) {
      if (sharing) closeMenu();
      while (busy) await new Promise((r) => setTimeout(r, 100));
      online = false;
      weather = undefined;
      weatherAt = reportAt = 0;
      sequence.reconcile([]);
      sequence.lastComplete = sequence.rounds = 0;
      token = code = etag = current = "";
      ack = version = 0;
      store.clear();
      list = [];
      refresh = true;
      apply(defaults);
      clearSlide("");
      return;
    }
    if (res.status === 202) {
      failures = 0;
      return;
    }
    if (res.ok) {
      const payload = await res.json();
      if (code) {
        code = "";
        store.put("code", "");
        closeMenu();
      }
      if (version !== payload.version) {
        apply(payload.config);
        refresh = true;
        version = payload.version;
        reportAt = 0;
      }
      etag = res.headers.get("etag") || "";
      for (const item of payload.commands) {
        if (fresh(item.id, item.expires, ack)) {
          ack = item.id;
          store.put("ack", ack);
          await command(item.action);
        }
      }
    } else if (res.status !== 304) throw Error();
    online = true;
    failures = 0;
    if (activation.state === "AMBIENT_STARTING" || activation.state === "ERROR")
      activation.sample("AMBIENT_RUNNING");
    if (refresh) await library();
    if (Date.now() > reportAt) await report();
    if (cfg.weather && Date.now() > weatherAt) {
      weatherAt = Date.now() + 1800000;
      try {
        const r = await request(
          "weather?lat=" +
            cfg.lat +
            "&lon=" +
            cfg.lon +
            "&unit=" +
            (cfg.fahrenheit ? "fahrenheit" : "celsius"),
        );
        if (r.ok) {
          weather = await r.json();
          store.put("weather", weather);
        }
      } catch {
        log("Weather unavailable");
      }
    }
  } catch {
    online = false;
    failures++;
    log("Sync unavailable");
    activation.sample("ERROR");
    if (!token && !menu && failures === 1) openMenu();
  } finally {
    display.status(weather, online);
    polling = false;
    if (!suspended)
      timer = window.setTimeout(
        poll,
        failures
          ? retry(failures)
          : !token
            ? 500
            : code
              ? 2000
              : cfg.poll * 1000,
      );
  }
}
function visibility(value: boolean) {
  if (suspended === value) return;
  suspended = value;
  if (value && sharing) closeMenu();
  screen.classList.toggle("suspended", value);
  display.pause(paused || suspended);
  clearTimeout(timer);
  keepAwake();
  activation.sample(value ? "UNKNOWN" : "AMBIENT_RUNNING");
  if (value && token && !code) void report().catch(() => {});
  if (!value) {
    reportAt = 0;
    void poll();
  }
}
document.addEventListener("visibilitychange", () =>
  visibility(document.hidden),
);
window.addEventListener("online", () => {
  offline = false;
  clearTimeout(timer);
  void poll();
});
apply(cfg);
display.status(weather, false);
void show(
  "next",
  cfg.order !== "Sequential" && sequence.shown.size
    ? undefined
    : list.find((p) => p.id === current) || list[0],
).catch(() => {});
setInterval(() => {
  keepAwake();
  if (
    suspended ||
    busy ||
    paused ||
    !list.length ||
    screen.dataset.theme === "Night Clock"
  )
    return;
  if (cfg.maxMinutes && Date.now() - started >= cfg.maxMinutes * 60000) {
    resting = true;
    pause(true);
    display.configure({ ...cfg, theme: "Night Clock" });
    return;
  }
  if (Date.now() >= next)
    void show(
      "next",
      offset && cfg.order === "Sequential"
        ? list[
            (Math.max(
              0,
              list.findIndex((p) => p.id === current),
            ) +
              1 +
              offset) %
              list.length
          ]
        : undefined,
    );
}, 500);
let sharing = false,
  shareGeneration = 0,
  shareCode = "",
  shareTimer = 0;
function stopSharing() {
  sharing = false;
  shareGeneration++;
  clearTimeout(shareTimer);
  if (shareCode)
    void request("share", { action: "cancel", code: shareCode }).catch(
      () => {},
    );
  shareCode = "";
}
async function addDevice() {
  if (sharing) return;
  sharing = true;
  const generation = ++shareGeneration;
  overlay.innerHTML =
    "<div><small>AMBIENTOS &nbsp; / &nbsp; FAMILY ACCESS</small><h1>Add device</h1><p>Getting a code…</p></div>";
  const note = overlay.querySelector("p")!;
  try {
    const res = await request("share", { action: "create" });
    if (!res.ok) throw Error();
    const result = await res.json();
    if (generation !== shareGeneration) {
      void request("share", { action: "cancel", code: result.code }).catch(
        () => {},
      );
      return;
    }
    shareCode = result.code;
    const end = Date.now() + result.expiresIn * 1000;
    note.textContent =
      "Scan the QR code or open Studio and sign in with Gmail.";
    note.insertAdjacentHTML("afterend", "<b></b><p></p><small></small>");
    overlay.querySelector("b")!.textContent = shareCode;
    overlay.querySelectorAll("p")[1].textContent = origin;
    const hint = overlay.querySelectorAll("small")[1];
    const canvas = document.createElement("canvas");
    overlay.append(canvas);
    void QRCode.toCanvas(canvas, origin + "/#join=" + shareCode, {
      width: 380,
      margin: 3,
    }).catch(() => canvas.remove());
    let tick = 0,
      checking = false;
    const update = () => {
      if (generation !== shareGeneration) return;
      const left = Math.ceil((end - Date.now()) / 1000);
      if (left <= 0) {
        closeMenu();
        return;
      }
      hint.textContent =
        "Shares TV controls and photos · " +
        Math.floor(left / 60) +
        ":" +
        String(left % 60).padStart(2, "0") +
        " · Back to cancel";
      if (++tick % 5 === 0 && !checking) {
        checking = true;
        void request("share", { action: "check", code: shareCode })
          .then(async (r) => {
            if (!r.ok) return;
            const { active } = await r.json();
            if (!active && generation === shareGeneration) {
              shareCode = "";
              closeMenu();
            }
          })
          .catch(() => {})
          .finally(() => {
            checking = false;
          });
      }
      shareTimer = window.setTimeout(update, 1000);
    };
    update();
  } catch {
    if (generation === shareGeneration)
      note.textContent =
        "Couldn’t get a code. Check the connection, then press Back and try again.";
  }
}
function closeMenu() {
  if (sharing) {
    stopSharing();
    overlay.replaceChildren();
  }
  menu = false;
  overlay.hidden = true;
}
function openMenu(info = false) {
  menu = true;
  overlay.hidden = false;
  overlay.innerHTML = '<div><h1></h1><p></p><div class="choices"></div></div>';
  overlay.querySelector("h1")!.textContent = info
    ? "Display details"
    : "AmbientOS";
  const summary = overlay.querySelector("p")!;
  summary.textContent =
    (online ? "Connected" : "Offline") +
    " · " +
    cfg.theme +
    " · " +
    (platform.tv ? "TV" : "Simulator") +
    " · " +
    origin;
  const choices = overlay.querySelector(".choices")!;
  const add = (text: string, fn: () => void) => {
    const btn = document.createElement("button");
    btn.textContent = text;
    btn.onclick = fn;
    choices.append(btn);
  };
  if (!info) {
    if (token && !code) add("Add device", () => void addDevice());
    add(paused ? "Resume" : "Pause", () => {
      pause(!paused);
      closeMenu();
    });
    add("Theme", () => {
      apply({
        ...cfg,
        theme: themes[(themes.indexOf(cfg.theme) + 1) % themes.length],
      });
      closeMenu();
    });
    add("Backend URL", () => {
      choices.replaceChildren();
      const input = document.createElement("input");
      input.type = "url";
      input.value = origin.startsWith("https:") ? origin : "https://";
      choices.append(input);
      add("Save & pair again", () => {
        try {
          const url = new URL(input.value);
          if (
            url.protocol !== "https:" ||
            url.username ||
            url.password ||
            url.search ||
            url.hash ||
            url.pathname !== "/"
          )
            throw Error();
          store.clear();
          store.put("backend", url.origin);
          location.reload();
        } catch {
          summary.textContent =
            "Enter an HTTPS origin without a path or credentials.";
        }
      });
      add("Cancel", () => openMenu());
      input.focus();
    });
    add("Diagnostics", () => openMenu(true));
    if (code)
      add("Show code", () => {
        overlay.replaceChildren();
        closeMenu();
        clearTimeout(timer);
        void poll();
      });
    if (!platform.tv) {
      add("Fullscreen", () => {
        void document.documentElement.requestFullscreen();
        closeMenu();
      });
      add(offline ? "Reconnect" : "Simulate offline", () => {
        offline = !offline;
        clearTimeout(timer);
        void poll();
        closeMenu();
      });
      add(suspended ? "Wake" : "Suspend", () => {
        visibility(!suspended);
        openMenu();
      });
      add("Simulate idle Home screen", () => {
        summary.textContent =
          activation.observe({
            observedAt: Date.now(),
            confidence: 1,
            power: "on",
            screen: "home",
            idle: true,
            appRunning: false,
            playback: "none",
          }) + " · simulation only";
      });
    }
  } else {
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(
      {
        ...platform.diagnostics(),
        engine: navigator.userAgent,
        cache: typeof caches !== "undefined",
        state: activation.state,
        errors: errors.slice(-3),
      },
      null,
      2,
    );
    choices.append(pre);
  }
  add("Close", closeMenu);
  add("Exit", exitApp);
  overlay.querySelector("button")?.focus();
}
function exitApp() {
  exiting = true;
  platform.exit();
}
window.addEventListener("keydown", (e) => {
  const key =
    (
      {
        10009: "Escape",
        415: "MediaPlay",
        19: "MediaPause",
        10252: "MediaPlayPause",
      } as Record<number, string>
    )[e.keyCode] || e.key;
  if (
    key === "Escape" ||
    (key === "Backspace" && !(e.target instanceof HTMLInputElement))
  ) {
    e.preventDefault();
    if (!overlay.hidden) closeMenu();
    else exitApp();
    return;
  }
  if (menu) {
    const controls = Array.from(
      overlay.querySelectorAll<HTMLElement>("button,input"),
    );
    const idx = controls.indexOf(document.activeElement as HTMLElement);
    if (
      key.startsWith("Arrow") &&
      (!(e.target instanceof HTMLInputElement) || key === "ArrowDown")
    ) {
      e.preventDefault();
      const step = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
      controls[(idx + step + controls.length) % controls.length]?.focus();
    }
    if (key === "Enter" && e.target instanceof HTMLButtonElement) {
      e.preventDefault();
      e.target.click();
    }
    return;
  }
  if (e.repeat || (busy && key !== "ArrowDown")) return;
  switch (key) {
    case "ArrowUp":
      openMenu(true);
      break;
    case "ArrowDown":
      openMenu();
      break;
    case "ArrowLeft":
      void command("previous");
      break;
    case "ArrowRight":
      void command("next");
      break;
    case "MediaPause":
      pause(true);
      break;
    case "MediaPlay":
      pause(false);
      break;
    case "Enter":
    case "MediaPlayPause":
      pause(!paused);
      break;
    default:
      return;
  }
  e.preventDefault();
});
window.addEventListener("pagehide", () => visibility(true));
window.addEventListener("pageshow", () => visibility(document.hidden));
void poll();

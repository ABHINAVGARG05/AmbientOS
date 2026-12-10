import { defaults, isPhotoTheme, type Photo, type Weather } from "./model";
import { clock, transitionTime } from "./engine";
import { analyze, placement, type Outline } from "./depth";
import "./display.css";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function position(el: HTMLElement, value: string) {
  const [v, h] = value.split(" ");
  el.style.top = (
    { Top: "9%", Center: "50%", Bottom: "91%" } as Record<string, string>
  )[v];
  el.style.left = h === "left" ? "6%" : h === "right" ? "94%" : "50%";
  el.style.textAlign = h;
  el.style.transform =
    "translate(" +
    (h === "left" ? 0 : h === "right" ? -100 : -50) +
    "%, " +
    (v === "Top" ? 0 : v === "Bottom" ? -100 : -50) +
    "%)";
}
function content(el: Element, value: string) {
  if (el.textContent !== value) el.textContent = value;
}
export function render(el: HTMLElement) {
  el.classList.add("scene");
  el.innerHTML =
    '<img class="shot"><img class="shot"><div class="veil"></div><div class="time"><div class="date"></div><strong></strong><div class="dial"><i></i><i></i><i></i></div></div><div class="widgets"></div>';
  const foreground = document.createElement("div");
  foreground.className = "foreground";
  el.prepend(foreground);
  const layers = Array.from(el.querySelectorAll("img"));
  const frames = layers.map((img) => {
    const frame = document.createElement("div");
    frame.className = "photoFrame";
    img.before(frame);
    frame.append(img);
    return frame;
  });
  const time = el.querySelector<HTMLElement>(".time")!,
    date = time.firstElementChild as HTMLElement,
    digital = time.querySelector("strong")!,
    dial = time.lastElementChild as HTMLElement,
    widgets = el.lastElementChild as HTMLElement;
  let cfg = defaults,
    active = 0,
    seq = 0,
    photo: Photo | undefined,
    weather: Weather | undefined,
    online = true,
    theme = "",
    paused = false;
  const started = Date.now();
  function framePhoto(index: number) {
    const frame = frames[index],
      img = layers[index];
    const full =
      cfg.fit === "Full photo" && img.naturalHeight > 0 && img.naturalWidth > 0;
    frame.classList.toggle("fullPhoto", full);
    if (!full || img.naturalWidth * 9 === img.naturalHeight * 16) {
      frame.querySelector("canvas")?.remove();
      return;
    }
    if (frame.querySelector("canvas")) return;
    const side = document.createElement("canvas");
    const scale = Math.min(192 / img.naturalWidth, 108 / img.naturalHeight);
    side.width = Math.max(1, Math.round(scale * img.naturalWidth));
    side.height = Math.max(1, Math.round(scale * img.naturalHeight));
    try {
      side.getContext("2d")?.drawImage(img, 0, 0, side.width, side.height);
      frame.prepend(side);
    } catch {
      /* The complete photo is still visible over plain sides. */
    }
  }
  function syncFrame() {
    el.classList.toggle(
      "fullPortrait",
      frames[active].classList.contains("fullPhoto") &&
        layers[active].naturalHeight >= layers[active].naturalWidth,
    );
  }
  const plane = document.createElement("div");
  plane.className = "clockPlane";
  time.before(plane);
  plane.append(time);
  let outline: Outline | undefined,
    crop = "",
    cutout: HTMLImageElement | undefined;
  function depthLayout() {
    if (theme !== "Depth Clock" || !photo || digital.hidden) return;
    if (el.classList.contains("fullPortrait")) {
      plane.style.clipPath = "none";
      el.dataset.depth = "side";
      return;
    }
    const frame = el.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const aspect = frame.width / frame.height;
    const key = [aspect.toFixed(3), cfg.fit, cfg.x, cfg.y].join("/");
    if (crop !== key) {
      crop = key;
      const framing =
        cfg.fit === "Full photo"
          ? { ...cfg, fit: "Contain", x: 50, y: 50 }
          : cfg;
      outline =
        (cutout && analyze(cutout, framing, aspect, true)) ||
        analyze(layers[active], framing, aspect);
    }
    time.style.transform = "translateX(-50%)";
    const digits = digital.getBoundingClientRect();
    const fit =
      outline &&
      placement(
        outline,
        digits.width / frame.width,
        digits.height / frame.height,
        (digits.top - time.getBoundingClientRect().top) / frame.height,
      );
    el.dataset.depth = fit ? (outline?.cutout ? "cutout" : "auto") : "flat";
    plane.style.clipPath = fit?.clip || "none";
    time.style.left = (fit?.left ?? 0.5) * 100 + "%";
    time.style.top = (fit?.top ?? 0.07) * 100 + "%";
    if (fit) time.style.transform += " scale(" + fit.scale + ")";
  }
  const resize =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(depthLayout)
      : undefined;
  resize?.observe(el);
  resize?.observe(digital);
  function layout(t: string) {
    theme = t;
    el.dataset.theme = t;
    const night = t === "Night Clock",
      art = t === "Art Gallery",
      smart = t === "Smart Display";
    const clean = isPhotoTheme(t),
      depth = t === "Depth Clock";
    plane.style.clipPath = "none";
    delete el.dataset.depth;
    const base =
      (
        {
          "Lock Screen": "Top center",
          "Smart Display": "Center left",
          "Night Clock": "Center center",
          "Corner Date": "Bottom left",
          "Quiet Dial": "Top right",
        } as Record<string, string>
      )[t] || "Bottom right";
    position(
      time,
      depth ? "Top center" : cfg.position === "Auto" ? base : cfg.position,
    );
    position(
      widgets,
      cfg.widgetPosition === "Auto"
        ? smart
          ? "Center right"
          : "Bottom left"
        : cfg.widgetPosition,
    );
    const size = depth
      ? Math.min(cfg.size * 1.4, 13 + cfg.size * 0.4)
      : clean
        ? Math.max(
            2,
            Math.min(
              cfg.size * (t === "Quiet Dial" ? 0.32 : 0.24),
              t === "Quiet Dial" ? 5 : 4.4,
            ),
          )
        : cfg.size *
          (t === "Ambient"
            ? 0.47
            : smart
              ? 0.77
              : art || t === "Minimal" || t === "Cinematic"
                ? 0.23
                : 1) *
          (cfg.seconds ? 0.78 : 1) *
          (cfg.hour12 && cfg.period ? 0.8 : 1);
    Object.assign(time.style, {
      fontSize: size + "cqw",
      fontFamily: cfg.font + ", sans-serif",
      fontWeight: cfg.weight,
      letterSpacing: cfg.spacing / 100 + "em",
      opacity: cfg.opacity / 100,
      color: night
        ? cfg.nightColor
        : art && cfg.contrast
          ? "#443f37"
          : cfg.color,
      textShadow:
        depth && cfg.contrast
          ? "0 .018em .05em #0006, 0 .03em .12em #0004"
          : !art && cfg.contrast
            ? "0 .04em .11em #0009, 0 .06em .34em #0006"
            : cfg.shadow && !art
              ? "0 .025em .24em #0005"
              : "none",
      webkitTextStroke: cfg.outline ? ".012em #0008" : "0",
    });
    date.style.fontSize =
      (depth
        ? Math.min(3, cfg.dateSize)
        : t === "Corner Date"
          ? Math.min(cfg.dateSize * 0.62, 2.1)
          : cfg.dateSize * (size / cfg.size)) + "cqw";
    date.style.order = cfg.below && !depth ? "2" : "0";
    const analog = t === "Quiet Dial" || (!clean && cfg.analog);
    digital.hidden = !cfg.clock || analog;
    dial.hidden = !cfg.clock || !analog;
    dial.style.filter =
      !art && (cfg.shadow || cfg.contrast)
        ? "drop-shadow(0 .09cqw .18cqw #0009)"
        : "none";
    time.classList.toggle(
      "split",
      t === "Corner Date" && cfg.clock && cfg.date,
    );
    date.hidden =
      !cfg.date ||
      t === "Quiet Dial" ||
      ["Minimal", "Art Gallery", "Cinematic", "Ambient"].includes(t);
    Object.assign(widgets.style, {
      fontSize: cfg.widgetSize + "cqw",
      opacity: cfg.widgetOpacity / 100,
    });
    el.style.setProperty("--mat", cfg.mat + "cqw");
    el.style.setProperty("--dim", String(clean ? 0 : cfg.dim / 100));
    el.style.setProperty(
      "--blur",
      (clean || cfg.fit === "Full photo" ? 0 : cfg.blur) + "cqw",
    );
    el.style.setProperty("--duration", cfg.duration + cfg.speed + "s");
    el.style.setProperty("--fit", cfg.fit === "Cover" ? "cover" : "contain");
    el.style.setProperty(
      "--focus",
      cfg.fit === "Full photo" ? "50% 50%" : cfg.x + "% " + cfg.y + "%",
    );
    if (photo) framePhoto(active);
    syncFrame();
  }
  function tick() {
    const d = new Date(),
      v = clock(cfg, d);
    const t = v.night ? "Night Clock" : cfg.theme;
    const changed = theme !== t;
    if (changed) layout(t);
    content(date, v.date);
    content(
      digital,
      t === "Depth Clock"
        ? (v.digital.match(/^\d+:\d+/)?.[0] ?? v.digital)
        : v.digital,
    );
    if (!dial.hidden)
      Array.from(dial.children).forEach((hand, i) => {
        const h = hand as HTMLElement;
        h.style.transform =
          "rotate(" + [v.h * 30 + v.m / 2, v.m * 6, v.s * 6][i] + "deg)";
        h.hidden = i === 2 && !cfg.seconds;
      });
    const elapsed = Math.floor((Date.now() - started) / 60000);
    const shift = ((Math.floor(d.getTime() / 300000) % 5) - 2) * 0.32 + "cqw";
    time.style.marginLeft = widgets.style.marginLeft = shift;
    time.style.marginTop = theme === "Night Clock" ? shift : "0";
    if (changed) depthLayout();
    if (isPhotoTheme(theme)) {
      content(widgets, "");
      return;
    }
    const items = [
      cfg.artist && photo?.artist,
      cfg.location && photo?.location,
      cfg.message,
      cfg.weather &&
        weather &&
        [
          weather.temp,
          weather.condition,
          cfg.feels && weather.feels,
          cfg.highLow && weather.range,
        ]
          .filter(Boolean)
          .join("  ·  ") + "\nOpen-Meteo",
      cfg.countdown &&
        Math.max(
          0,
          Math.ceil((Date.parse(cfg.countdown) - Date.now()) / 86400000),
        ) + " days left",
      cfg.session && elapsed + " min",
      cfg.connection && (online ? "Connected" : "Offline"),
    ];
    content(widgets, items.filter(Boolean).join("\n"));
  }
  const timer = setInterval(tick, 1000);
  return {
    configure(c: typeof defaults) {
      cfg = c;
      theme = "";
      tick();
    },
    status(w: Weather | undefined, on: boolean) {
      weather = w;
      online = on;
      tick();
    },
    pause(value: boolean) {
      paused = value;
      el.classList.toggle("still", paused);
    },
    async show(p: Photo, url: string, mask?: string, onVisible?: () => void) {
      const n = ++seq,
        other = 1 - active,
        img = layers[other],
        frame = frames[other],
        old = frames[active];
      frame.style.transition = "none";
      frame.style.opacity = "0";
      frame.querySelector("canvas")?.remove();
      img.style.animationName = "none";
      img.src = url;
      await img.decode();
      if (n !== seq) return;
      framePhoto(other);
      const black = cfg.transition === "Fade to black",
        s = photo ? transitionTime(cfg) / (black ? 2 : 1) : 0;
      el.classList.toggle("changing", s > 0);
      old.style.transition = "opacity " + s + "s";
      if (black) {
        old.style.opacity = "0";
        await wait(s * 1000);
      }
      if (n !== seq) return;
      foreground.style.backgroundImage = mask ? 'url("' + mask + '")' : "none";
      cutout = undefined;
      crop = "";
      if (mask) {
        const source = new Image();
        source.src = mask;
        void source
          .decode()
          .then(() => {
            if (seq !== n) return;
            cutout = source;
            crop = "";
            depthLayout();
          })
          .catch(() => {});
      }
      img.alt = "";
      img.style.animationName =
        mask && theme === "Lock Screen"
          ? "none"
          : (
              { "Ken Burns": "ken", Zoom: "zoom", Pan: "pan" } as Record<
                string,
                string
              >
            )[
              cfg.transition === "Crossfade" && theme === "Cinematic"
                ? "Ken Burns"
                : cfg.transition
            ] || "none";
      frame.style.zIndex = "1";
      old.style.zIndex = "0";
      void img.offsetWidth;
      frame.style.transition = "opacity " + s + "s";
      frame.style.opacity = "1";
      active = other;
      syncFrame();
      photo = p;
      el.dataset.photo = p.id;
      tick();
      depthLayout();
      onVisible?.();
      await wait(s * 1000);
      if (seq === n) {
        el.classList.remove("changing");
        old.style.opacity = "0";
        old.querySelector("img")?.removeAttribute("src");
        old.querySelector("canvas")?.remove();
      }
    },
    clear() {
      seq++;
      photo = cutout = outline = undefined;
      crop = "";
      delete el.dataset.photo;
      delete el.dataset.depth;
      plane.style.clipPath = "none";
      foreground.style.backgroundImage = "none";
      el.classList.remove("changing", "fullPortrait");
      for (const frame of frames) {
        frame.style.opacity = "0";
        frame.querySelector("img")?.removeAttribute("src");
        frame.querySelector("canvas")?.remove();
      }
      tick();
    },
    destroy() {
      clearInterval(timer);
      resize?.disconnect();
      seq++;
      el.replaceChildren();
    },
  };
}
